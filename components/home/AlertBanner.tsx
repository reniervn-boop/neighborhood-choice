'use client';

import Link from 'next/link';
import type { LocalAlert } from '@/lib/types';
import { relativeTime } from '@/components/ui';
import { AlertTriangleIcon, ChevronRightIcon, InfoIcon } from '@/components/icons';

interface Props {
  alerts: LocalAlert[];
  /** Clock reading from useHomeFeed — never read the clock during render. */
  now: number;
}

const SEVERITY = {
  critical: {
    wrap: 'bg-critical-bg border-critical-line',
    text: 'text-critical',
    Icon: AlertTriangleIcon,
    word: 'Urgent',
  },
  warning: {
    wrap: 'bg-warn-bg border-warn-line',
    text: 'text-warn',
    Icon: AlertTriangleIcon,
    word: 'Take note',
  },
  info: {
    wrap: 'bg-info-bg border-info-line',
    text: 'text-info',
    Icon: InfoIcon,
    word: 'Notice',
  },
} as const;

/**
 * An active security or safety alert.
 *
 * The old version was a ticker that rotated every five seconds, so an alert a
 * resident was halfway through reading slid away — and because the ticker was a
 * single truncated line, a long alert could never be read at all. This shows
 * the most serious alert in full, says when it went up, and counts the rest.
 */
export default function AlertBanner({ alerts, now }: Props) {
  if (alerts.length === 0) return null;

  const rank = { critical: 0, warning: 1, info: 2 } as const;
  const sorted = [...alerts].sort(
    (a, b) => rank[a.severity] - rank[b.severity] || b.createdAt - a.createdAt,
  );
  const top = sorted[0];
  const others = sorted.length - 1;
  const s = SEVERITY[top.severity];

  return (
    <Link
      href="/noticeboard"
      aria-label={`${s.word}: ${top.message}`}
      className={`block rounded-card border px-4 py-3 ${s.wrap} transition-transform duration-150 ease-emphasis active:scale-[0.99]`}
    >
      <div className="flex items-start gap-2.5">
        <s.Icon className={`w-5 h-5 flex-shrink-0 mt-0.5 ${s.text}`} strokeWidth={2} />
        <div className="flex-1 min-w-0">
          <p className={`text-2xs font-bold uppercase tracking-widest ${s.text}`}>
            {s.word} · {top.category}
          </p>
          <p className="text-sm font-semibold text-strong leading-snug mt-0.5">{top.message}</p>
          <p className="text-2xs text-muted mt-1">
            {relativeTime(top.createdAt, now)}
            {others > 0
              ? ` · ${others} more ${others === 1 ? 'alert' : 'alerts'} on the noticeboard`
              : ''}
          </p>
        </div>
        <ChevronRightIcon className="w-4 h-4 flex-shrink-0 mt-0.5 text-muted" />
      </div>
    </Link>
  );
}
