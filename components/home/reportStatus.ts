import type { Report } from '@/lib/types';
import type { ChipTone } from '@/components/ui';

/**
 * A resident's fault report, translated into something a resident can read.
 *
 * The raw statuses are `submitted | approved | rejected | submitted_to_jra`,
 * which say what the system did, not what it means for the person waiting.
 * "approved" in particular reads as good news when all it means is that the
 * committee agrees the pothole exists.
 *
 * Plain language per the house tone: not "escalated", but "chasing the City".
 */

export interface ReportStatusView {
  /** The headline: what is happening to this fault right now. */
  label: string;
  /** One extra line of detail, where there is one worth giving. */
  detail?: string;
  tone: ChipTone;
  /** When the last thing happened, so the card can say "moved 2 days ago". */
  movedAt: number;
  /** True while the resident is still owed an outcome. */
  open: boolean;
  /** Past its SLA with no resolution. The one thing worth shouting about. */
  overdue: boolean;
}

export function reportStatusView(report: Report, now: number = Date.now()): ReportStatusView {
  const reference = report.jraSubmission?.referenceNumber ?? report.councilReference;

  const movedAt = Math.max(
    report.createdAt ?? 0,
    report.approvedAt ?? 0,
    report.committeeNoteAt ?? 0,
    report.escalatedAt ?? 0,
    report.escalatedToWardAt ?? 0,
    report.jraSubmission?.timestamp ?? 0,
  );

  const open =
    report.status === 'submitted' ||
    report.status === 'approved' ||
    report.status === 'submitted_to_jra';

  const overdue = Boolean(open && report.slaDueAt && report.slaDueAt < now);

  /* Most specific fact first: a resident cares far more that their report is
     now with the councillor than that its status field says "approved". */
  if (report.status === 'rejected') {
    return {
      label: 'Closed',
      detail: 'The committee did not take this one further.',
      tone: 'neutral',
      movedAt,
      open: false,
      overdue: false,
    };
  }

  if (report.escalatedToWardAt) {
    return {
      label: 'With the councillor',
      detail: report.escalationNote?.trim() || 'We are chasing the City through Ward 134.',
      tone: 'warn',
      movedAt,
      open,
      overdue,
    };
  }

  if (report.status === 'submitted_to_jra') {
    return {
      label: 'Logged with the City',
      detail: reference ? `City reference ${reference}` : 'Waiting for the City to action it.',
      tone: 'info',
      movedAt,
      open,
      overdue,
    };
  }

  if (report.status === 'approved') {
    return {
      label: overdue ? 'Overdue at the City' : 'Confirmed by the committee',
      detail: reference
        ? `City reference ${reference}`
        : overdue
          ? 'Past the time the City said it would take. We are following up.'
          : 'Next step is getting it logged with the City.',
      tone: overdue ? 'critical' : 'good',
      movedAt,
      open,
      overdue,
    };
  }

  return {
    label: 'Waiting for the committee',
    detail: 'Someone on the committee will check it and log it with the City.',
    tone: 'neutral',
    movedAt,
    open,
    overdue,
  };
}

/** Open faults first, then whatever moved most recently. */
export function sortForHome(reports: Report[], now: number = Date.now()): Report[] {
  return [...reports].sort((a, b) => {
    const va = reportStatusView(a, now);
    const vb = reportStatusView(b, now);
    if (va.overdue !== vb.overdue) return va.overdue ? -1 : 1;
    if (va.open !== vb.open) return va.open ? -1 : 1;
    return vb.movedAt - va.movedAt;
  });
}

/**
 * The single most important thing about this resident's reports, or undefined.
 * Goes in the greeting, where it is the first thing read.
 */
export function headlineForReports(reports: Report[], now: number = Date.now()): string | undefined {
  const views = reports.map((r) => reportStatusView(r, now));
  const overdue = views.filter((v) => v.overdue).length;
  if (overdue > 0) {
    return overdue === 1
      ? 'One of your faults is overdue at the City'
      : `${overdue} of your faults are overdue at the City`;
  }
  const withCouncillor = views.filter((v) => v.open && v.label === 'With the councillor').length;
  if (withCouncillor > 0) {
    return withCouncillor === 1
      ? 'Your fault is now with the ward councillor'
      : `${withCouncillor} of your faults are with the ward councillor`;
  }
  return undefined;
}
