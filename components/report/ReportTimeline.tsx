'use client';

import { useState } from 'react';
import { isRewardCategory } from '@/lib/types';
import {
  EVENT_ICON,
  EVENT_LABEL,
  type LifecycleReport,
  type ReportEvent,
} from '@/lib/types/reports';
import { getAuthorityForCategory } from '@/lib/services/municipalityService';
import { isFinished, slaWindowLabel } from '@/lib/services/slaService';

/**
 * The honest timeline.
 *
 * Every line is either a `reportEvents` document or a date computed from the
 * report itself (the day the City is supposed to be done by). Nothing is
 * invented and nothing is hidden: if a report sat untouched for forty days,
 * this shows a forty-day gap between two dates.
 */

function fmt(ms: number): string {
  return new Date(ms).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-ZA', { hour: '2-digit', minute: '2-digit' });
}

function daysBetween(a: number, b: number): number {
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

interface Row {
  key: string;
  icon: string;
  label: string;
  note: string;
  at: number;
  /** A date in the future, e.g. the deadline. */
  pending?: boolean;
  tone?: 'normal' | 'good' | 'bad';
  reference?: string;
}

export default function ReportTimeline({
  report,
  events,
  now: nowProp,
}: {
  report: LifecycleReport;
  events: ReportEvent[];
  /** Overridable so "overdue" is judged against one fixed instant in tests. */
  now?: number;
}) {
  // Read the clock once, when the component first renders, rather than on every
  // re-render — a timeline that silently changes what it says mid-session is
  // exactly the kind of thing this screen exists to avoid.
  const [mountedAt] = useState(() => Date.now());
  const now = nowProp ?? mountedAt;

  const authority = getAuthorityForCategory(report.category);
  const reward = isRewardCategory(report.category);

  const rows: Row[] = events.map((event) => ({
    key: event.id,
    icon: EVENT_ICON[event.type] ?? '•',
    label: EVENT_LABEL[event.type] ?? 'Update',
    note: event.note,
    at: event.createdAt,
    reference: event.councilReference,
    tone:
      event.type === 'resolved'
        ? 'good'
        : event.type === 'escalated' || event.type === 'chased'
          ? 'bad'
          : 'normal',
  }));

  // If the timeline is empty (a report logged before this screen existed) we
  // still show the one date we are certain of, from the report document itself.
  if (rows.length === 0) {
    rows.push({
      key: 'created',
      icon: EVENT_ICON.logged,
      label: EVENT_LABEL.logged,
      note: `Logged on ${fmt(report.createdAt)}.`,
      at: report.createdAt,
    });
  }

  // The deadline, shown in its proper place in the order of dates.
  const dueAt = report.slaDueAt;
  if (!reward && dueAt) {
    const overdue = !isFinished(report) && now > dueAt;
    rows.push({
      key: 'due',
      icon: overdue ? '⏰' : '📅',
      label: overdue
        ? `${authority.shortName} has run out of time`
        : `${authority.shortName} should be done by`,
      note: overdue
        ? `They were supposed to deal with this by ${fmt(dueAt)} — that was ${daysBetween(
            dueAt,
            now,
          )} days ago. For this kind of fault they get ${slaWindowLabel(report.category, report.severity)}.`
        : `For this kind of fault they get ${slaWindowLabel(report.category, report.severity)}, which runs out on ${fmt(dueAt)}.`,
      at: dueAt,
      pending: dueAt > now,
      tone: overdue ? 'bad' : 'normal',
    });
  }

  rows.sort((a, b) => a.at - b.at);

  const open = !isFinished(report);
  const daysOpen = daysBetween(report.createdAt, now);

  return (
    <ol className="relative space-y-0">
      {rows.map((row, index) => (
        <li key={row.key} className="relative flex gap-3 pb-5 last:pb-0">
          {/* the line */}
          {index < rows.length - 1 && (
            <span
              className="absolute left-[15px] top-8 bottom-0 w-px"
              style={{ backgroundColor: '#e5e7eb' }}
              aria-hidden
            />
          )}

          <span
            className="relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0 border"
            style={{
              backgroundColor: row.pending
                ? '#f9fafb'
                : row.tone === 'good'
                  ? '#dcfce7'
                  : row.tone === 'bad'
                    ? '#fee2e2'
                    : 'var(--primary-bg)',
              borderColor: row.pending ? '#e5e7eb' : 'transparent',
              opacity: row.pending ? 0.8 : 1,
            }}
          >
            {row.icon}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-bold text-gray-900 text-sm leading-tight">{row.label}</p>
              <p className="text-[11px] text-gray-400 flex-shrink-0">
                {row.pending ? fmt(row.at) : `${fmt(row.at)} · ${fmtTime(row.at)}`}
              </p>
            </div>
            {row.note && (
              <p className="text-xs text-gray-600 leading-relaxed mt-0.5 break-words">{row.note}</p>
            )}
            {row.reference && (
              <p className="text-xs font-mono mt-1 inline-block bg-gray-50 border border-gray-200 rounded px-1.5 py-0.5 text-gray-700">
                {row.reference}
              </p>
            )}
          </div>
        </li>
      ))}

      {/* Where it stands right now — no invented optimism. */}
      <li className="flex gap-3 pt-1">
        <span className="w-8 flex-shrink-0" aria-hidden />
        <p className="text-xs text-gray-500 leading-relaxed">
          {open
            ? `Still open, ${daysOpen} ${daysOpen === 1 ? 'day' : 'days'} after you logged it. Every step above is a real record with a real date — nothing here is an estimate.`
            : 'Closed. The dates above are the real record of what happened.'}
        </p>
      </li>
    </ol>
  );
}
