'use client';

/**
 * Power, water and fibre on the home screen, in three scannable rows.
 *
 * ── What this replaces ──────────────────────────────────────────────────────
 * Three cards that had each been designed on its own day: a black
 * load-shedding hero, a white water card with a dot, and a white internet card
 * with a four-dot rail. They used three different ways of saying the same kind
 * of thing, and the utility's name was small grey uppercase on all of them —
 * so the one job the row had, letting somebody tell at a glance which row was
 * water and which was fibre, was the thing it did worst.
 *
 * Now they are three instances of the same row the City screen uses
 * (components/city/StatusRow.tsx): colour rail, tinted icon, near-black name,
 * the status in a word, the answer in a sentence. The summaries come from the
 * same blockSummary.ts the City screen reads, so the home screen and /city can
 * never disagree about whether the water is off.
 *
 * ── Why rows and not the old hero ───────────────────────────────────────────
 * The black load-shedding card looked better in isolation and worse in a
 * stack: it made power look like the only utility that mattered and buried the
 * other two. When the power is actually off the row goes red and carries the
 * time, which is louder than the hero ever was for the case that counts.
 */

import Link from 'next/link';
import { useLoadShedding, useNetworkStatus, useWaterStatus } from '@/lib/hooks/useCity';
import {
  networkSummary,
  powerSummary,
  waterSummary,
} from '@/components/city/blockSummary';
import StatusRow, { type BlockTone } from '@/components/city/StatusRow';
import { BoltIcon, ChevronRightIcon, DropletIcon, WifiIcon } from '@/components/icons';

function Row({
  href,
  title,
  summary,
  tone,
  icon,
  footnote,
}: {
  href: string;
  title: string;
  summary: string;
  tone: BlockTone;
  icon: React.ReactNode;
  footnote?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={`${title}: ${summary}`}
      className="relative flex items-center gap-3 px-3.5 py-3 pl-5 rounded-card border border-hairline shadow-card overflow-hidden transition-transform duration-150 ease-emphasis active:scale-[0.99]"
      style={{ backgroundColor: 'var(--surface-card)' }}
    >
      <StatusRow
        title={title}
        summary={summary}
        tone={tone}
        icon={icon}
        footnote={footnote}
        trailing={
          <span aria-hidden="true" className="flex-shrink-0" style={{ color: 'var(--text-muted)' }}>
            <ChevronRightIcon className="w-5 h-5" />
          </span>
        }
      />
    </Link>
  );
}

export default function UtilityStatusList({ className }: { className?: string }) {
  const loadShedding = useLoadShedding();
  const network = useNetworkStatus();
  const water = useWaterStatus();

  const power = powerSummary(
    loadShedding.view,
    loadShedding.loading,
    loadShedding.failed,
  );
  const fibre = networkSummary(network.view, network.loading, network.failed);
  const wet = waterSummary(
    water.reports,
    water.notices,
    water.loading,
    water.failed,
  );

  return (
    <div className={`space-y-2.5 ${className ?? ''}`}>
      <Row
        href="/city"
        title="Power"
        icon={<BoltIcon className="w-5 h-5" />}
        {...power}
        footnote={
          // The one thing the row cannot say in its summary and a resident
          // always wants: which block these times belong to.
          loadShedding.view?.scheduleName ?? undefined
        }
      />
      <Row href="/city" title="Water" icon={<DropletIcon className="w-5 h-5" />} {...wet} />
      <Row href="/network" title="Fibre" icon={<WifiIcon className="w-5 h-5" />} {...fibre} />
    </div>
  );
}
