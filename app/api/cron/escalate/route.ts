import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import {
  escalateReport,
  getAllReports,
  recordChase,
  setReportNotifier,
} from '@/lib/services/reportService';
import { isEscalatable, slaDaysFor } from '@/lib/services/slaService';
import {
  formatChaseEmail,
  formatEscalationEmail,
  getAuthorityForCategory,
  type ReportSummary,
} from '@/lib/services/municipalityService';
import { WARD, WARD_COUNCILLOR_LABEL, canEmailCouncillor } from '@/lib/data/wardConfig';
import { publishScoreboardStats } from '@/app/scoreboard/_lib/publish';
import type { LifecycleReport } from '@/lib/types/reports';
import { checkCronSecret, signInAsSweepUser } from '../_lib/cronAuth';
import { serverNotifyUser } from '../_lib/serverNotify';

/**
 * The daily sweep — the thing that turns the SLA from a promise into a
 * mechanism.
 *
 * Before this existed, a fault only ever escalated when a committee member
 * happened to open the Escalations tab and press a button. The audit was right
 * to call that a promise. This route runs every morning whether anybody opens
 * the app or not:
 *
 *   1. read every report,
 *   2. find the open faults whose time has run out (the existing SLA rules —
 *      `isEscalatable`, unchanged),
 *   3. go back to the responsible agency once, by email, with the dates,
 *   4. two days later, hand it to the ward councillor by email,
 *   5. write the timeline event and tell the resident at each step,
 *   6. refresh the public Scoreboard figures.
 *
 * It is deliberately slow to anger: one chase per fault, then one escalation.
 * Mailing the City about the same pothole every morning would get this
 * association's address filtered, which would cost residents the one channel
 * that works.
 *
 * Protected by `CRON_SECRET` — see `_lib/cronAuth.ts`.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** How long after a chase we hand the fault to the councillor. */
const GRACE_AFTER_CHASE_MS = 48 * 3_600_000;
/** Faults actioned per run. Keeps the function inside its time budget. */
const MAX_PER_RUN = 25;

type Action = 'chased' | 'escalated' | 'waiting' | 'failed';

interface Outcome {
  reportId: string;
  category: string;
  agency: string;
  daysOpen: number;
  action: Action;
  emailed?: string;
  detail?: string;
}

let resendClient: Resend | null = null;
function getResend(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key || key === 'not_configured') return null;
  if (!resendClient) resendClient = new Resend(key);
  return resendClient;
}

function summaryOf(report: LifecycleReport): ReportSummary {
  return {
    id: report.id,
    title: report.title,
    description: report.description,
    category: report.category,
    location: report.location,
    photos: report.photos,
    createdAt: report.createdAt,
  };
}

function daysSince(ms: number, now: number): number {
  return Math.max(0, Math.round((now - ms) / 86_400_000));
}

