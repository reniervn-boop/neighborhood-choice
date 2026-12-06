import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import {
  formatEmailBody,
  formatEmailHtml,
  formatEmailSubject,
  getAuthorityForCategory,
  ReportSummary,
} from '@/lib/services/municipalityService';
import { ReportCategory } from '@/lib/types';
import { DEFAULT_WARD_NUMBER, councillorNameFor } from '@/lib/data/wardConfig';
import { bearerToken, verifyRequest } from '@/lib/server/verifyIdToken';
import {
  restCreateDoc,
  restGetDoc,
  restPatchDoc,
  type Decoded,
} from '@/lib/server/firestoreRest';

/**
 * POST /api/submit-to-municipality
 *
 * Sends a fault report by email to the responsible City of Johannesburg agency,
 * from the Association's own address.
 *
 * That last clause is the whole security problem. This route speaks for SX7RA to
 * the City, so four things had to change:
 *
 *  1. **Staff only.** It used to accept any signed-in resident. Now the caller's
 *     `users/{uid}` document is read with their own ID token and must carry a
 *     committee or admin role, and their email must be verified. A resident who
 *     wants faster action still has the mailto and dialer paths on their own
 *     report — those go out under their own name, which is the point.
 *  2. **The report comes from the database, not the request.** The body carries
 *     a report *id*; the route reads the document. Previously the body was
 *     mailed wholesale, so anyone with a login could make the City receive a
 *     fabricated fault on SX7RA letterhead.
 *  3. **Escaped before interpolation.** The title, description and address a
 *     resident typed used to be dropped straight into the HTML body.
 *  4. **Rate limited.** Ten sends an hour per user, counted in Firestore. There
 *     was no limit of any kind anywhere in this codebase.
 */

// Lazily initialise so the build doesn't fail when RESEND_API_KEY isn't set
let resend: Resend | null = null;
function getResend(): Resend {
  if (!resend) resend = new Resend(process.env.RESEND_API_KEY ?? 'not_configured');
  return resend;
}

const STAFF_ROLES = ['committee', 'admin', 'super_admin'];

/**
 * Who gets a copy of every ticket, so the Association has its own record.
 *
 * Comma-separated, because the committee needs more than one: it used to take
 * a single address and silently dropped the rest. These live in the
 * environment and NOT in this file on purpose — this repository is public,
 * and committee members' personal addresses are not ours to publish.
 */
function copyRecipients(): string[] {
  return (process.env.RESEND_CC_EMAIL ?? '')
    .split(',')
    .map((address) => address.trim())
    .filter((address) => address.includes('@'));
}

/**
 * The reporter's own name, cell and ward, read from their profile.
 *
 * Not from the request: the caller is a committee member sending on somebody
 * else's behalf, so the details have to come from the resident's own record
 * or they are just the sender's. Returns blanks rather than throwing — a
 * ticket with "Not supplied" against a cell number is still a usable ticket,
 * and refusing to send one because a profile is thin would help nobody.
 */
async function reporterDetails(
  userId: string,
): Promise<{ name: string; cell: string; wardNumber?: number }> {
  if (!userId) return { name: '', cell: '' };
  try {
    const doc = await restGetDoc(`users/${userId}`);
    const d = doc.data ?? {};
    const first = asString(d.firstName);
    const last = asString(d.lastName);
    const ward = asNumber(d.wardNumber);
    return {
      name: asString(d.displayName) || `${first} ${last}`.trim(),
      cell: asString(d.cell) || asString(d.phone),
      wardNumber: ward ?? undefined,
    };
  } catch (err) {
    console.warn('[submit-to-municipality] could not read reporter profile:', err);
    return { name: '', cell: '' };
  }
}

/** Sends allowed per user per window. */
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 3_600_000;

function asString(value: Decoded | undefined): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: Decoded | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Build the email payload from the stored document. Returns null when the
 * document is not a usable fault report — better to refuse than to mail the
 * City something half-formed.
 */
function toSummary(
  id: string,
  data: Record<string, Decoded>,
): { summary: ReportSummary; category: ReportCategory } | null {
  const location = data.location;
  if (typeof location !== 'object' || location === null || Array.isArray(location)) return null;
  const lat = asNumber(location.lat);
  const lng = asNumber(location.lng);
  const category = asString(data.category);
  const title = asString(data.title);
  const createdAt = asNumber(data.createdAt);

  if (lat === null || lng === null || !category || !title) return null;

  const photos = Array.isArray(data.photos)
    ? data.photos.filter((p): p is string => typeof p === 'string')
    : [];

  return {
    category: category as ReportCategory,
    summary: {
      id,
      title,
      description: asString(data.description),
      category: category as ReportCategory,
      location: { lat, lng, address: asString(location.address) },
      photos,
      createdAt: createdAt ?? Date.now(),
    },
  };
}

