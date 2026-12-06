/**
 * Turn whatever is in `publicStats/scoreboard` into a `ScoreboardStats`, or
 * nothing at all.
 *
 * The Scoreboard is rendered from a document read over the Firestore REST API,
 * so the page cannot assume the shape. If a field is missing or the wrong type
 * the page must show "no figures published yet" rather than `NaN` or `undefined`
 * next to the word "potholes" — a public accountability page that prints
 * nonsense is worse than one that admits it has nothing.
 */

import type {
  AgencyStat,
  CategoryStat,
  MonthStat,
  ScoreboardStats,
} from '@/lib/types/reports';
import type { ReportCategory } from '@/lib/types';

type Unknown = Record<string, unknown>;

function isRecord(value: unknown): value is Unknown {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A median is either a real number or deliberately absent. Never zero-by-default. */
function maybeNum(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function strArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function parseCategory(raw: unknown): CategoryStat | null {
  if (!isRecord(raw) || typeof raw.category !== 'string') return null;
  return {
    category: raw.category as ReportCategory,
    logged: num(raw.logged),
    sentToAgency: num(raw.sentToAgency),
    resolved: num(raw.resolved),
    escalated: num(raw.escalated),
    medianDaysToResolve: maybeNum(raw.medianDaysToResolve),
    resolvedSample: num(raw.resolvedSample),
  };
}

function parseMonth(raw: unknown): MonthStat | null {
  if (!isRecord(raw) || typeof raw.month !== 'string') return null;
  return {
    month: raw.month,
    logged: num(raw.logged),
    resolved: num(raw.resolved),
    escalated: num(raw.escalated),
  };
}

function parseAgency(raw: unknown): AgencyStat | null {
  if (!isRecord(raw) || typeof raw.authorityId !== 'string') return null;
  return {
    authorityId: raw.authorityId,
    authorityName: str(raw.authorityName, raw.authorityId),
    responsibleFor: strArray(raw.responsibleFor),
    logged: num(raw.logged),
    sentToAgency: num(raw.sentToAgency),
    resolved: num(raw.resolved),
    escalated: num(raw.escalated),
    resolvedWithinTheirWindow: num(raw.resolvedWithinTheirWindow),
    resolvedLate: num(raw.resolvedLate),
    openAndOverdue: num(raw.openAndOverdue),
    medianDaysToResolve: maybeNum(raw.medianDaysToResolve),
    resolvedSample: num(raw.resolvedSample),
  };
}

export function parseScoreboardStats(raw: unknown): ScoreboardStats | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.generatedAt !== 'number') return null;

  const totals = isRecord(raw.totals) ? raw.totals : {};

  return {
    generatedAt: raw.generatedAt,
    sampleSize: num(raw.sampleSize),
    firstReportAt: maybeNum(raw.firstReportAt),
    totals: {
      logged: num(totals.logged),
      confirmed: num(totals.confirmed),
      sentToAgency: num(totals.sentToAgency),
      withReference: num(totals.withReference),
      resolved: num(totals.resolved),
      escalated: num(totals.escalated),
      openNow: num(totals.openNow),
      openAndOverdue: num(totals.openAndOverdue),
    },
    medianDaysToResolve: maybeNum(raw.medianDaysToResolve),
    resolvedSample: num(raw.resolvedSample),
    byCategory: Array.isArray(raw.byCategory)
      ? raw.byCategory.map(parseCategory).filter((c): c is CategoryStat => c !== null)
      : [],
    byMonth: Array.isArray(raw.byMonth)
      ? raw.byMonth.map(parseMonth).filter((m): m is MonthStat => m !== null)
      : [],
    byAgency: Array.isArray(raw.byAgency)
      ? raw.byAgency.map(parseAgency).filter((a): a is AgencyStat => a !== null)
      : [],
  };
}

/** "March 2026" from "2026-03". */
export function monthLabel(key: string): string {
  const [year, month] = key.split('-');
  const index = Number(month) - 1;
  if (!year || Number.isNaN(index)) return key;
  return new Date(Number(year), index, 1).toLocaleDateString('en-ZA', {
    month: 'short',
    year: 'numeric',
  });
}
