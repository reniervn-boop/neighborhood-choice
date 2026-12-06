'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeftIcon } from '@/components/icons';
import NotificationBell from '@/components/home/NotificationBell';

interface AppHeaderProps {
  title: string;
  showBack?: boolean;
  backHref?: string;
  rightElement?: React.ReactNode;
  /** Show the SX7RA wordmark instead of a plain title. */
  showBrand?: boolean;
  /**
   * Hide the notification bell. Only for a screen that IS the inbox, or one
   * where a second entry point would be noise.
   */
  hideNotifications?: boolean;
}

/**
 * The sticky header on every inner route.
 *
 * Kept API-compatible on purpose: it is used by a dozen pages owned by other
 * agents this round. What changed is inside — design tokens instead of inline
 * styles, the shared chevron instead of a one-off Heroicons path, and a real
 * 44px tap target on the back button, which was a 1px-padded icon and about
 * 26px of touchable area.
 */
export default function AppHeader({
  title,
  showBack = false,
  backHref,
  rightElement,
  showBrand = false,
  hideNotifications = false,
}: AppHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (backHref) router.push(backHref);
    else router.back();
  };

  return (
    <header className="sticky top-0 z-40 bg-surface-brand text-white shadow-raised app-bar-safe">
      <div className="flex items-center justify-between px-4 lg:px-8 py-2 max-w-lg lg:max-w-none mx-auto">
        <div className="flex items-center gap-2 min-w-0">
          {showBack ? (
            <button
              type="button"
              onClick={handleBack}
              className="flex-shrink-0 min-h-tap min-w-tap -ml-2 flex items-center justify-center rounded-chip hover:bg-white/15 transition-colors"
              aria-label="Go back"
            >
              <ChevronLeftIcon className="w-6 h-6" strokeWidth={2.25} />
            </button>
          ) : !showBrand ? (
            <Link href="/" className="flex-shrink-0 min-h-tap flex items-center" aria-label="Home">
              <span className="bg-white rounded-tile p-0.5 w-8 h-8 flex items-center justify-center overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark */}
                <img
                  src="/sx7ra-logo.svg"
                  alt=""
                  className="w-full h-full object-contain"
                  draggable={false}
                />
              </span>
            </Link>
          ) : null}

          {showBrand ? (
            <>
              <Link href="/" className="flex-shrink-0 min-h-tap flex items-center" aria-label="Home">
                <span className="bg-white rounded-tile px-2 py-1">
                  {/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark */}
                  <img src="/sx7ra-logo.svg" alt="SX7RA" className="h-7 w-auto" draggable={false} />
                </span>
              </Link>
              {/* Brand mode shows a wordmark, which leaves the page with no
                  heading at all for a screen reader. The title still exists,
                  just not visually. */}
              <h1 className="sr-only">{title}</h1>
            </>
          ) : (
            <h1 className="text-base font-bold truncate">{title}</h1>
          )}
        </div>

        {/* The bell sits furthest right on every screen so it is always in the
            same place, with the page's own action to its left. */}
        <div className="flex items-center gap-1 flex-shrink-0 ml-2 -mr-2">
          {rightElement}
          {hideNotifications ? null : <NotificationBell />}
        </div>
      </div>
    </header>
  );
}
