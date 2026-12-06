'use client';

/**
 * Committee-posted outage notices, as a resident sees them.
 *
 * These are the only outage source the app has, and that is deliberate: there
 * is no reliable public feed for City Power or Joburg Water outages, and a
 * scraped one would start lying quietly. A committee member with the Joburg
 * Water reference number is slower and right. See lib/services/cityService.ts.
 *
 * Every notice shows where it came from and when it is expected back, because
 * those two facts are what a resident actually needs — "is somebody on it, and
 * can I plan around it".
 */

import { useNow } from '@/lib/hooks/useCity';
import type { CityNotice } from '@/lib/types/city';
import { NOTICE_KIND_ICONS, NOTICE_KIND_LABELS } from '@/lib/data/cityConfig';
import {
  agoText,
  dayTimeOf,
  severityColours,
  severityWord,
  timeOf,
} from './cityFormat';

interface Props {
  notices: CityNotice[];
  loading: boolean;
  error: string | null;
  /** Rendered under the empty state, e.g. a link to report a fault. */
  emptyAction?: React.ReactNode;
}

function NoticeCard({ notice }: { notice: CityNotice }) {
  const { fg, bg } = severityColours(notice.severity);
  const icon = NOTICE_KIND_ICONS[notice.kind] ?? '⚠️';
  const label = NOTICE_KIND_LABELS[notice.kind] ?? 'Notice';
  const now = useNow(60_000);
  const started = notice.startsAt <= now;

  return (
    <article
      className="rounded-2xl overflow-hidden"
      style={{
        backgroundColor: 'var(--surface-card)',
        boxShadow: 'var(--shadow-sm)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <div
        className="flex items-center gap-2 px-4 py-2"
        style={{ backgroundColor: bg }}
      >
        <span className="text-base leading-none" aria-hidden>
          {icon}
        </span>
        <span
          className="text-[0.6875rem] font-extrabold uppercase"
          style={{ color: fg, letterSpacing: 'var(--tracking-eyebrow)' }}
        >
          {label}
        </span>
        <span
          className="ml-auto text-[0.6875rem] font-bold"
          style={{ color: fg }}
        >
          {severityWord(notice.severity)}
        </span>
      </div>

      <div className="px-4 py-3">
        <h3
          className="font-extrabold leading-snug"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-base)' }}
        >
          {notice.title}
        </h3>

        <p
          className="mt-1.5 leading-relaxed whitespace-pre-line"
          style={{ color: 'var(--text-body)', fontSize: 'var(--text-sm)' }}
        >
          {notice.body}
        </p>

        <div
          className="mt-3 flex flex-wrap gap-x-4 gap-y-1"
          style={{ fontSize: 'var(--text-xs)' }}
        >
          <span style={{ color: 'var(--text-muted)' }}>
            {started ? 'Started' : 'Starts'}{' '}
            <span className="font-bold" style={{ color: 'var(--text-body)' }}>
              {dayTimeOf(notice.startsAt)}
            </span>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Expected back{' '}
            <span className="font-bold" style={{ color: 'var(--text-body)' }}>
              {notice.endsAt ? timeOf(notice.endsAt) : 'not said'}
            </span>
          </span>
        </div>

        {notice.source && (
          <p
            className="mt-2 pt-2"
            style={{
              borderTop: '1px solid var(--border-hairline)',
              color: 'var(--text-muted)',
              fontSize: 'var(--text-xs)',
            }}
          >
            Reference: <span className="font-semibold">{notice.source}</span>
          </p>
        )}

        <p
          className="mt-1"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
        >
          Posted by the committee {agoText(notice.createdAt, now)}
        </p>
      </div>
    </article>
  );
}

export default function CityNoticeList({
  notices,
  loading,
  error,
  emptyAction,
}: Props) {
  if (loading && notices.length === 0) {
    return (
      <div
        className="rounded-2xl p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <div
          className="h-4 w-40 rounded animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
        <div
          className="h-3 w-56 rounded mt-2 animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
      </div>
    );
  }

  if (error && notices.length === 0) {
    return (
      <div
        className="rounded-2xl p-4"
        style={{
          backgroundColor: 'var(--surface-card)',
          border: '1px solid var(--border-hairline)',
        }}
      >
        <p
          className="font-bold"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
        >
          Could not load notices
        </p>
        <p
          className="mt-1"
          style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
        >
          Check your connection and pull down to try again.
        </p>
      </div>
    );
  }

  if (notices.length === 0) {
    return (
      <div
        className="rounded-2xl p-5 text-center"
        style={{
          backgroundColor: 'var(--surface-card)',
          border: '1px dashed var(--sx-gray-300)',
        }}
      >
        <p className="text-2xl" aria-hidden>
          ✅
        </p>
        <p
          className="font-extrabold mt-1"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
        >
          Nothing reported off right now
        </p>
        <p
          className="mt-1 leading-relaxed"
          style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
        >
          When the committee hears about water or power going off, it appears
          here straight away — with the City&apos;s reference number.
        </p>
        {emptyAction && <div className="mt-3">{emptyAction}</div>}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {notices.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} />
      ))}
    </div>
  );
}
