'use client';

/**
 * Road closures near the suburb, on the City screen.
 *
 * The question it answers is "can I get out of here", which in Johannesburg is
 * asked about a flooded low-water crossing as often as about a barricade — so
 * flooding is carried alongside closures rather than filed under weather.
 *
 * Planned closures are kept in their own list below the live ones. A closure
 * starting on Thursday and a closure happening now are not the same news, and
 * the one thing this panel must never do is make a resident turn around for a
 * road that is open.
 */

import { Card, Chip, relativeTime } from '@/components/ui';
import { RefreshIcon } from '@/components/icons';
import type { ChipTone } from '@/components/ui';
import type { RoadClosuresView, RoadImpact, RoadIncident } from '@/lib/types/city';

interface Props {
  view: RoadClosuresView | null;
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
  now: number;
}

const IMPACT_LABELS: Record<RoadImpact, string> = {
  closed: 'Road closed',
  flooding: 'Flooding',
  'lane-closed': 'Lane closed',
  works: 'Roadworks',
  other: 'Incident',
};

const IMPACT_TONES: Record<RoadImpact, ChipTone> = {
  closed: 'critical',
  flooding: 'critical',
  'lane-closed': 'warn',
  works: 'warn',
  other: 'neutral',
};

/** "1.2 km of road" / "400 m of road". */
function lengthWords(metres: number | null): string | null {
  if (metres === null || metres < 50) return null;
  return metres >= 1000
    ? `${(metres / 1000).toFixed(1)} km affected`
    : `${Math.round(metres / 50) * 50} m affected`;
}

function IncidentRow({ incident, now }: { incident: RoadIncident; now: number }) {
  const where = [incident.road, incident.from && incident.to ? `${incident.from} → ${incident.to}` : null]
    .filter(Boolean)
    .join(' · ');

  const when = incident.planned
    ? incident.startsAt
      ? `Starts ${relativeTime(incident.startsAt, now)}`
      : 'Planned'
    : incident.endsAt
      ? `Expected clear ${relativeTime(incident.endsAt, now)}`
      : 'No end time given';

  return (
    <div
      className="rounded-tile border border-hairline px-3 py-2.5"
      style={{ backgroundColor: 'var(--surface-card)' }}
    >
      <div className="flex items-center gap-1.5 flex-wrap mb-1">
        <Chip tone={IMPACT_TONES[incident.impact]}>
          {IMPACT_LABELS[incident.impact]}
        </Chip>
        {lengthWords(incident.lengthM) && (
          <Chip tone="neutral">{lengthWords(incident.lengthM)}</Chip>
        )}
      </div>
      <p
        className="font-bold leading-snug"
        style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
      >
        {incident.description}
      </p>
      {where && (
        <p
          className="mt-0.5 leading-snug"
          style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
        >
          {where}
        </p>
      )}
      <p className="mt-1" style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
        {when}
      </p>
    </div>
  );
}

export default function RoadClosurePanel({
  view,
  loading,
  failed,
  onRefresh,
  now,
}: Props) {
  if (loading && !view) {
    return (
      <Card>
        <div
          className="h-5 w-44 rounded animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
      </Card>
    );
  }

  // Not connected yet is its own answer, and deliberately not dressed up as
  // "no closures" — a resident must never read a missing key as a clear road.
  if (view?.problem === 'no-api-key') {
    return (
      <Card tone="quiet">
        <p
          className="font-bold"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
        >
          Road closures are not connected yet
        </p>
        <p
          className="mt-1 leading-snug"
          style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
        >
          There is no City of Johannesburg closure feed, so this uses TomTom&rsquo;s
          traffic data and needs a key before it can show anything. Until then
          the committee&rsquo;s own notices are the place closures are posted.
        </p>
      </Card>
    );
  }

  if (!view || failed || view.status === 'problem') {
    return (
      <Card tone="quiet">
        <div className="flex items-start justify-between gap-3">
          <p
            className="leading-snug"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
          >
            Could not reach the road data just now. This is not the same as
            &ldquo;no closures&rdquo; — check again, or look at the committee&rsquo;s notices.
          </p>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Check again"
            className="p-1.5 rounded-full flex-shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <RefreshIcon className="w-4 h-4" />
          </button>
        </div>
      </Card>
    );
  }

  const nothing = view.current.length === 0 && view.planned.length === 0;

  return (
    <Card>
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="min-w-0">
          <p
            className="font-bold uppercase"
            style={{
              color: 'var(--text-muted)',
              fontSize: 'var(--text-2xs)',
              letterSpacing: 'var(--tracking-eyebrow)',
            }}
          >
            Within {view.radiusKm} km
          </p>
          <p
            className="font-extrabold leading-tight mt-0.5"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-lg)' }}
          >
            {nothing
              ? 'No closures reported'
              : view.current.length > 0
                ? `${view.current.length} ${view.current.length === 1 ? 'closure' : 'closures'} now`
                : `${view.planned.length} planned`}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Check again"
          className="p-1.5 rounded-full flex-shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          <RefreshIcon className="w-4 h-4" />
        </button>
      </div>

      {view.current.length > 0 && (
        <div className="space-y-2">
          {view.current.map((incident) => (
            <IncidentRow key={incident.id} incident={incident} now={now} />
          ))}
        </div>
      )}

      {view.planned.length > 0 && (
        <>
          <p
            className="font-bold uppercase mt-3 mb-1.5"
            style={{
              color: 'var(--text-muted)',
              fontSize: '10px',
              letterSpacing: 'var(--tracking-eyebrow)',
            }}
          >
            Planned
          </p>
          <div className="space-y-2">
            {view.planned.map((incident) => (
              <IncidentRow key={incident.id} incident={incident} now={now} />
            ))}
          </div>
        </>
      )}

      <p
        className="mt-3 pt-2.5 border-t border-hairline leading-snug"
        style={{ color: 'var(--text-muted)', fontSize: '10px' }}
      >
        Closures, roadworks and flooding from TomTom&rsquo;s traffic data. It sees
        main routes well and small residential streets less well, so a quiet
        road closed by a burst pipe may only appear in the committee&rsquo;s notices.
      </p>
    </Card>
  );
}
