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
 * The row itself lives in StatusRow, shared with the home screen so the two
 * cannot drift apart.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDownIcon } from '@/components/icons';
import StatusRow, { type BlockTone } from './StatusRow';

export type { BlockTone };
export { toneColour } from './StatusRow';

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
        <StatusRow
          title={title}
          summary={summary}
          tone={tone}
          icon={icon}
          trailing={
            // Wrapped rather than styled directly: the icon components take
            // className and strokeWidth only, by design.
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
          }
        />
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-0.5 border-t border-hairline">
          <div className="pt-3">{children}</div>
        </div>
      )}
    </div>
  );
}
