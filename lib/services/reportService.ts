import { db } from '@/lib/firebase/config';
import {
  collection,
  addDoc,
  doc,
  deleteField,
  getDoc,
  updateDoc,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { Report } from '@/lib/types';
import {
  LifecycleReport,
  NewReportEvent,
  ReportActorRole,
  ReportEvent,
  ReportEventType,
} from '@/lib/types/reports';
import { defaultSeverity, computeSlaDueAt, slaHoursFor } from '@/lib/services/slaService';
import { getAuthorityForCategory } from '@/lib/services/municipalityService';
import { notifyUser } from '@/lib/services/notificationService';

const EVENTS_COL = 'reportEvents';

/**
 * How this module tells a resident their report moved.
 *
 * On the client — a resident logging a fault, a committee member pressing a
 * button — this is `notifyUser` from the notification spine, exactly as the
 * build contract says.
 *
 * On the server it cannot be. `notificationService` uses the Firestore *client*
 * SDK, so from a route handler with nobody signed in it writes nothing and
 * swallows the error (A2's handoff is explicit about this). The nightly sweep
 * therefore replaces the notifier with a server-side writer before it runs —
 * see `app/api/cron/_lib/serverNotify.ts`. Same queue document either way, so
 * a resident cannot tell which path told them.
 */
export type ReportNotifier = (
  uid: string,
  payload: { title: string; body: string; url?: string },
) => Promise<void>;

let notifier: ReportNotifier = notifyUser;

/** Swap in a server-side notifier. Server code only; never call from a page. */
export function setReportNotifier(fn: ReportNotifier): void {
  notifier = fn;
}

/** Firestore rejects `undefined`. Drop those keys before every write. */
function clean<T extends Record<string, unknown>>(data: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}

function dayMonth(ms: number): string {
  return new Date(ms).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ─── The timeline ─────────────────────────────────────────────────────────────

/**
 * Append one line to a report's timeline.
 *
 * Append-only: nothing in this file ever edits or deletes a `reportEvents`
 * document. The timeline is the one place a resident can see what really
 * happened to their report, so it has to be a record, not a status field.
 *
 * Never throws — a timeline write must not be able to roll back the status
 * change that triggered it.
 */
export async function addReportEvent(event: NewReportEvent): Promise<void> {
  try {
    await addDoc(collection(db, EVENTS_COL), clean({ ...event }));
  } catch (err) {
    console.error('addReportEvent failed (swallowed):', err);
  }
}

/** The timeline for one report, oldest first — the order a resident reads it in. */
export async function getReportEvents(reportId: string): Promise<ReportEvent[]> {
  const q = query(
    collection(db, EVENTS_COL),
    where('reportId', '==', reportId),
    orderBy('createdAt', 'asc'),
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as ReportEvent));
}

/**
 * Who logged this report?
 *
 * Callers that already have the report pass the uid in; the older call sites
 * (the admin screen) do not, so rather than leave those residents un-notified
 * we spend one read to find out. Returns undefined if we cannot tell, and the
 * notification is simply skipped — never guessed.
 */
async function reporterIdFor(reportId: string, provided?: string): Promise<string | undefined> {
  if (provided) return provided;
  try {
    const snap = await getDoc(doc(db, 'reports', reportId));
    const uid = snap.data()?.userId;
    return typeof uid === 'string' ? uid : undefined;
  } catch (err) {
    console.warn('Could not work out who logged this report:', err);
    return undefined;
  }
}

/**
 * Tell the resident their report moved, and record the move on the timeline.
 *
 * One call per transition keeps the two in step: if a status change is worth a
 * timeline line, it is worth a notification, and vice versa.
 */
async function recordTransition(
  reportId: string,
  reporterId: string | undefined,
  type: ReportEventType,
  note: string,
  actorRole: ReportActorRole,
  notice?: { title: string; body: string },
  councilReference?: string,
): Promise<void> {
  await addReportEvent({
    reportId,
    type,
    note,
    actorRole,
    councilReference,
    createdAt: Timestamp.now().toMillis(),
  });
  if (reporterId && notice) {
    try {
      await notifier(reporterId, {
        title: notice.title,
        body: notice.body,
        url: `/reports/${reportId}`,
      });
    } catch (err) {
      // A failed notification must never roll back the status change that
      // triggered it. `notifyUser` already swallows; a custom notifier might not.
      console.error('Report notification failed (swallowed):', err);
    }
  }
}

// ─── Reads ────────────────────────────────────────────────────────────────────

export async function getReport(reportId: string): Promise<LifecycleReport | null> {
  const snap = await getDoc(doc(db, 'reports', reportId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as LifecycleReport;
}

export async function getUserReports(userId: string): Promise<LifecycleReport[]> {
  const q = query(
    collection(db, 'reports'),
    where('userId', '==', userId),
    orderBy('createdAt', 'desc')
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as LifecycleReport));
}

export async function getApprovedReports(limit_count = 50): Promise<Report[]> {
  const q = query(
    collection(db, 'reports'),
    where('status', '==', 'approved'),
    orderBy('approvedAt', 'desc'),
    limit(limit_count)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Report));
}

export async function getPendingReports(): Promise<Report[]> {
  const q = query(
    collection(db, 'reports'),
    where('status', '==', 'submitted'),
    orderBy('createdAt', 'asc')
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Report));
}

