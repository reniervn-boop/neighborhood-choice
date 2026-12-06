'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronRightIcon } from '@/components/icons';

interface Props {
  title: string;
  /** The "why this is different from yesterday" line: "3 new since Tuesday". */
  note?: string;
  /** A count badge. Pass 0 and nothing renders — never show a zero badge. */
  count?: number;
  /** "See all" style link. */
  href?: string;
  linkLabel?: string;
  /** A small icon before the title, 18px. */
  icon?: ReactNode;
  className?: string;
}

/**
 * One section heading, everywhere.
 *
 * The old home screen used `text-xs font-bold text-gray-400 uppercase
 * tracking-widest` as a section heading and nothing else — no counts, no
 * "what's new", no way through to the full list. The note and count props are
 * the whole point: they are where the screen gets an opinion.
 */
export default function SectionHeader({
  title,
  note,
  count,
  href,
  linkLabel = 'See all',
  icon,
  className = '',
}: Props) {
  return (
    <div className={`flex items-end justify-between gap-3 mb-2.5 ${className}`}>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          {icon ? <span className="text-muted flex-shrink-0">{icon}</span> : null}
          <h2 className="text-2xs font-bold uppercase tracking-widest text-muted">{title}</h2>
          {count && count > 0 ? (
            <span className="text-2xs font-bold text-primary tabular-nums">{count}</span>
          ) : null}
        </div>
        {note ? (
          <p className="text-sm font-semibold text-strong leading-snug mt-0.5 truncate">{note}</p>
        ) : null}
      </div>

      {href ? (
        <Link
          href={href}
          className="flex-shrink-0 inline-flex items-center gap-0.5 text-xs font-bold text-primary min-h-tap -my-2 px-1"
        >
          {linkLabel}
          <ChevronRightIcon className="w-3.5 h-3.5" strokeWidth={2.25} />
        </Link>
      ) : null}
    </div>
  );
}
