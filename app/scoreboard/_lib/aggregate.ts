/**
 * Turning real report documents into the numbers on the public Scoreboard.
 *
 * Rules this file follows, because the page is meant to be screenshotted and
 * sent to journalists, other suburbs and the councillor:
 *
 *  - Every figure is a count of, or a statistic over, actual `reports`
 *    documents. Nothing is seeded, modelled, extrapolated or smoothed.
 *  - "Resolved" means a human confirmed the fault was fixed (`resolvedAt`). A
 *    council reference number is not a repair.
 *  - Medians are withheld below `MIN_SAMPLE_FOR_AVERAGE` data points and the
 *    sample size travels with every statistic, so nobody can quote an average
 *    of three.
 *  - Reward submissions (pavement care, poster removal, greening) are not
 *    faults and are left out of every fault figure.
 *
 * Pure functions only — no Firestore, no React. Called from the committee panel
 * (where a staff user is signed in) and from the daily sweep.
 */

import { isRewardCategory, type ReportCategory } from '@/lib/types';
import {
  MIN_SAMPLE_FOR_AVERAGE,
  type AgencyStat,
  type CategoryStat,
  type LifecycleReport,
  type MonthStat,
  type ScoreboardStats,
} from '@/lib/types/reports';
import {
  computeSlaDueAt,
  daysToResolve,
  isFinished,
  isOverdue,
  resolvedWithinWindow,
  slaDaysFor,
} from '@/lib/services/slaService';
import { AUTHORITIES, getAuthorityForCategory } from '@/lib/services/municipalityService';

/** Only faults count towards accountability figures. */
export function faultsOnly(reports: LifecycleReport[]): LifecycleReport[] {
  return reports.filter((r) => !isRewardCategory(r.category));
}

function isResolved(report: LifecycleReport): boolean {
  return typeof report.resolvedAt === 'number';
}

function wasSentToAgency(report: LifecycleReport): boolean {
  return report.status === 'submitted_to_jra' || !!report.jraSubmission || !!report.councilReference;
}

/**
 * The median, to one decimal place — or null when there are too few data points
 * to say anything. Never the mean: one fault that took two years would drag a
 * mean into fiction.
 */
export function median(values: number[]): number | null {
  if (values.length < MIN_SAMPLE_FOR_AVERAGE) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const raw = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Math.round(raw * 10) / 10;
}

function monthKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function categoryStat(category: ReportCategory, reports: LifecycleReport[]): CategoryStat {
  const resolved = reports.filter(isResolved);
  const days = resolved
    .map((r) => daysToResolve(r))
    .filter((d): d is number => d !== null);
  return {
    category,
    logged: reports.length,
    sentToAgency: reports.filter(wasSentToAgency).length,
    resolved: resolved.length,
    escalated: reports.filter((r) => !!r.escalatedToWardAt).length,
    medianDaysToResolve: median(days),
    resolvedSample: resolved.length,
  };
}

function agencyStat(authorityId: string, reports: LifecycleReport[]): AgencyStat {
  const authority = AUTHORITIES.find((a) => a.id === authorityId);
  const resolved = reports.filter(isResolved);
  const days = resolved.map((r) => daysToResolve(r)).filter((d): d is number => d !== null);
  return {
    authorityId,
    authorityName: authority?.name ?? authorityId,
    responsibleFor: authority?.categories ?? [],
    logged: reports.length,
    sentToAgency: reports.filter(wasSentToAgency).length,
    resolved: resolved.length,
    escalated: reports.filter((r) => !!r.escalatedToWardAt).length,
    resolvedWithinTheirWindow: resolved.filter((r) => resolvedWithinWindow(r) === true).length,
    resolvedLate: resolved.filter((r) => resolvedWithinWindow(r) === false).length,
    openAndOverdue: reports.filter((r) => isOverdue(r)).length,
    medianDaysToResolve: median(days),
    resolvedSample: resolved.length,
  };
}

/**
 * Build the whole public stats document from the reports given.
 *
 * `now` is injectable so "overdue" is computed against one consistent instant
 * rather than drifting mid-calculation.
 */