/** Fetch ALL reports regardless of status, newest first. Used by the committee panel and the Scoreboard. */
export async function getAllReports(limitCount = 300): Promise<LifecycleReport[]> {
  const q = query(
    collection(db, 'reports'),
    orderBy('createdAt', 'desc'),
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as LifecycleReport));
}

// ─── Writes ───────────────────────────────────────────────────────────────────

export async function createReport(
  userId: string,
  reportData: Omit<Report, 'id' | 'createdAt' | 'userId'>
): Promise<string> {
  const createdAt = Timestamp.now().toMillis();
  const severity = reportData.severity ?? defaultSeverity(reportData.category);
  const slaDueAt = computeSlaDueAt({ category: reportData.category, severity, createdAt });
  const reportRef = await addDoc(
    collection(db, 'reports'),
    clean({ ...reportData, userId, severity, slaDueAt, createdAt }),
  );

  await addReportEvent({
    reportId: reportRef.id,
    type: 'logged',
    note: `You logged this ${reportData.category.toLowerCase()} on ${dayMonth(createdAt)}.`,
    actorRole: 'resident',
    createdAt,
  });

  return reportRef.id;
}

export async function approveReport(
  reportId: string,
  adminId: string,
  pointsAwarded: number,
  report?: Pick<Report, 'category' | 'severity'> & { userId?: string },
): Promise<void> {
  const reportRef = doc(db, 'reports', reportId);
  const approvedAt = Timestamp.now().toMillis();
  const update: Record<string, unknown> = {
    status: 'approved',
    approvedAt,
    approvedBy: adminId,
    points: pointsAwarded,
  };
  // Re-anchor the SLA clock to approval time once the fault is confirmed.
  let dueAt: number | undefined;
  if (report) {
    dueAt = computeSlaDueAt({
      category: report.category,
      severity: report.severity,
      createdAt: approvedAt,
      approvedAt,
    });
    update.slaDueAt = dueAt;
  }
  await updateDoc(reportRef, clean(update));

  const agency = report ? getAuthorityForCategory(report.category).shortName : 'the City';
  await recordTransition(
    reportId,
    await reporterIdFor(reportId, report?.userId),
    'confirmed',
    dueAt
      ? `The committee checked this and it is going to ${agency}. They are supposed to deal with it by ${dayMonth(dueAt)}.`
      : `The committee checked this and it is going to ${agency}.`,
    'committee',
    {
      title: 'Your report was checked',
      body: `The committee confirmed your report and it is going to ${agency}.`,
    },
  );
}

export async function rejectReport(
  reportId: string,
  adminId: string,
  reason?: string,
  reporterId?: string,
): Promise<void> {
  const reportRef = doc(db, 'reports', reportId);
  await updateDoc(reportRef, {
    status: 'rejected',
    approvedAt: Timestamp.now().toMillis(),
    approvedBy: adminId,
    points: 0,
  });

  await recordTransition(
    reportId,
    await reporterIdFor(reportId, reporterId),
    'declined',
    reason?.trim()
      ? `The committee is not taking this further: ${reason.trim()}`
      : 'The committee is not taking this one further. Ask the committee if you think that is wrong.',
    'committee',
    {
      title: 'Your report was closed',
      body: 'The committee is not taking this one further. Tap to see why.',
    },
  );
}

/** Save a committee note (and optional council reference) on a report document. */
export async function addCommitteeNote(
  reportId: string,
  note: string,
  committeeUserId: string,
  councilReference?: string,
  reporterId?: string,
): Promise<void> {
  const reportRef = doc(db, 'reports', reportId);
  const now = Timestamp.now().toMillis();
  const ref = councilReference?.trim();
  await updateDoc(
    reportRef,
    clean({
      committeeNote: note,
      committeeNoteAt: now,
      committeeNoteBy: committeeUserId,
      ...(ref ? { councilReference: ref, escalatedAt: now } : {}),
    }),
  );

  const notifyId = await reporterIdFor(reportId, reporterId);

  if (ref) {
    await recordTransition(
      reportId,
      notifyId,
      'reference',
      `The City logged it under reference ${ref}.${note.trim() ? ` ${note.trim()}` : ''}`,
      'committee',
      {
        title: 'The City gave us a reference',
        body: `Your report is on the City's system as ${ref}.`,
      },
      ref,
    );
  } else {
    await recordTransition(
      reportId,
      notifyId,
      'note',
      note.trim(),
      'committee',
      { title: 'Update on your report', body: note.trim().slice(0, 140) },
    );
  }
}

