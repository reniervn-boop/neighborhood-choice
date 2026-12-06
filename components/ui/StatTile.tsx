'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';

export type StatTone = 'on-brand' | 'card';

interface Props {
  label: string;
  /**
   * The number. Keep it a number or a short word — never a symbol standing in
   * for a sentence. The old home screen rendered `{verified ? '✓' : '!'}` in a
   * numeric slot between Points and Badges, so an unverified resident saw a
   * bare exclamation mark where a count should be and read it as an error.
   */
  value: ReactNode;
  /** A word under the value: "since Tuesday", "this month". */
  sub?: string;
  icon?: ReactNode;
  tone?: StatTone;
  href?: string;
  /** Tints the value. Use for a genuine good/bad reading, not for decoration. */
  valueTone?: 'default' | 'good' | 'warn' | 'critical';
}

const VALUE_TONES: Record<NonNullable<Props['valueTone']>, string> = {
  default: '',
  good: 'text-good',
  warn: 'text-warn',
  critical: 'text-critical',
};

/**
 * One number and what it means.
 *
 * Rule for using it: a stat tile earns its place only if the number moves. The
 * old home screen led with three tiles that read 0, 0 and "!" on day one and
 * still read 0, 0 and "!" a month later, which is how a home screen teaches
 * people there is nothing here.
 */
export default function StatTile({
  label,
  value,
  sub,
  icon,
  tone = 'card',
  href,
  valueTone = 'default',
}: Props) {
  const onBrand = tone === 'on-brand';

  const cls = [
    'block rounded-tile px-3 py-2.5 text-left min-w-0',
    onBrand ? 'bg-white/10' : 'bg-surface-card border border-hairline shadow-card',
    href ? 'transition-transform duration-150 ease-emphasis active:scale-[0.98]' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const inner = (
    <>
      <div className="flex items-center gap-1.5">
        <p
          className={`text-xl font-extrabold leading-none tabular-nums ${
            onBrand ? 'text-white' : 'text-strong'
          } ${VALUE_TONES[valueTone]}`}
        >
          {value}
        </p>
        {icon ? (
          <span className={onBrand ? 'text-white/40' : 'text-muted'}>{icon}</span>
        ) : null}
      </div>
      <p
        className={`text-2xs font-semibold mt-1 truncate ${
          onBrand ? 'text-on-brand-muted' : 'text-muted'
        }`}
      >
        {label}
      </p>
      {sub ? (
        <p className={`text-2xs mt-0.5 truncate ${onBrand ? 'text-white/35' : 'text-muted'}`}>
          {sub}
        </p>
      ) : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  }
  return <div className={cls}>{inner}</div>;
}
