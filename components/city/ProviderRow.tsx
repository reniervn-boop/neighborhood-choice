'use client';

/**
 * A provider in one line: name, what it covers, status, and anything open.
 *
 * Used for every provider that is not this suburb's own ISP — the national
 * backbone, and the hosting that apps sit on. They matter, but none of them
 * gets a hero card, because only one provider answers "is the line to my
 * house down" and giving the others equal weight would blur that.
 */

import { useState } from 'react';
import { healthColour, healthLabel } from './NetworkChain';
import type { NetworkProviderView } from '@/lib/types/city';

/** "87 days ago", "in 2 days", "4 hours ago" — handles scheduled work too. */
export function whenWords(deltaMs: number): string {
  const future = deltaMs < 0;
  const abs = Math.abs(deltaMs);
  const hours = Math.floor(abs / 3_600_000);
  if (hours < 1) return future ? 'shortly' : 'just now';
  if (hours < 48) {
    const h = `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    return future ? `in ${h}` : `${h} ago`;
  }
  const days = Math.floor(hours / 24);
  return future ? `in ${days} days` : `${days} days ago`;
}

export default function ProviderRow({
  provider,
  now,
}: {
  provider: NetworkProviderView;
  now: number;
}) {
  const [open, setOpen] = useState(false);
  const health = provider.failed ? 'unknown' : provider.connectivity;
  const hasDetail = provider.incidents.length > 0 || provider.connectivityComponents.length > 0;

  return (
    <div
      className="rounded-xl"
      style={{
        border: '1px solid var(--border-hairline)',
        backgroundColor: 'var(--surface-page)',
      }}
    >
      <button
        type="button"
        onClick={() => hasDetail && setOpen((v) => !v)}
        aria-expanded={hasDetail ? open : undefined}
        className="w-full flex items-start gap-2.5 text-left p-3"
        style={{ cursor: hasDetail ? 'pointer' : 'default' }}
      >
        <span
          aria-hidden="true"
          className="w-2.5 h-2.5 rounded-full flex-shrink-0 mt-1"
          style={{ backgroundColor: healthColour(health) }}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span
              className="font-bold truncate"
              style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
            >
              {provider.name}
            </span>
            <span
              className="font-bold flex-shrink-0"
              style={{ color: healthColour(health), fontSize: 'var(--text-2xs)' }}
            >
              {/* "Unreadable" described our side of the problem and left a
                  resident to guess whether the network was down. */}
              {provider.failed ? 'Can’t check' : healthLabel(health)}
            </span>
          </span>
          <span
            className="block mt-0.5 leading-snug"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            {/* On a failure the line used to carry `covers` — a description of
                what this provider looks after — directly under a grey dot,
                which reads as "this is the thing that is broken". Say what
                actually happened, and say what it does not mean. */}
            {provider.failed
              ? 'Their status page is not answering us — that does not mean anything is down.'
              : (provider.summaryText ?? provider.covers)}
          </span>
          {provider.incidents.length > 0 && (
            <span
              className="block mt-1 font-bold"
              style={{ color: 'var(--primary)', fontSize: 'var(--text-2xs)' }}
            >
              {provider.incidents.length}{' '}
              {provider.incidents.length === 1 ? 'item' : 'items'} open —{' '}
              {open ? 'hide' : 'show'}
            </span>
          )}
        </span>
      </button>

      {open && hasDetail && (
        <div className="px-3 pb-3 -mt-1 space-y-2">
          {provider.incidents.map((incident) => (
            <div
              key={incident.id}
              className="rounded-lg p-2.5"
              style={{ backgroundColor: 'var(--surface-card)' }}
            >
              <p
                className="font-bold leading-snug"
                style={{ color: 'var(--text-strong)', fontSize: 'var(--text-2xs)' }}
              >
                {incident.name}
              </p>
              <p
                className="mt-0.5"
                style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
              >
                {incident.kind === 'maintenance' ? 'Planned work' : 'Incident'} ·{' '}
                {whenWords(now - incident.startedAt)}
                {incident.stage ? ` · ${incident.stage.toLowerCase()}` : ''}
              </p>
            </div>
          ))}

          {provider.connectivityComponents.length > 0 && (
            <ul className="space-y-1 pt-1">
              {provider.connectivityComponents.map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    style={{ backgroundColor: healthColour(c.status) }}
                  />
                  <span
                    className="flex-1 min-w-0 truncate"
                    style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
                  >
                    {c.name}
                  </span>
                  <span
                    className="flex-shrink-0"
                    style={{ color: healthColour(c.status), fontSize: 'var(--text-2xs)' }}
                  >
                    {healthLabel(c.status)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <a
            href={provider.statusPageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block font-bold"
            style={{ color: 'var(--primary)', fontSize: 'var(--text-2xs)' }}
          >
            Their status page ↗
          </a>
        </div>
      )}
    </div>
  );
}
