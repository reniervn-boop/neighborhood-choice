'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

export type CardTone = 'default' | 'brand' | 'critical' | 'warn' | 'good' | 'quiet';

interface Props {
  children: ReactNode;
  /** Makes the whole card a link, with the press feedback that implies. */
  href?: string;
  tone?: CardTone;
  /** Removes the default padding — for cards with their own edge-to-edge media. */
  flush?: boolean;
  /** A coloured 6px rule across the top. Use sparingly: one per screen. */
  stripe?: string;
  className?: string;
  'aria-label'?: string;
}

const TONES: Record<CardTone, string> = {
  default: 'bg-surface-card border-hairline text-body',
  brand: 'bg-surface-brand border-white/10 text-on-brand-muted',
  critical: 'bg-critical-bg border-critical-line text-critical',
  warn: 'bg-warn-bg border-warn-line text-warn',
  good: 'bg-good-bg border-good-line text-good',
  quiet: 'bg-surface-sunken border-hairline text-body',
};

/**
 * The one card shape in the app: 1rem radius, hairline border, card shadow.
 *
 * It exists because there were 67 hand-rolled variations of
 * `rounded-2xl bg-white shadow-sm border border-gray-100`, each one a slightly
 * different radius or border grey, and the difference is visible when two of
 * them sit next to each other.
 */
export default function Card({
  children,
  href,
  tone = 'default',
  flush = false,
  stripe,
  className = '',
  ...rest
}: Props) {
  const cls = [
    'block rounded-card border overflow-hidden shadow-card',
    TONES[tone],
    href ? 'transition-transform duration-150 ease-emphasis active:scale-[0.99]' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      {stripe ? <div className="h-1.5 w-full" style={{ backgroundColor: stripe }} /> : null}
      <div className={flush ? '' : 'p-4'}>{children}</div>
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cls} aria-label={rest['aria-label']}>
        {inner}
      </Link>
    );
  }

  return <div className={cls}>{inner}</div>;
}
