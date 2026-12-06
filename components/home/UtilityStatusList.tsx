'use client';

/**
 * The City's live status on the home screen, in scannable rows.
 *
 * ── What this replaces ──────────────────────────────────────────────────────
 * Three cards that had each been designed on its own day: a black
 * load-shedding hero, a white water card with a dot, and a white internet card
 * with a four-dot rail. They used three different ways of saying the same kind
 * of thing, and the utility's name was small grey uppercase on all of them —
 * so the one job the row had, letting somebody tell at a glance which row was
 * water and which was fibre, was the thing it did worst.
 *
 * Now they are instances of the same row the City screen uses
 * (components/city/StatusRow.tsx): colour rail, tinted icon, near-black name,
 * the status in a word, the answer in a sentence. The summaries come from the
 * same blockSummary.ts the City screen reads, so the home screen and /city can
 * never disagree about whether the water is off.
 *
 * ── Why all five, and in this order ─────────────────────────────────────────
 * It began as power, water and fibre. That hid the two rows that carry the
 * worst news: `Reported`, which is what the committee has actually posted, and
 * `Roads`, which goes red for a closure within 3 km. A resident could open the
 * home screen to three calm green rows while three roads around them were
 * shut, and never learn it unless they thought to tap through to /city.
 *
 * The order matches /city exactly — power, reported, water, fibre, roads — so
 * the two screens cannot teach different habits about where to look. Both read
 * the same blockSummary.ts, so they can never disagree about whether the water
 * is off; the ordering is the other half of that promise.
 *
 * ── Why rows and not the old hero ───────────────────────────────────────────
 * The black load-shedding card looked better in isolation and worse in a
 * stack: it made power look like the only utility that mattered and buried the
 * other two. When the power is actually off the row goes red and carries the
 * time, which is louder than the hero ever was for the case that counts.
 */

import Link from 'next/link';
import {
  useCityNotices,
  useLoadShedding,
  useNetworkStatus,
  useRoadClosures,
  useWaterStatus,
} from '@/lib/hooks/useCity';
import {
  networkSummary,
  noticesSummary,
  powerSummary,
  roadsSummary,
  waterSummary,
} from '@/components/city/blockSummary';
import StatusRow, { type BlockTone } from '@/components/city/StatusRow';
import {
  BoltIcon,
  ChevronRightIcon,
  ConeIcon,
  DropletIcon,
  MegaphoneIcon,
  WifiIcon,
} from '@/components/icons';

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
  const roads = useRoadClosures();
  const { notices, loading: noticesLoading, error: noticesError } = useCityNotices({
    limitCount: 20,
  });

  const power = powerSummary(
    loadShedding.view,
    loadShedding.loading,
    loadShedding.failed,
  );
  const fibre = networkSummary(network.view, network.loading, network.failed);
  const reported = noticesSummary(notices, noticesLoading, noticesError);
  const road = roadsSummary(roads.view, roads.loading, roads.failed);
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
      <Row
        href="/city"
        title="Reported"
        icon={<MegaphoneIcon className="w-5 h-5" />}
        {...reported}
      />
      <Row href="/city" title="Water" icon={<DropletIcon className="w-5 h-5" />} {...wet} />
      <Row href="/network" title="Fibre" icon={<WifiIcon className="w-5 h-5" />} {...fibre} />
      <Row href="/city" title="Roads" icon={<ConeIcon className="w-5 h-5" />} {...road} />
    </div>
  );
}
