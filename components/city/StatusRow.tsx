/**
 * The one row shape for a utility's status, used on /city and on the home
 * screen so the two can never drift apart.
 *
 * Anatomy, left to right: a colour rail, a tinted icon tile, the utility's
 * name, its status in a word, the answer in a sentence, and a trailing
 * affordance (a chevron down inside an accordion, a chevron right inside a
 * link).
 *
 * ── Contrast ────────────────────────────────────────────────────────────────
 * The utility name is near-black, not grey. It was grey, and the first thing
 * anybody said about the screen was that they could not tell at a glance which
 * row was water and which was fibre — which is the entire job of the row. The
 * icon and the name are the two things a person scans for, so both carry full
 * contrast; the explanatory text under them is where grey belongs.
 *
 * ── Colour ──────────────────────────────────────────────────────────────────
 * Green is working, amber is "something, but not an emergency", red is off or
 * broken, grey is "we do not know". Grey is deliberately NOT green: an unknown
 * is not an all-clear, and colouring a failed fetch green would be the single
 * most dangerous thing in this file.
 *
 * Colour is never the only signal — every row states its status in a word too,
 * because roughly one man in twelve cannot reliably separate the red from the
 * green, and because no colour can say "back at 18:00".
 */

import type { ReactNode } from 'react';

export type BlockTone = 'good' | 'caution' | 'problem' | 'unknown' | 'neutral';

export function toneColour(tone: BlockTone): string {
  switch (tone) {
    case 'good':
      return 'var(--sx-green, #1A7F37)';
    case 'caution':
      return 'var(--sx-amber, #B45309)';
    case 'problem':
      return 'var(--primary)';
    default:
      return 'var(--text-muted)';
  }
}

/** A faint wash of the same colour behind the icon. */
export function toneWash(tone: BlockTone): string {
  switch (tone) {
    case 'good':
      return 'color-mix(in srgb, var(--sx-green, #1A7F37) 12%, transparent)';
    case 'caution':
      return 'color-mix(in srgb, var(--sx-amber, #B45309) 14%, transparent)';
    case 'problem':
      return 'var(--primary-bg)';
    default:
      return 'var(--surface-sunken, rgba(0,0,0,0.05))';
  }
}

/** The word beside the name, so colour never carries the meaning alone. */
export function toneWord(tone: BlockTone): string | null {
  switch (tone) {
    case 'good':
      return 'All clear';
    case 'caution':
      return 'Heads up';
    case 'problem':
      return 'Problem';
    case 'unknown':
      return 'Unknown';
    default:
      return null;
  }
}

interface Props {
  title: string;
  summary: string;
  tone: BlockTone;
  icon: ReactNode;
  /** Chevron, count badge, whatever the container needs on the right. */
  trailing?: ReactNode;
  /** An extra line under the answer, e.g. a countdown. */
  footnote?: string;
}

export default function StatusRow({
  title,
  summary,
  tone,
  icon,
  trailing,
  footnote,
}: Props) {
  const colour = toneColour(tone);
  const word = toneWord(tone);

  return (
    <>
      {/* Full-height rail, so the colour reads down a scrolling list before
          any of the words do. */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-0 bottom-0 w-1.5"
        style={{ backgroundColor: colour }}
      />

      <span
        aria-hidden="true"
        className="flex-shrink-0 w-10 h-10 rounded-tile flex items-center justify-center"
        style={{ backgroundColor: toneWash(tone), color: colour }}
      >
        {icon}
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5 flex-wrap">
          <span
            className="font-extrabold uppercase"
            style={{
              color: 'var(--text-strong)',
              fontSize: 'var(--text-xs)',
              letterSpacing: '0.06em',
            }}
          >
            {title}
          </span>
          {word && (
            <span
              className="font-bold"
              style={{ color: colour, fontSize: 'var(--text-2xs)' }}
            >
              {word}
            </span>
          )}
        </span>
        <span
          className="block font-bold leading-snug mt-0.5"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
        >
          {summary}
        </span>
        {footnote && (
          <span
            className="block leading-snug mt-0.5"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            {footnote}
          </span>
        )}
      </span>

      {trailing}
    </>
  );
}
