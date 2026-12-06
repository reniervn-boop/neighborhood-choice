'use client';

import Link from 'next/link';
import type { AGMWindow } from '@/lib/types';
import { Chip, timeUntil } from '@/components/ui';
import { BallotIcon, ChevronRightIcon } from '@/components/icons';

interface Props {
  agm: AGMWindow | null;
  /** Clock reading from useHomeFeed — never read the clock during render. */
  now: number;
}

/**
 * "Voting closes Friday."
 *
 * A deadline is the one piece of content that genuinely cannot wait, and the
 * app buried it behind a tile labelled "AGM / Voting — Governance". This shows
 * only while a window is actually open, and it counts down to the real closing
 * timestamp rather than describing a status.
 */
export default function AgmCard({ agm, now }: Props) {
  if (!agm) return null;

  const open =
    agm.status === 'voting_open' && now < agm.votingCloseAt
      ? {
          word: 'Voting is open',
          detail: `Closes ${timeUntil(agm.votingCloseAt, now)}`,
          href: '/agm/vote',
          cta: 'Cast your vote',
        }
      : agm.status === 'nominations_open' && now < agm.nominationsCloseAt
        ? {
            word: 'Nominations are open',
            detail: `Close ${timeUntil(agm.nominationsCloseAt, now)}`,
            href: '/agm/nominate',
            cta: 'Put someone forward',
          }
        : null;

  if (!open) return null;

  return (
    <Link
      href={open.href}
      className="flex items-center gap-3 rounded-card bg-surface-brand border border-white/10 px-4 py-3.5 shadow-brand transition-transform duration-150 ease-emphasis active:scale-[0.99]"
    >
      <div className="w-11 h-11 rounded-tile bg-white/10 flex items-center justify-center flex-shrink-0 text-white">
        <BallotIcon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-bold text-white truncate">{open.word}</p>
          <Chip tone="on-brand">{agm.title}</Chip>
        </div>
        <p className="text-2xs text-on-brand-muted mt-0.5">
          {open.detail} · {open.cta}
        </p>
      </div>
      <ChevronRightIcon className="w-4 h-4 flex-shrink-0 text-white/40" />
    </Link>
  );
}
