'use client';

import type { ReactNode } from 'react';

export type ChipTone =
  | 'neutral'
  | 'brand'
  | 'info'
  | 'warn'
  | 'critical'
  | 'good'
  | 'on-brand';

interface Props {
  children: ReactNode;
  tone?: ChipTone;
  /** A small icon before the label. 14–16px reads best here. */
  leading?: ReactNode;
  /** Renders as a toggle button instead of a static label. */
  onClick?: () => void;
  selected?: boolean;
  className?: string;
  /** Needed when the chip is a filter control with no surrounding label. */
  'aria-label'?: string;
}

const TONES: Record<ChipTone, string> = {
  neutral: 'bg-surface-sunken text-body',
  brand: 'bg-primary-bg text-primary',
  info: 'bg-info-bg text-info',
  warn: 'bg-warn-bg text-warn',
  critical: 'bg-critical-bg text-critical',
  good: 'bg-good-bg text-good',
  'on-brand': 'bg-white/12 text-white',
};

const BASE =
  'inline-flex items-center gap-1 rounded-chip px-2.5 py-1 text-2xs font-bold uppercase tracking-wide whitespace-nowrap';

/**
 * Status and category label. Deliberately small and quiet: a chip says what
 * something *is*, it never competes with the heading above it.
 */
export default function Chip({
  children,
  tone = 'neutral',
  leading,
  onClick,
  selected,
  className = '',
  ...rest
}: Props) {
  const cls = [BASE, TONES[tone], className].filter(Boolean).join(' ');

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        aria-label={rest['aria-label']}
        /* Filter chips are tap targets, so they get the full height even though
           the resting chip is small. */
        className={`${cls} min-h-tap px-3.5 transition-colors ${
          selected ? 'ring-2 ring-primary ring-offset-1' : ''
        }`}
      >
        {leading}
        {children}
      </button>
    );
  }

  return (
    <span className={cls} aria-label={rest['aria-label']}>
      {leading}
      {children}
    </span>
  );
}
