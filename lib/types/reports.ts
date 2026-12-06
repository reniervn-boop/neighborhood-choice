/**
 * Fault lifecycle types.
 *
 * `lib/types.ts` is shared and frozen for this round, so everything new about
 * the life of a fault report lives here.
 *
 * Two ideas:
 *
 *  1. **`reportEvents`** — an append-only timeline. Every time a report moves
 *     (logged → confirmed → sent to the City → chased → escalated → fixed) we
 *     append one document. Nothing is ever edited or deleted, which is what
 *     makes it honest: a resident sees the real dates, including the gaps.
 *  2. **`publicStats/scoreboard`** — the aggregate numbers behind the public
 *     Scoreboard. Counts and medians only, no personal data, every figure
 *     traceable to real report documents.
 */

import type { Report, ReportCategory } from '@/lib/types';

// ─── The timeline ────────────────────────────────────────────────────────────

export type ReportEventType =
  /** The resident logged it in the app. */
  | 'logged'
  /** The committee looked at it and confirmed it is a real fault. */
  | 'confirmed'
  /** The committee decided this is not a fault for the City. */
  | 'declined'
  /** Sent to the responsible agency (JRA, Joburg Water, City Power…). */
  | 'sent_to_agency'
  /** The agency gave us a reference number. */
  | 'reference'
  /** We went back to the agency because nothing had happened. */
  | 'chased'
  /** Handed to the ward councillor because the agency ran out of time. */
  | 'escalated'
  /** Fixed. */
  | 'resolved'
  /** A plain update from the committee with no status change. */
  | 'note';

export type ReportActorRole = 'resident' | 'committee' | 'system';

/**
 * One line of a report's timeline — exactly the shape agreed in the build
 * contract. Extra detail goes in `note`, in plain language, because `note` is
 * what the resident actually reads.
 */
export interface ReportEvent {
  id: string;
  reportId: string;
  type: ReportEventType;
  note: string;
  actorRole: ReportActorRole;
  councilReference?: string;
  createdAt: number;
}

/** What goes into Firestore (no id — Firestore assigns it). */
export type NewReportEvent = Omit<ReportEvent, 'id'>;

/**
 * Lifecycle fields written onto a `reports` document by this round's code.
 *
 * `Report` in `lib/types.ts` cannot be edited this round, and Firestore is
 * schemaless, so the new fields are declared here and merged into the type at
 * the point of use.
 */
export interface ReportLifecycleFields {
  /** When the committee marked the fault as actually fixed. */
  resolvedAt?: number;
  resolvedBy?: string;
  resolutionNote?: string;
  /** Last time we went back to the agency about it. */
  chasedAt?: number;
  /** How many times we have chased. Capped so we don't spam the City. */
  chaseCount?: number;
  /** When the councillor escalation email actually left the building. */
  escalationEmailSentAt?: number;
  /** When the Association last emailed the agency about it from the app. */
  sentToAgencyAt?: number;
  /** Which agency got it — the stable id, for filtering a chase list. */
  sentToAgencyId?: string;
  /** The same agency's short name, so a list can name it without a lookup. */
  sentToAgencyName?: string;
  /**
   * Whether the send can be relied on. False when the app mailed the agency
   * from an unverified sandbox address, which Resend accepts and then drops.
   * Absent on reports sent before this was recorded — treat absent as unknown,
   * not as false.
   */
  deliveryConfirmed?: boolean;
  /** Resend's id for that email, so a bounce can be traced. */
  lastAgencyEmailId?: string;
  /** Set when a "fixed" mark was undone, so the timeline can say so. */
  reopenedAt?: number;
  reopenedBy?: string;
}

/** A report plus the lifecycle fields this round adds. */
export type LifecycleReport = Report & ReportLifecycleFields;

/** Human, non-jargon labels for the timeline. */
export const EVENT_LABEL: Record<ReportEventType, string> = {
  logged: 'You logged it',
  confirmed: 'Checked by the committee',
  declined: 'Not taken further',
  sent_to_agency: 'Sent to the City',
  reference: 'The City gave us a reference',
  chased: 'We chased the City',
  escalated: 'Handed to the ward councillor',
  resolved: 'Fixed',
  note: 'Update',
};

export const EVENT_ICON: Record<ReportEventType, string> = {
  logged: '📝',
  confirmed: '✅',
  declined: '⚪',
  sent_to_agency: '📮',
  reference: '🔖',
  chased: '📣',
  escalated: '🏛️',
  resolved: '🎉',
  note: '💬',
};

// ─── The public Scoreboard ───────────────────────────────────────────────────

/**
 * Below this many data points we refuse to show an average or a median — a
 * "median of 2" on a public accountability page is noise wearing a tie.
 */
export const MIN_SAMPLE_FOR_AVERAGE = 5;

export interface CategoryStat {
  category: ReportCategory;
  logged: number;
  sentToAgency: number;
  resolved: number;
  escalated: number;
  /** Median days from logging to fixed. null when fewer than MIN_SAMPLE_FOR_AVERAGE resolved. */
  medianDaysToResolve: number | null;
  /** How many resolved reports the median is based on. */
  resolvedSample: number;
}

export interface MonthStat {
  /** 'YYYY-MM' */
  month: string;
  logged: number;
  resolved: number;
  escalated: number;
}

export interface AgencyStat {
  authorityId: string;
  authorityName: string;
  /** The categories this agency is responsible for, in plain words. */
  responsibleFor: string[];
  logged: number;
  sentToAgency: number;
  resolved: number;
  escalated: number;
  /** Resolved inside the time they are supposed to take. */
  resolvedWithinTheirWindow: number;
  /** Resolved, but late. */
  resolvedLate: number;
  /** Still open and already past the time they are supposed to take. */
  openAndOverdue: number;
  medianDaysToResolve: number | null;
  resolvedSample: number;
}

/**
 * The document at `publicStats/scoreboard`. Readable by anyone — so it holds
 * counts, medians and dates only. No addresses, no names, no report ids.
 */
export interface ScoreboardStats {
  /** When these numbers were worked out. */
  generatedAt: number;
  /** How many report documents the figures were counted from. */
  sampleSize: number;
  /** Timestamp of the oldest report counted — the "since" on the page. */
  firstReportAt: number | null;
  totals: {
    logged: number;
    confirmed: number;
    sentToAgency: number;
    withReference: number;
    resolved: number;
    escalated: number;
    openNow: number;
    openAndOverdue: number;
  };
  /** Median days from logging to fixed, across every category. */
  medianDaysToResolve: number | null;
  resolvedSample: number;
  byCategory: CategoryStat[];
  /** Oldest month first, at most the last 12 months with any activity. */
  byMonth: MonthStat[];
  byAgency: AgencyStat[];
}

/** An empty-but-honest stats object, used before anything has been logged. */
export function emptyScoreboardStats(generatedAt = Date.now()): ScoreboardStats {
  return {
    generatedAt,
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
