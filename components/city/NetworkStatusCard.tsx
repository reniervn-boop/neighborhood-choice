'use client';

/**
 * Internet status on the home screen, in one glance.
 *
 * Sits under "Power and water", because in Johannesburg those three — power,
 * water, internet — are the same daily question asked three ways, and a
 * resident should not have to open a second screen to find out which of them
 * is the reason nothing is working this morning.
 *
 * ── Why it is a strip, not the City screen's chain ──────────────────────────
 * The full chain on `/city` has room to explain. This has one line of a busy
 * home feed, so it keeps only the part that survives being glanced at: four
 * dots, in order, house first. Green all the way across is itself the answer —
 * and when it is, the house dot is the one highlighted, because that is where
 * the fault has to be.
 *
 * Tapping it goes to `/city`, where the same chain is drawn with its labels
 * and the troubleshooting steps underneath.
 */

import Link from 'next/link';
import { useNetworkStatus } from '@/lib/hooks/useCity';
import { healthColour } from './NetworkChain';
import type { NetworkHealth, NetworkProviderView } from '@/lib/types/city';

/** Short enough to sit under a dot on a 375px screen. */
const RAIL: { key: string; label: string }[] = [
  { key: 'house', label: 'House' },
  { key: 'fibre', label: 'Fibre' },
  { key: 'core', label: 'Provider' },
  { key: 'upstream', label: 'Internet' },
];

function headline(provider: NetworkProviderView | null): {
  text: string;
  tone: NetworkHealth;
} {
  if (!provider || provider.failed) {
    return { text: 'Status not available', tone: 'unknown' };
  }
  switch (provider.connectivity) {
    case 'operational':
      return { text: 'No reported outage', tone: 'operational' };
    case 'degraded':
      return { text: 'Reported slow', tone: 'degraded' };
    case 'partial-outage':
      return { text: 'Partial outage reported', tone: 'partial-outage' };
    case 'major-outage':
      return { text: 'Outage reported', tone: 'major-outage' };
    case 'maintenance':
      return { text: 'Planned maintenance', tone: 'maintenance' };
    default:
      return { text: 'Status not available', tone: 'unknown' };
  }
}

export default function NetworkStatusCard({ className }: { className?: string }) {
  const { view, loading, failed } = useNetworkStatus();
  // The first `line` provider is this suburb's ISP. Explicitly filtered rather
  // than taking providers[0], so adding a wider-internet provider to the top of
  // the registry can never silently change what the home screen reports.
  const provider = view?.providers.find((p) => p.audience === 'line') ?? null;

  if (loading && !view) {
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

  const { text, tone } = headline(failed ? null : provider);
  const allClear = !failed && provider?.connectivity === 'operational';

  // Map each rail position to a status. The house is never reported on by a
  // provider, so it is 'unknown' — and highlighted when nothing else is wrong.
  const statusFor = (key: string): NetworkHealth => {
    if (key === 'house') return 'unknown';
    if (!provider || provider.failed) return 'unknown';
    return provider.chain.find((c) => c.segment === key)?.status ?? 'unknown';
  };

  return (
    <Link
      href="/network"
      className={`block rounded-card border border-hairline bg-surface-card p-4 ${className ?? ''}`}
      aria-label={`Internet: ${text}. Open the outages screen.`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p
            className="font-bold uppercase tracking-wide"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            Internet
          </p>
          <p
            className="font-extrabold leading-tight mt-0.5"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-base)' }}
          >
            {text}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="flex-shrink-0 w-2.5 h-2.5 rounded-full mt-1.5"
          style={{ backgroundColor: healthColour(tone) }}
        />
      </div>

      {/* The rail. Four dots joined by segments, house first. */}
      <div className="mt-3 flex items-center" aria-hidden="true">
        {RAIL.map((node, index) => {
          const status = statusFor(node.key);
          const spotlight = node.key === 'house' && allClear;
          const colour = spotlight ? 'var(--primary)' : healthColour(status);
          return (
            <div key={node.key} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1">
                <span
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{
                    backgroundColor: spotlight ? 'var(--primary)' : colour,
                    boxShadow: spotlight ? '0 0 0 3px var(--primary-bg)' : 'none',
                  }}
                />
                <span
                  className="font-semibold whitespace-nowrap"
                  style={{
                    color: spotlight ? 'var(--primary)' : 'var(--text-muted)',
                    fontSize: '10px',
                  }}
                >
                  {node.label}
                </span>
              </div>
              {index < RAIL.length - 1 && (
                <span
                  className="h-0.5 flex-1 mx-1 rounded-full -mt-4"
                  style={{
                    backgroundColor: healthColour(statusFor(RAIL[index + 1].key)),
                    opacity: 0.3,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      <p
        className="mt-2.5 leading-snug"
        style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
      >
        {allClear
          ? 'Everything your provider can see is working — if you are offline, start at the house.'
          : failed || !provider
            ? 'Could not read the provider’s status page. Tap for the troubleshooting steps.'
            : 'Tap for what is affected and what to check.'}
      </p>
    </Link>
  );
}
