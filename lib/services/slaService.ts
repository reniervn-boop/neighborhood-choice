import { Report, ReportCategory, ReportSeverity, isRewardCategory } from '@/lib/types';
import type { LifecycleReport } from '@/lib/types/reports';

// ─── SLA Configuration ────────────────────────────────────────────────────────
// Brainmap: "Escalations should automatically happen when the SLA runs out for
// that item — depending on the severity SLA is different. E.g. street lights
// have a different escalation to when all the power in the suburb is [out]."
//
// Base SLA (hours) per category — the time the responsible authority has to
// action a fault before it auto-escalates to the Ward Councillor group.

const BASE_SLA_HOURS: Record<ReportCategory, number> = {
  'Water Main': 12,      // burst pipes / no water — urgent
  // Premises or street with no power. Deliberately the same window as a burst
  // water main, which is the shortest window this table already allows for a
  // loss-of-service fault — not a stricter one invented here. Paired with a
  // 'high' default severity below it lands on a 6-hour effective window, which
  // is what makes a street outage escalate to the ward councillor on the same
  // day, while a single 'Streetlight' (120h / medium) still takes five.
  'Power Outage': 12,
  'Traffic Light': 24,   // robot down — safety critical
  Stormwater: 72,
  Pothole: 168,          // 7 days
  Streetlight: 120,      // 5 days
  Pavement: 336,         // 14 days
  Graffiti: 336,
  Other: 168,
  // Reward categories — not faults, no meaningful SLA
  'Pavement Care': 8760,
  'Poster Removal': 8760,
  'Garden/Greening': 8760,
};

/** Default severity inferred from category when none is set. */
const DEFAULT_SEVERITY: Record<ReportCategory, ReportSeverity> = {
  'Water Main': 'high',
  'Power Outage': 'high',
  'Traffic Light': 'high',
  Stormwater: 'medium',
  Pothole: 'medium',
  Streetlight: 'medium',
  Pavement: 'low',
  Graffiti: 'low',
  Other: 'medium',
  'Pavement Care': 'low',
  'Poster Removal': 'low',
  'Garden/Greening': 'low',
};

/** Multiplier applied to the base SLA by severity (higher → escalates sooner). */
const SEVERITY_FACTOR: Record<ReportSeverity, number> = {
  critical: 0.25,
  high: 0.5,
  medium: 1,
  low: 1.5,
};

export function defaultSeverity(category: ReportCategory): ReportSeverity {
  return DEFAULT_SEVERITY[category] ?? 'medium';
}

/** SLA window in hours for a category + severity. */
export function slaHoursFor(category: ReportCategory, severity?: ReportSeverity): number {
  const base = BASE_SLA_HOURS[category] ?? 168;
  const sev = severity ?? defaultSeverity(category);
  return Math.max(1, Math.round(base * SEVERITY_FACTOR[sev]));
}

/**
 * Compute the SLA due timestamp for a report. Anchored on approval (when the
 * fault is confirmed and sent onward) or creation if not yet approved.
 */
export function computeSlaDueAt(report: Pick<Report, 'category' | 'severity' | 'createdAt' | 'approvedAt'>): number {
  const anchor = report.approvedAt ?? report.createdAt;
  return anchor + slaHoursFor(report.category, report.severity) * 3_600_000;
}

/** How long the responsible agency has, in whole days, rounded up. */
export function slaDaysFor(category: ReportCategory, severity?: ReportSeverity): number {
  return Math.max(1, Math.ceil(slaHoursFor(category, severity) / 24));
}

/** Plain-language version of the window, for resident-facing copy. */
export function slaWindowLabel(category: ReportCategory, severity?: ReportSeverity): string {
  const hours = slaHoursFor(category, severity);
  if (hours < 24) return `${hours} hours`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
}

export type EscalationStatus = 'within_sla' | 'breached' | 'escalated' | 'resolved';

/**
 * A report counts as finished only when somebody has seen it fixed, or the
 * committee closed it.
 *
 * It deliberately does NOT count a council reference number. A reference means
 * the City has written the fault down, not that anyone has filled the hole —
 * treating it as "resolved" is how a fault report quietly disappears, which is
 * the exact thing this app exists to stop. Reward submissions are not faults,
 * so they never escalate.
 */
export function isFinished(report: LifecycleReport): boolean {
  return (
    report.status === 'rejected' ||
    typeof report.resolvedAt === 'number' ||
    isRewardCategory(report.category)
  );
}

export function escalationStatus(report: LifecycleReport, now = Date.now()): EscalationStatus {
  if (isFinished(report)) return 'resolved';
  if (report.escalatedToWardAt) return 'escalated';
  const due = report.slaDueAt ?? computeSlaDueAt(report);
  return now > due ? 'breached' : 'within_sla';
}

/** Reports whose SLA has lapsed and that have NOT yet been escalated. */
export function isEscalatable(report: LifecycleReport, now = Date.now()): boolean {
  return escalationStatus(report, now) === 'breached';
}

/** Hours remaining (negative if overdue) before SLA breach. */
export function hoursToBreach(report: Report, now = Date.now()): number {
  const due = report.slaDueAt ?? computeSlaDueAt(report);
  return Math.round((due - now) / 3_600_000);
}

/** Whether a still-open fault is already past the time the agency is allowed. */
export function isOverdue(report: LifecycleReport, now = Date.now()): boolean {
  if (isFinished(report)) return false;
  const due = report.slaDueAt ?? computeSlaDueAt(report);
  return now > due;
}

/**
 * Days from logging to fixed, for a resolved report. Null when it isn't fixed.
 * Fractions are kept so a same-day fix is not rounded up to a whole day.
 */
export function daysToResolve(report: LifecycleReport): number | null {
  if (typeof report.resolvedAt !== 'number') return null;
  return Math.max(0, (report.resolvedAt - report.createdAt) / 86_400_000);
}

/** Was it fixed inside the window the agency is supposed to work to? */
export function resolvedWithinWindow(report: LifecycleReport): boolean | null {
  if (typeof report.resolvedAt !== 'number') return null;
  const due = report.slaDueAt ?? computeSlaDueAt(report);
  return report.resolvedAt <= due;
}
