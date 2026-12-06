'use client';

import Link from 'next/link';
import type { ReactNode, ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'on-brand';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface CommonProps {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Stretch to the container width. */
  block?: boolean;
  /** Icon rendered before the label. Use a component from @/components/icons. */
  leading?: ReactNode;
  /** Icon rendered after the label — a chevron, usually. */
  trailing?: ReactNode;
  className?: string;
}

type ButtonAsButton = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className'> & {
    href?: undefined;
  };

type ButtonAsLink = CommonProps & {
  href: string;
  /** Opens in a new tab with the usual rel. */
  external?: boolean;
  'aria-label'?: string;
};

export type ButtonProps = ButtonAsButton | ButtonAsLink;

/*
 * Every size clears a 44px touch target. `min-h-tap` is 2.75rem, which rides
 * the root font ramp in globals.css: 44px on a 360px phone, ~52px on a 450px
 * one. The ramp exists so proportions hold, and a tap target is part of the
 * proportions.
 */
const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-tap px-3.5 py-2 text-sm gap-1.5',
  md: 'min-h-tap px-4 py-2.5 text-sm gap-2',
  lg: 'min-h-tap px-5 py-3.5 text-base gap-2.5',
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white font-bold shadow-fab hover:bg-primary-press',
  secondary:
    'bg-surface-card text-strong font-bold border border-hairline shadow-card hover:bg-surface-sunken',
  ghost: 'bg-transparent text-body font-semibold hover:bg-surface-sunken',
  danger: 'bg-critical-bg text-critical font-bold hover:brightness-95',
  /* On a brand-black surface: a white outline, never red-on-black. */
  'on-brand': 'bg-white/10 text-white font-bold border border-white/20 hover:bg-white/15',
};

const OWN_PROPS = new Set([
  'children',
  'variant',
  'size',
  'block',
  'leading',
  'trailing',
  'className',
  'href',
  'external',
]);

const BASE =
  'inline-flex items-center justify-center rounded-field transition-[background-color,transform,filter] duration-150 ease-emphasis active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none select-none';

export default function Button(props: ButtonProps) {
  const { children, leading, trailing, variant, size, block, className } = props;

  const cls = [
    BASE,
    SIZES[size ?? 'md'],
    VARIANTS[variant ?? 'primary'],
    block ? 'w-full' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  const body = (
    <>
      {leading}
      <span className="truncate">{children}</span>
      {trailing}
    </>
  );

  if (props.href !== undefined) {
    const { href, external } = props;
    return (
      <Link
        href={href}
        className={cls}
        aria-label={props['aria-label']}
        {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {body}
      </Link>
    );
  }

  /* Everything that is ours rather than the <button> element's. Filtered by
     key rather than destructured so there are no unused bindings to explain. */
  const buttonProps = Object.fromEntries(
    Object.entries(props).filter(([k]) => !OWN_PROPS.has(k)),
  ) as ButtonHTMLAttributes<HTMLButtonElement>;

  return (
    <button type={buttonProps.type ?? 'button'} className={cls} {...buttonProps}>
      {body}
    </button>
  );
}