async function send(
  to: string[],
  email: { subject: string; text: string; html: string },
): Promise<boolean> {
  const client = getResend();
  const from = process.env.RESEND_FROM_EMAIL;
  if (!client || !from) return false;

  const cc = [...(WARD.escalationCc ?? []), process.env.RESEND_CC_EMAIL]
    .filter((address): address is string => !!address && address.includes('@'));

  try {
    const { error } = await client.emails.send({
      from,
      to,
      ...(cc.length > 0 ? { cc } : {}),
      subject: email.subject,
      text: email.text,
      html: email.html,
    });
    if (error) {
      console.error('[cron/escalate] Resend error:', error);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[cron/escalate] send failed:', err);
    return false;
  }
}

async function handle(report: LifecycleReport, now: number): Promise<Outcome> {
  const authority = getAuthorityForCategory(report.category);
  const daysOpen = daysSince(report.createdAt, now);
  const dueDays = slaDaysFor(report.category, report.severity);
  const reference = report.councilReference ?? report.jraSubmission?.referenceNumber;
  const chaseCount = report.chaseCount ?? 0;
  const chasedAt = report.chasedAt ?? 0;

  const base: Omit<Outcome, 'action'> = {
    reportId: report.id,
    category: report.category,
    agency: authority.shortName,
    daysOpen,
  };

  const mailWorks = !!getResend() && !!process.env.RESEND_FROM_EMAIL;

  // ── Step one: go back to the agency, once ────────────────────────────────
  const canChase = mailWorks && !!authority.email && chaseCount === 0;
  if (canChase && authority.email) {
    const email = formatChaseEmail(summaryOf(report), authority, {
      daysOpen,
      dueDays,
      reference,
      chaseNumber: chaseCount + 1,
    });
    const sent = await send([authority.email], email);
    if (!sent) {
      return { ...base, action: 'failed', detail: 'Could not email the agency.' };
    }
    await recordChase(
      report.id,
      `${authority.shortName} had ${dueDays} days and this is day ${daysOpen}, so we emailed them again on ${new Date(
        now,
      ).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' })}.`,
      { reporterId: report.userId, chaseCount, actorRole: 'system' },
    );
    return { ...base, action: 'chased', emailed: authority.email };
  }

  // ── Step two: hand it to the councillor ──────────────────────────────────
  const chasedLongEnough = chaseCount > 0 && now - chasedAt >= GRACE_AFTER_CHASE_MS;
  const cannotChase = !authority.email || !mailWorks;

  if (!chasedLongEnough && !cannotChase) {
    return {
      ...base,
      action: 'waiting',
      detail: `Chased ${daysSince(chasedAt, now)} day(s) ago — giving them until the two days are up.`,
    };
  }

  let emailSent = false;
  let emailedTo: string | undefined;
  const councillorEmail = WARD.councillor.email?.trim();

  if (mailWorks && canEmailCouncillor() && councillorEmail) {
    const email = formatEscalationEmail(summaryOf(report), authority, {
      daysOpen,
      dueDays,
      reference,
      chaseCount,
    });
    emailSent = await send([councillorEmail], email);
    if (emailSent) emailedTo = councillorEmail;
  }

  const note = emailSent
    ? `${authority.shortName} had ${dueDays} days; this is day ${daysOpen}.`
    : !mailWorks
      ? `${authority.shortName} had ${dueDays} days; this is day ${daysOpen}. The app cannot send email at the moment, so the committee must forward this by hand.`
      : `${authority.shortName} had ${dueDays} days; this is day ${daysOpen}.`;

  await escalateReport(report.id, note, {
    reporterId: report.userId,
    councillorLabel: WARD_COUNCILLOR_LABEL,
    emailSent,
    actorRole: 'system',
  });

  return { ...base, action: 'escalated', emailed: emailedTo, detail: emailSent ? undefined : note };
}

export async function GET(request: Request) {
  return run(request);
}

/** Vercel Cron uses GET; POST is here so the committee can trigger a run by hand. */
export async function POST(request: Request) {
  return run(request);
}

async function run(request: Request) {
  const refusal = checkCronSecret(request);
  if (refusal) return NextResponse.json(refusal.body, { status: refusal.status });

  const signIn = await signInAsSweepUser();
  if (!signIn.ok) {
    return NextResponse.json(signIn.refusal.body, { status: signIn.refusal.status });
  }

  // From here on, every "we told the resident" goes through the server-side
  // queue writer rather than the client-SDK notification service — see
  // `_lib/serverNotify.ts` for why.
  setReportNotifier(serverNotifyUser);

  const now = Date.now();
  const warnings: string[] = [];
  if (!getResend() || !process.env.RESEND_FROM_EMAIL) {
    warnings.push(
      'Email is not configured (RESEND_API_KEY / RESEND_FROM_EMAIL), so nothing was emailed. Faults past their deadline were flagged for the committee instead.',
    );
  }
  if (!canEmailCouncillor()) {
    warnings.push(
      "The ward councillor's email is not set in lib/data/wardConfig.ts, so escalations are flagged for the committee to forward by hand.",
    );
  }

  try {
    const reports = await getAllReports(500);
    const breached = reports
      .filter((report) => isEscalatable(report, now))
      .sort((a, b) => (a.slaDueAt ?? a.createdAt) - (b.slaDueAt ?? b.createdAt));

    const batch = breached.slice(0, MAX_PER_RUN);
    const outcomes: Outcome[] = [];
    for (const report of batch) {
      try {
        outcomes.push(await handle(report, now));
      } catch (err) {
        console.error(`[cron/escalate] ${report.id} failed:`, err);
        outcomes.push({
          reportId: report.id,
          category: report.category,
          agency: getAuthorityForCategory(report.category).shortName,
          daysOpen: daysSince(report.createdAt, now),
          action: 'failed',
          detail: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }

    // Refresh the public figures from the state the sweep has just left behind.
    let statsPublished = false;
    try {
      const after = await getAllReports(500);
      await publishScoreboardStats(after, now);
      statsPublished = true;
    } catch (err) {
      console.error('[cron/escalate] could not publish Scoreboard figures:', err);
      warnings.push('The public Scoreboard figures could not be refreshed on this run.');
    }

    return NextResponse.json({
      ok: true,
      ranAt: now,
      reportsRead: reports.length,
      pastDeadline: breached.length,
      actioned: batch.length,
      skippedForNextRun: Math.max(0, breached.length - batch.length),
      chased: outcomes.filter((o) => o.action === 'chased').length,
      escalated: outcomes.filter((o) => o.action === 'escalated').length,
      waiting: outcomes.filter((o) => o.action === 'waiting').length,
      failed: outcomes.filter((o) => o.action === 'failed').length,
      statsPublished,
      warnings,
      outcomes,
    });
  } catch (err) {
    console.error('[cron/escalate] run failed:', err);
    return NextResponse.json(
      { ok: false, error: 'The sweep failed. Nothing further was emailed.' },
      { status: 500 },
    );
  } finally {
    // Don't leave this server instance signed in as the sweep account.
    try {
      await signOut(auth);
    } catch {
      /* nothing useful to do */
    }
  }
}
