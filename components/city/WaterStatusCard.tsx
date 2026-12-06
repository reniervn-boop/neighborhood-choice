'use client';

/**
 * Water on the home screen.
 *
 * The section above it has said "Power, water and internet" since this app
 * shipped, and water was the one it could not actually answer — the only water
 * information in the app was a committee notice somebody had to type in by
 * hand. This card is the missing third.
 *
 * ── The two halves, kept visibly apart ──────────────────────────────────────
 * The big line is what neighbours are reporting right now. Underneath, when
 * there is one, is what Johannesburg Water has published. They are different
 * kinds of claim and the card never blends them: see components/city/
 * waterFormat.ts for why "no reports" is not "water on".
 *
 * Tapping goes to /city, where the full panel has the notice list and the
 * reference numbers.
 */

import Link from 'next/link';
import { useWaterStatus } from '@/lib/hooks/useCity';
import { relativeTime } from '@/components/ui';
import {
  pickWaterNotice,
  reportsHeadline,
  noticeKindLabel,
  waterToneColour,
} from './waterFormat';

export default function WaterStatusCard({ className }: { className?: string }) {
  const { reports, notices, loading, failed } = useWaterStatus();

  if (loading && !reports && !notices) {
    return (
      <div
        className={`rounded-card border border-hairline bg-surface-card p-4 ${className ?? ''}`}
      >
        <div
          className="h-4 w-40 rounded animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
      </div>
    );
  }

  const headline = reportsHeadline(failed ? null : reports);
  const notice = notices ? pickWaterNotice(notices.notices) : null;

  return (
    <Link
      href="/city"
      className={`block rounded-card border border-hairline bg-surface-card p-4 ${className ?? ''}`}
      aria-label={`Water: ${headline.text}. Open the City screen.`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className="font-bold uppercase tracking-wide"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            Water
          </p>
          <p
            className="font-extrabold leading-tight mt-0.5"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-base)' }}
          >
            {headline.text}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="flex-shrink-0 w-2.5 h-2.5 rounded-full mt-1.5"
          style={{ backgroundColor: waterToneColour(headline.tone) }}
        />
      </div>

      <p
        className="mt-1.5 leading-snug"
        style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
      >
        {headline.detail}
      </p>

      {/* The official half. Only shown when a notice names this area or the
          whole city — a bulletin we cannot read does not earn this slot. */}
      {notice && (
        <div
          className="mt-3 rounded-tile px-3 py-2.5"
          style={{ backgroundColor: 'var(--surface-subtle, rgba(0,0,0,0.04))' }}
        >
          <p
            className="font-bold uppercase"
            style={{
              color: 'var(--text-muted)',
              fontSize: '10px',
              letterSpacing: 'var(--tracking-eyebrow)',
            }}
          >
            Johannesburg Water · {noticeKindLabel(notice.kind)}
          </p>
          <p
            className="font-bold leading-snug mt-0.5 line-clamp-2"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-xs)' }}
          >
            {notice.title}
          </p>
          <p
            className="mt-0.5"
            style={{ color: 'var(--text-muted)', fontSize: '10px' }}
          >
            Published {relativeTime(notice.publishedAt)}
          </p>
        </div>
      )}
    </Link>
  );
}