export async function markReportAsSubmittedToJRA(
  reportId: string,
  submissionId: string,
  referenceNumber: string,
  options?: { reporterId?: string; authorityName?: string },
): Promise<void> {
  const reportRef = doc(db, 'reports', reportId);
  const timestamp = Timestamp.now().toMillis();
  await updateDoc(reportRef, {
    status: 'submitted_to_jra',
    jraSubmission: clean({ id: submissionId, timestamp, referenceNumber }),
  });

  const agency = options?.authorityName ?? 'the City';
  const ref = referenceNumber?.trim();
  await recordTransition(
    reportId,
    await reporterIdFor(reportId, options?.reporterId),
    'sent_to_agency',
    ref
      ? `Sent to ${agency} on ${dayMonth(timestamp)} — their reference is ${ref}.`
      : `Sent to ${agency} on ${dayMonth(timestamp)}. We are waiting for a reference number.`,
    'committee',
    {
      title: `Your report went to ${agency}`,
      body: ref ? `Reference ${ref}.` : 'We are waiting for their reference number.',
    },
    ref || undefined,
  );
}

/**
 * Record that we went back to the agency because nothing had happened.
 *
 * `chaseCount` is what stops the cron sweep mailing the City about the same
 * pothole every single morning.
 */
export async function recordChase(
  reportId: string,
  note: string,
  options?: { reporterId?: string; chaseCount?: number; actorRole?: ReportActorRole },
): Promise<void> {
  const now = Timestamp.now().toMillis();
  await updateDoc(
    doc(db, 'reports', reportId),
    clean({ chasedAt: now, chaseCount: (options?.chaseCount ?? 0) + 1 }),
  );

  await recordTransition(
    reportId,
    await reporterIdFor(reportId, options?.reporterId),
    'chased',
    note,
    options?.actorRole ?? 'system',
    { title: 'We chased the City', body: note.slice(0, 140) },
  );
}

/** Escalate a report to the Ward Councillor group (manual or auto). */
export async function escalateReport(
  reportId: string,
  note?: string,
  options?: { reporterId?: string; councillorLabel?: string; emailSent?: boolean; actorRole?: ReportActorRole },
): Promise<void> {
  const escalatedToWardAt = Timestamp.now().toMillis();
  await updateDoc(
    doc(db, 'reports', reportId),
    clean({
      escalatedToWardAt,
      ...(note?.trim() ? { escalationNote: note.trim() } : {}),
      ...(options?.emailSent ? { escalationEmailSentAt: escalatedToWardAt } : {}),
    }),
  );

  const who = options?.councillorLabel ?? 'the ward councillor';
  // Say only what actually happened. If no email left the building, the
  // timeline must not claim one did.
  const headline = options?.emailSent
    ? `The City ran out of time, so this was emailed to ${who} on ${dayMonth(escalatedToWardAt)}.`
    : `The City ran out of time, so this is now flagged for ${who} (${dayMonth(
        escalatedToWardAt,
      )}). Nobody has emailed them yet — the committee does that by hand, because the councillor's email address is not in the app.`;

  await recordTransition(
    reportId,
    await reporterIdFor(reportId, options?.reporterId),
    'escalated',
    `${headline}${note?.trim() ? ` ${note.trim()}` : ''}`,
    options?.actorRole ?? 'committee',
    {
      title: 'Your report went to the councillor',
      body: options?.emailSent
        ? `The City ran out of time, so we handed it to ${who}.`
        : `The City ran out of time. This is flagged for ${who} and the committee is forwarding it.`,
    },
  );
}

/**
 * Mark a fault as actually fixed.
 *
 * This is the only thing that counts as "resolved" on the public Scoreboard. A
 * reference number is not a fix, and neither is a closed ticket on the City's
 * side — somebody has to have seen the hole filled in.
 */
export async function resolveReport(
  reportId: string,
  committeeUserId: string,
  options?: { note?: string; reporterId?: string },
): Promise<void> {
  const resolvedAt = Timestamp.now().toMillis();
  await updateDoc(
    doc(db, 'reports', reportId),
    clean({
      resolvedAt,
      resolvedBy: committeeUserId,
      ...(options?.note?.trim() ? { resolutionNote: options.note.trim() } : {}),
    }),
  );

  await recordTransition(
    reportId,
    await reporterIdFor(reportId, options?.reporterId),
    'resolved',
    `Fixed — confirmed on ${dayMonth(resolvedAt)}.${options?.note?.trim() ? ` ${options.note.trim()}` : ''}`,
    'committee',
    { title: 'Your report is fixed 🎉', body: 'The committee confirmed this one is sorted.' },
  );
}

/** Undo a wrong "fixed" mark. Writes a plain note so the timeline stays honest. */
export async function reopenReport(
  reportId: string,
  committeeUserId: string,
  reason: string,
  reporterId?: string,
): Promise<void> {
  const now = Timestamp.now().toMillis();
  await updateDoc(
    doc(db, 'reports', reportId),
    clean({
      resolvedAt: deleteField(),
      resolvedBy: deleteField(),
      resolutionNote: deleteField(),
      slaDueAt: now + slaHoursFor('Other') * 3_600_000,
      reopenedAt: now,
      reopenedBy: committeeUserId,
    }),
  );

  await recordTransition(
    reportId,
    await reporterIdFor(reportId, reporterId),
    'note',
    `Marked as fixed too soon — it is open again. ${reason.trim()}`.trim(),
    'committee',
    { title: 'Your report is open again', body: 'It was marked fixed too soon. We are back on it.' },
  );
}