/**
 * Fixed-window counter on `rateLimits/{uid}`, written with the caller's own
 * token. It stops a runaway loop or a frustrated committee member mailing the
 * City four hundred times; it is not a defence against a determined insider,
 * who could reset their own counter. That needs a service account, which this
 * project does not have — noted in HANDOFF-A5.md.
 */
async function overRateLimit(uid: string, idToken: string, now: number): Promise<boolean> {
  const path = `rateLimits/${uid}`;
  const existing = await restGetDoc(path, idToken);
  const windowStart = asNumber(existing.data?.municipalityWindowStart) ?? 0;
  const count = asNumber(existing.data?.municipalityCount) ?? 0;

  const sameWindow = now - windowStart < RATE_WINDOW_MS;
  if (sameWindow && count >= RATE_LIMIT) return true;

  await restPatchDoc(
    path,
    {
      municipalityWindowStart: sameWindow ? windowStart : now,
      municipalityCount: sameWindow ? count + 1 : 1,
      municipalityLastAt: now,
    },
    idToken,
  );
  return false;
}

export async function POST(request: NextRequest) {
  const idToken = bearerToken(request);
  const user = idToken ? await verifyRequest(request) : null;
  if (!user || !idToken) {
    return NextResponse.json(
      { error: 'You must be signed in to send a report to the City.' },
      { status: 401 },
    );
  }

  if (!user.emailVerified) {
    return NextResponse.json(
      { error: 'Verify your email address before sending anything to the City.' },
      { status: 403 },
    );
  }

  // ── Staff only ────────────────────────────────────────────────────────────
  const profile = await restGetDoc(`users/${user.uid}`, idToken);
  const role = asString(profile.data?.role);
  if (!STAFF_ROLES.includes(role)) {
    return NextResponse.json(
      {
        error:
          'Only the committee can send a report to the City from the Association address. You can still email or phone them yourself from your report.',
      },
      { status: 403 },
    );
  }

  // ── Which report? ─────────────────────────────────────────────────────────
  let reportId = '';
  try {
    const body = (await request.json()) as {
      reportId?: unknown;
      // Legacy shape: the whole report object. Only its id is trusted now.
      report?: { id?: unknown };
    };
    if (typeof body.reportId === 'string') reportId = body.reportId.trim();
    else if (typeof body.report?.id === 'string') reportId = body.report.id.trim();
  } catch {
    return NextResponse.json({ error: 'Could not read the request.' }, { status: 400 });
  }

  if (!reportId || !/^[A-Za-z0-9_-]{1,128}$/.test(reportId)) {
    return NextResponse.json({ error: 'A valid reportId is required.' }, { status: 400 });
  }

  // ── Rate limit ────────────────────────────────────────────────────────────
  const now = Date.now();
  if (await overRateLimit(user.uid, idToken, now)) {
    return NextResponse.json(
      {
        error: `That is ${RATE_LIMIT} reports sent to the City in the last hour. Give it an hour before sending more.`,
      },
      { status: 429 },
    );
  }

  // ── Read the report from the database, never from the body ───────────────
  const stored = await restGetDoc(`reports/${reportId}`, idToken);
  if (!stored.ok) {
    return NextResponse.json(
      { error: 'Could not read that report from the database.' },
      { status: 502 },
    );
  }
  if (!stored.data) {
    return NextResponse.json({ error: 'That report does not exist.' }, { status: 404 });
  }

  const parsed = toSummary(reportId, stored.data);
  if (!parsed) {
    return NextResponse.json(
      { error: 'That report is missing a category, a title or a location, so it was not sent.' },
      { status: 422 },
    );
  }

  const authority = getAuthorityForCategory(parsed.category);
  if (authority.method !== 'email' || !authority.email) {
    return NextResponse.json(
      { error: 'This agency does not take fault reports by email.', authority: authority.id },
      { status: 400 },
    );
  }

  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json(
      { error: 'Email sending is not set up on this deployment.' },
      { status: 503 },
    );
  }

  // Fill the ESCALATION DETAILS block from records we already hold, rather
  // than mailing the City a form with every field blank.
  const reporter = await reporterDetails(asString(stored.data.userId));
  const wardNumber =
    asNumber(stored.data.wardNumber) ?? reporter.wardNumber ?? DEFAULT_WARD_NUMBER;
  const summary: ReportSummary = {
    ...parsed.summary,
    reporterName: parsed.summary.reporterName || reporter.name,
    reporterCell: reporter.cell,
    wardNumber,
    councillorName: councillorNameFor(wardNumber),
    councilReference: asString(stored.data.councilReference),
  };

  const ccList = copyRecipients();
  const fromEmail = process.env.RESEND_FROM_EMAIL ?? 'reports@resend.dev';

  // `@resend.dev` is Resend's sandbox sender. It is not a dead address — it is
  // worse than one. Resend ACCEPTS the send, returns a message id, and then
  // delivers only to the Resend account owner. Every other recipient, City
  // Power included, is dropped without a bounce.
  //
  // So on a deployment with no verified domain the old code took a 200 from
  // Resend as proof, set the report to `submitted_to_jra`, and told the
  // resident "Sent to City Power. We are waiting for their reference number."
  // None of that had happened. It was the only place in this app that told a
  // resident something untrue, and it would have gone unnoticed precisely
  // because it looked like success.
  //
  // We still send — on a test deployment it reaches the owner, which is useful
  // — but nothing downstream is allowed to claim delivery we cannot stand
  // behind. Set RESEND_FROM_EMAIL to an address on a domain verified in Resend
  // and this whole branch goes away.
  const senderUnverified = /@resend\.dev$/i.test(fromEmail);
  if (senderUnverified) {
    console.warn(
      '[submit-to-municipality] RESEND_FROM_EMAIL is unset, so this ticket is ' +
        `being sent from the sandbox address ${fromEmail}. Resend will accept it ` +
        `and deliver it ONLY to the Resend account owner — ${authority.name} will ` +
        'not receive it. Verify a domain in Resend and set RESEND_FROM_EMAIL.',
    );
  }
  const subject = formatEmailSubject(summary);
  const bodyText = formatEmailBody(summary, authority);
  const bodyHtml = formatEmailHtml(summary, authority);

  try {
    const { data, error } = await getResend().emails.send({
      from: fromEmail,
      to: [authority.email],
      ...(ccList.length > 0 ? { cc: ccList } : {}),
      subject,
      text: bodyText,
      html: bodyHtml,
    });

    if (error) {
      console.error('[submit-to-municipality] Resend error:', error);
      return NextResponse.json({ error: error.message }, { status: 502 });
    }

    // ── Close the loop for the resident ───────────────────────────────────
    //
    // The whole point of this round: the person who logged the fault must be
    // able to see that it went to the City, and when. All three writes go
    // through the REST API as the committee member who pressed the button, so
    // the security rules are the same ones the app runs under. None of them may
    // fail the send — the email has already gone out.
    const sentAt = Date.now();
    const sentOn = new Date(sentAt).toLocaleDateString('en-ZA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const timelineNote = senderUnverified
      ? `We tried to send this to ${authority.name} on ${sentOn}, but the ` +
        'Association\u2019s email sender is not verified yet, so we cannot confirm ' +
        'it reached them. The committee has been told and will phone it through.'
      : `Sent to ${authority.name} on ${sentOn}. We are waiting for their reference number.`;

    await restPatchDoc(
      `reports/${reportId}`,
      {
        status: 'submitted_to_jra',
        sentToAgencyAt: sentAt,
        // Which agency, recorded on the report itself.
        //
        // Until now the only trace of WHO got the ticket was the sentence in
        // the timeline event. That reads fine to the resident and is useless to
        // the committee: you cannot filter a sentence, so nobody could answer
        // "how many of our tickets is City Power sitting on?" without opening
        // every report one at a time. The id is the filterable version and the
        // name is what a chase list shows without a lookup table.
        sentToAgencyId: authority.id,
        sentToAgencyName: authority.shortName,
        // True only when we can actually stand behind delivery. The chase list
        // reads this to separate "they are ignoring us" from "it never left
        // the building", which are two different phone calls.
        deliveryConfirmed: !senderUnverified,
        ...(data?.id ? { lastAgencyEmailId: data.id } : {}),
      },
      idToken,
    );

    await restCreateDoc(
      'reportEvents',
      {
        reportId,
        type: 'sent_to_agency',
        note: timelineNote,
        actorRole: 'committee',
        createdAt: sentAt,
      },
      idToken,
    );

    const reporterId = asString(stored.data.userId);
    if (reporterId) {
      await restCreateDoc(
        'notificationQueue',
        {
          uid: reporterId,
          title: senderUnverified
            ? `We could not confirm ${authority.shortName} got your report`
            : `Your report went to ${authority.shortName}`,
          body: senderUnverified
            ? 'The committee will phone it through. Tap to see the details.'
            : 'We are waiting for their reference number.',
          url: `/reports/${reportId}`,
          status: 'queued',
          attempts: 0,
          createdAt: sentAt,
        },
        idToken,
      );
    }

    return NextResponse.json({
      success: true,
      // Not the same question as "did Resend accept it?". The committee screen
      // needs to know whether anybody can rely on this having arrived.
      deliveryConfirmed: !senderUnverified,
      ...(senderUnverified
        ? {
            warning:
              'Sent from an unverified sandbox address, so only the Resend account ' +
              'owner received it. Set RESEND_FROM_EMAIL to a verified domain.',
          }
        : {}),
      emailId: data?.id,
      reportId,
      authority: authority.id,
      authorityName: authority.name,
      emailTo: authority.email,
      subject,
    });
  } catch (err) {
    console.error('[submit-to-municipality] Unexpected error:', err);
    return NextResponse.json({ error: 'Could not send the email.' }, { status: 500 });
  }
}
