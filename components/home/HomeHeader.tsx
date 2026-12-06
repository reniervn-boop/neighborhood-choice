'use client';

import Link from 'next/link';
import { StatTile } from '@/components/ui';
import { AlertTriangleIcon, ChevronRightIcon, ShieldCheckIcon } from '@/components/icons';
import NotificationBell from './NotificationBell';
import { MY_FAULTS_HREF } from './destinations';

interface Props {
  firstName: string;
  initials: string;
  points: number;
  badgeCount: number;
  verified: boolean;
  openReportCount: number;
  /** The one urgent thing, if there is one. Empty means a calm morning. */
  urgent?: string;
}

/** "Good morning" / "Good afternoon" / "Good evening" — by the reader's clock. */
function greeting(now: Date): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * The brand bar.
 *
 * What changed and why:
 *
 * · The greeting was `Good day, Renier` in 10px uppercase at 50% white — the
 *   smallest, faintest text on the screen, under a logo. It is now the largest
 *   thing in the header, because it is the only part a resident reads.
 *
 * · The three stat tiles read Points 0, Badges 0, and a bare "!" on day one and
 *   still read that on day thirty. Two of them have been replaced with numbers
 *   that actually move — the resident's open faults — and the verification tile
 *   is gone: an exclamation mark in a numeric slot reads as an error, and a
 *   pending verification is a thing to DO, not a statistic. It is now a row you
 *   can tap, with words.
 */
export default function HomeHeader({
  firstName,
  initials,
  points,
  badgeCount,
  verified,
  openReportCount,
  urgent,
}: Props) {
  return (
    <header className="bg-surface-brand text-white shadow-raised app-bar-safe">
      <div className="max-w-lg lg:max-w-none mx-auto px-4 lg:px-8 pt-3 pb-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="min-w-0">
            <div className="bg-white rounded-tile px-2 py-1 inline-block mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element -- an SVG wordmark; next/image would add a request and a layout pass for no benefit */}
              <img src="/sx7ra-logo.svg" alt="SX7RA" className="h-6 w-auto" draggable={false} />
            </div>
            <p className="text-xl font-extrabold leading-tight truncate">
              {greeting(new Date())}, {firstName}
            </p>
            {urgent ? (
              <p className="flex items-center gap-1.5 text-sm font-semibold mt-1 text-on-black-red">
                <AlertTriangleIcon className="w-4 h-4 flex-shrink-0" strokeWidth={2} />
                <span className="truncate">{urgent}</span>
              </p>
            ) : (
              <p className="text-sm text-on-brand-muted mt-0.5">Here is what has happened here.</p>
            )}
          </div>

          <div className="flex items-center gap-1 flex-shrink-0 -mr-2">
            <NotificationBell />
            <Link
              href="/profile"
              aria-label="Your profile"
              className="min-h-tap min-w-tap flex items-center justify-center"
            >
              <span className="w-11 h-11 rounded-chip border-2 border-primary bg-primary-tint-strong flex items-center justify-center">
                <span className="text-white font-bold text-sm">{initials}</span>
              </span>
            </Link>
          </div>
        </div>

        {/*
          Verification is an action, not a stat. Only shown when there is
          something to do about it.
        */}
        {!verified ? (
          <Link
            href="/profile"
            className="flex items-center gap-2.5 rounded-tile bg-white/10 px-3 py-2.5 mb-3 min-h-tap transition-transform duration-150 ease-emphasis active:scale-[0.99]"
          >
            <ShieldCheckIcon className="w-5 h-5 flex-shrink-0 text-on-black-red" />
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold">Finish verifying your address</span>
              <span className="block text-2xs text-on-brand-muted">
                Verified residents can vote and see members-only documents
              </span>
            </span>
            <ChevronRightIcon className="w-4 h-4 flex-shrink-0 text-white/40" />
          </Link>
        ) : null}

        <div className="grid grid-cols-3 gap-2">
          <StatTile
            tone="on-brand"
            label="Open faults"
            value={openReportCount}
            href={MY_FAULTS_HREF}
            valueTone={openReportCount > 0 ? 'warn' : 'default'}
          />
          <StatTile tone="on-brand" label="Your points" value={points} href="/leaderboard" />
          <StatTile tone="on-brand" label="Badges" value={badgeCount} href="/profile" />
        </div>
      </div>
    </header>
  );
}
