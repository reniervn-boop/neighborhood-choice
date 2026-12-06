'use client';

/**
 * One collapsible utility on the City screen.
 *
 * ── Why the screen folds up ─────────────────────────────────────────────────
 * /city grew from three sections to nine. Fully expanded it is several
 * screens of scrolling, and the thing a resident actually came for — "is the
 * water off?" — was four thumb-flicks down. Nine open panels is not nine times
 * as useful as one; it is one useful panel hidden behind eight.
 *
 * ── The rule that makes collapsing safe ─────────────────────────────────────
 * A collapsed block must still answer the question. That is what `summary` is
 * for: it is not a label, it is the answer, and it is always visible. "Water —
 * no reports of it being off" tells you what you needed without a tap. If a
 * block cannot produce a one-line answer it has no business being on this
 * screen at all.
 *
 * Tapping is therefore for detail — the notice list, the trend, the reference
 * numbers — never for the headline.
 *
 * ── Colour ──────────────────────────────────────────────────────────────────
 * Green is working, amber is "something, but not an emergency", red is off or
 * broken, grey is "we do not know". Grey is deliberately NOT green: an unknown
 * is not an all-clear, and colouring a failed fetch green would be the single
 * most dangerous thing this component could do.
 *
 * Colour is never the only signal. Every block states its status in words too,
 * because roughly one man in twelve cannot reliably separate the red from the
 * green, and because a colour alone cannot say "back at 18:00".
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDownIcon } from '@/components/icons';

export type BlockTone = 'good' | 'caution' | 'problem' | 'unknown' | 'neutral';

interface Props {
  title: string;
  /** The answer, in one line, visible while collapsed. */
  summary: string;
  tone: BlockTone;
  icon: ReactNode;
  /** Opens on first render. Defaults to opening anything not well. */
  defaultOpen?: boolean;
  children: ReactNode;
}

export function toneColour(tone: BlockTone): string {
  switch (tone) {
    case 'good':
      return 'var(--sx-green, #1A7F37)';
    case 'caution':
      return 'var(--sx-amber, #B45309)';
    case 'problem':
      return 'var(--primary)';
    case 'neutral':
      return 'var(--text-muted)';
    default:
      return 'var(--text-muted)';
  }
}

/** A faint wash of the same colour behind the icon. */
function toneWash(tone: BlockTone): string {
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

/** The word under the dot, so colour is never carrying meaning alone. */
function toneWord(tone: BlockTone): string | null {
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

export default function CityBlock({
  title,
  summary,
  tone,
  icon,
  defaultOpen,
  children,
}: Props) {
  const wantsOpen = defaultOpen ?? (tone === 'problem' || tone === 'caution');
  const [open, setOpen] = useState(wantsOpen);
  const touched = useRef(false);

  // Anything wrong opens itself. A screen where everything is fine collapses
  // to five short green rows; a screen where the water is off opens the water.
  //
  // This has to be an effect, not just the initial state. Every block mounts
  // while its data is still in flight, so on the first render the tone is
  // always `unknown` and every block would latch shut — the water could come
  // back as a live outage a second later and the row would sit there folded,
  // which is the exact failure this screen exists to prevent.
  //
  // `touched` stops it fighting the resident: once they have opened or closed
  // a block by hand, that decision stands even if the status changes under it.
  useEffect(() => {
    if (!touched.current) setOpen(wantsOpen);
  }, [wantsOpen]);

  const colour = toneColour(tone);
  const word = toneWord(tone);

  return (
    <div
      className="rounded-card border border-hairline overflow-hidden shadow-card"
      style={{ backgroundColor: 'var(--surface-card)' }}
    >
      <button
        type="button"
        onClick={() => {
          touched.current = true;
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        className="relative w-full flex items-center gap-3 px-3.5 py-3 pl-5 text-left"
      >
        {/* The status rail. Full height of the row, so the colour reads down a
            scrolling list even before any of the words are. */}
        <span
          aria-hidden="true"
          className="absolute left-0 top-0 bottom-0 w-1.5"
          style={{ backgroundColor: colour }}
        />

        <span
          aria-hidden="true"
          className="flex-shrink-0 w-9 h-9 rounded-tile flex items-center justify-center"
          style={{ backgroundColor: toneWash(tone), color: colour }}
        >
          {icon}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span
              className="font-bold uppercase"
              style={{
                color: 'var(--text-muted)',
                fontSize: 'var(--text-2xs)',
                letterSpacing: 'var(--tracking-eyebrow)',
              }}
            >
              {title}
            </span>
            {word && (
              <span
                className="font-bold"
                style={{ color: colour, fontSize: '10px' }}
              >
                · {word}
              </span>
            )}
          </span>
          <span
            className="block font-bold leading-snug mt-0.5"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
          >
            {summary}
          </span>
        </span>

        {/* Wrapped rather than styled directly: the icon components take
            className and strokeWidth only, by design. */}
        <span
          aria-hidden="true"
          className="flex-shrink-0 transition-transform duration-200"
          style={{
            color: 'var(--text-muted)',
            transform: open ? 'rotate(180deg)' : 'none',
          }}
        >
          <ChevronDownIcon className="w-5 h-5" />
        </span>
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-0.5 border-t border-hairline">
          <div className="pt-3">{children}</div>
        </div>
      )}
    </div>
  );
}
