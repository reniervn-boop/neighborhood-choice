'use client';

/**
 * The path from the house to the internet, drawn as a chain.
 *
 * ── Why this replaced a list ────────────────────────────────────────────────
 * The component list was eighteen rows, seventeen of which said "Working".
 * That is a lot of screen for almost no information, and it answered a
 * question nobody asked — an inventory — rather than the one they did: where
 * in the path is it broken?
 *
 * Drawn as a chain it answers that at a glance, and it does something a list
 * never could. When every published link is green, the diagram's first node —
 * the house, the one link the provider cannot see — is the only candidate
 * left. So the card stops saying "everything is fine" at somebody whose
 * internet is plainly not fine, and instead points at where the fault must be.
 *
 * Vertical on purpose. Four nodes across a 375px phone leaves ~85px a column,
 * which is not enough for a readable label, and this screen is read on a
 * phone far more often than on a desktop.
 */

import type { NetworkHealth, NetworkSegmentSummary } from '@/lib/types/city';

export function healthColour(health: NetworkHealth): string {
  switch (health) {
    case 'operational':
      return 'var(--sx-green, #1A7F37)';
    case 'degraded':
    case 'maintenance':
      return 'var(--sx-amber, #B45309)';
    case 'partial-outage':
    case 'major-outage':
      return 'var(--primary)';
    default:
      return 'var(--text-muted)';
  }
}

export function healthLabel(health: NetworkHealth): string {
  switch (health) {
    case 'operational':
      return 'Working';
    case 'degraded':
      return 'Slow';
    case 'partial-outage':
      return 'Partly down';
    case 'major-outage':
      return 'Down';
    case 'maintenance':
      return 'Maintenance';
    default:
      return 'Unknown';
  }
}

const SEGMENT_WORDS: Record<
  NetworkSegmentSummary['segment'],
  { title: string; hint: string }
> = {
  fibre: {
    title: 'The fibre line to your street',
    hint: 'Octotel, Frogfoot, Vumatel or Openserve — whoever owns the cable',
  },
  core: { title: 'Your provider’s network', hint: 'Their own equipment' },
  upstream: {
    title: 'Out to the rest of the internet',
    hint: 'Exchanges and transit links',
  },
  support: { title: 'Their help desk', hint: '' },
};

// ─── Node glyphs ─────────────────────────────────────────────────────────────
// Deliberately plain line drawings. They carry no status — colour does that —
// so they stay legible for anybody who cannot tell the green from the red.

function HouseGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2.5 7 8 2.5 13.5 7v6a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1V7Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M6.5 14V9.5h3V14" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

function CableGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M2 11.5c2.5 0 3-7 6-7s3.5 7 6 7"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="2" cy="11.5" r="1.3" fill="currentColor" />
      <circle cx="14" cy="11.5" r="1.3" fill="currentColor" />
    </svg>
  );
}

function RackGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2.5" y="2.5" width="11" height="4" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <rect x="2.5" y="9.5" width="11" height="4" rx="1" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5 4.5h.01M5 11.5h.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function GlobeGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="5.6" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2.4 8h11.2" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M8 2.4c1.6 1.7 2.4 3.6 2.4 5.6S9.6 11.9 8 13.6C6.4 11.9 5.6 10 5.6 8s.8-3.9 2.4-5.6Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function glyphFor(segment: NetworkSegmentSummary['segment']) {
  if (segment === 'fibre') return <CableGlyph />;
  if (segment === 'core') return <RackGlyph />;
  return <GlobeGlyph />;
}

// ─── One row of the chain ────────────────────────────────────────────────────

interface NodeProps {
  glyph: React.ReactNode;
  title: string;
  hint: string;
  status: NetworkHealth;
  statusText: string;
  /** Draw the connector running down from this node to the next. */
  connector: boolean;
  /** Connector colour follows the worse of the two ends. */
  connectorHealth: NetworkHealth;
  /** The "it is probably here" treatment, used for the house. */
  spotlight?: boolean;
}

function ChainNode({
  glyph,
  title,
  hint,
  status,
  statusText,
  connector,
  connectorHealth,
  spotlight = false,
}: NodeProps) {
  const colour = spotlight ? 'var(--primary)' : healthColour(status);
  return (
    <li className="flex gap-3">
      {/* Rail: the dot and the line down to the next node */}
      <div className="flex flex-col items-center flex-shrink-0" aria-hidden="true">
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center"
          style={{
            color: colour,
            backgroundColor: spotlight ? 'var(--primary-bg)' : 'var(--surface-page)',
            border: `1.5px solid ${colour}`,
          }}
        >
          {glyph}
        </span>
        {connector && (
          <span
            className="w-0.5 flex-1 min-h-5 my-1 rounded-full"
            style={{ backgroundColor: healthColour(connectorHealth), opacity: 0.35 }}
          />
        )}
      </div>

      {/* Label */}
      <div className={`min-w-0 flex-1 ${connector ? 'pb-3' : ''}`}>
        <div className="flex items-start justify-between gap-2">
          <p
            className="font-bold leading-tight"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
          >
            {title}
          </p>
          <p
            className="font-bold flex-shrink-0 leading-tight"
            style={{ color: colour, fontSize: 'var(--text-2xs)' }}
          >
            {statusText}
          </p>
        </div>
        {hint && (
          <p
            className="mt-0.5 leading-snug"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            {hint}
          </p>
        )}
      </div>
    </li>
  );
}

// ─── The chain ───────────────────────────────────────────────────────────────

export default function NetworkChain({
  chain,
  /** True when every published link is healthy, which indicts the house. */
  allClear,
}: {
  chain: NetworkSegmentSummary[];
  allClear: boolean;
}) {
  if (chain.length === 0) return null;

  return (
    <ol className="mt-1">
      <ChainNode
        glyph={<HouseGlyph />}
        title="Your house"
        hint={
          allClear
            ? 'Everything they can see is working — so if you are offline, it is most likely here'
            : 'Your router and fibre box. Your provider cannot see these.'
        }
        status="unknown"
        statusText={allClear ? 'Check here' : 'Not visible'}
        connector
        connectorHealth={chain[0]?.status ?? 'unknown'}
        spotlight={allClear}
      />

      {chain.map((segment, index) => {
        const words = SEGMENT_WORDS[segment.segment];
        const isLast = index === chain.length - 1;
        const troubled = segment.troubled.length > 0;
        return (
          <ChainNode
            key={segment.segment}
            glyph={glyphFor(segment.segment)}
            title={words.title}
            hint={
              troubled
                ? `Affected: ${segment.troubled.join(', ')}`
                : segment.total > 1
                  ? `${words.hint} · all ${segment.total} reported working`
                  : words.hint
            }
            status={segment.status}
            statusText={healthLabel(segment.status)}
            connector={!isLast}
            connectorHealth={
              isLast ? segment.status : (chain[index + 1]?.status ?? 'unknown')
            }
          />
        );
      })}
    </ol>
  );
}