export function buildScoreboardStats(
  allReports: LifecycleReport[],
  now = Date.now(),
): ScoreboardStats {
  const reports = faultsOnly(allReports);

  if (reports.length === 0) {
    return {
      generatedAt: now,
      sampleSize: 0,
      firstReportAt: null,
      totals: {
        logged: 0,
        confirmed: 0,
        sentToAgency: 0,
        withReference: 0,
        resolved: 0,
        escalated: 0,
        openNow: 0,
        openAndOverdue: 0,
      },
      medianDaysToResolve: null,
      resolvedSample: 0,
      byCategory: [],
      byMonth: [],
      byAgency: [],
    };
  }

  const resolved = reports.filter(isResolved);
  const allDays = resolved.map((r) => daysToResolve(r)).filter((d): d is number => d !== null);

  // ── By category ───────────────────────────────────────────────────────────
  const byCategoryMap = new Map<ReportCategory, LifecycleReport[]>();
  for (const r of reports) {
    const list = byCategoryMap.get(r.category) ?? [];
    list.push(r);
    byCategoryMap.set(r.category, list);
  }
  const byCategory = [...byCategoryMap.entries()]
    .map(([category, list]) => categoryStat(category, list))
    .sort((a, b) => b.logged - a.logged);

  // ── By month (oldest first, last 12 months that have any activity) ────────
  const byMonthMap = new Map<string, MonthStat>();
  const touchMonth = (key: string): MonthStat => {
    const existing = byMonthMap.get(key);
    if (existing) return existing;
    const fresh: MonthStat = { month: key, logged: 0, resolved: 0, escalated: 0 };
    byMonthMap.set(key, fresh);
    return fresh;
  };
  for (const r of reports) {
    touchMonth(monthKey(r.createdAt)).logged += 1;
    if (typeof r.resolvedAt === 'number') touchMonth(monthKey(r.resolvedAt)).resolved += 1;
    if (typeof r.escalatedToWardAt === 'number') {
      touchMonth(monthKey(r.escalatedToWardAt)).escalated += 1;
    }
  }
  const byMonth = [...byMonthMap.values()].sort((a, b) => a.month.localeCompare(b.month)).slice(-12);

  // ── By agency ─────────────────────────────────────────────────────────────
  const byAgencyMap = new Map<string, LifecycleReport[]>();
  for (const r of reports) {
    const id = getAuthorityForCategory(r.category).id;
    const list = byAgencyMap.get(id) ?? [];
    list.push(r);
    byAgencyMap.set(id, list);
  }
  const byAgency = [...byAgencyMap.entries()]
    .map(([id, list]) => agencyStat(id, list))
    .sort((a, b) => b.logged - a.logged);

  return {
    generatedAt: now,
    sampleSize: reports.length,
    firstReportAt: reports.reduce((min, r) => Math.min(min, r.createdAt), reports[0].createdAt),
    totals: {
      logged: reports.length,
      confirmed: reports.filter((r) => r.status === 'approved' || wasSentToAgency(r)).length,
      sentToAgency: reports.filter(wasSentToAgency).length,
      withReference: reports.filter((r) => !!r.councilReference || !!r.jraSubmission?.referenceNumber)
        .length,
      resolved: resolved.length,
      escalated: reports.filter((r) => !!r.escalatedToWardAt).length,
      openNow: reports.filter((r) => !isFinished(r)).length,
      openAndOverdue: reports.filter((r) => isOverdue(r, now)).length,
    },
    medianDaysToResolve: median(allDays),
    resolvedSample: resolved.length,
    byCategory,
    byMonth,
    byAgency,
  };
}

/** Plain-language label for how long an agency is supposed to take. */
export function windowDaysFor(category: ReportCategory): number {
  return slaDaysFor(category);
}

/** Exported for the detail page: the due date a report is actually working to. */
export function dueAtFor(report: LifecycleReport): number {
  return report.slaDueAt ?? computeSlaDueAt(report);
}
