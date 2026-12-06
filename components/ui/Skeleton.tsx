'use client';

interface SkeletonProps {
  /** Tailwind size classes. Always give a height so the layout does not jump. */
  className?: string;
  /** Use on brand-black surfaces. */
  onBrand?: boolean;
}

/**
 * A placeholder that holds the height of the thing it is standing in for.
 *
 * The app had none: all fifteen data routes gated on a full-screen
 * LoadingScreen, so an in-app navigation looked like a browser page reload —
 * the logo and spinner replaced the whole screen, then the content appeared
 * somewhere else. Holding the layout still is most of what makes a load feel
 * fast, and it costs nothing.
 *
 * Rule: a skeleton must be roughly the size of the real content. A 12px bar
 * standing in for a 72px card is worse than nothing.
 */
export default function Skeleton({ className = 'h-4 w-full', onBrand = false }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`${onBrand ? 'sx-skeleton-dark' : 'sx-skeleton'} rounded-tile ${className}`}
    />
  );
}

/** Two or three lines of body text. */
export function SkeletonText({ lines = 2, onBrand = false }: { lines?: number; onBrand?: boolean }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          onBrand={onBrand}
          /* The last line is short, the way real text is. */
          className={`h-3.5 ${i === lines - 1 ? 'w-2/3' : 'w-full'}`}
        />
      ))}
    </div>
  );
}

/** A card-shaped placeholder: icon square, title, two lines. */
export function SkeletonCard({ lines = 2 }: { lines?: number }) {
  return (
    <div className="rounded-card border border-hairline bg-surface-card p-4">
      <div className="flex items-start gap-3">
        <Skeleton className="w-11 h-11 flex-shrink-0 rounded-tile" />
        <div className="flex-1 min-w-0 space-y-2">
          <Skeleton className="h-4 w-1/2" />
          <SkeletonText lines={lines} />
        </div>
      </div>
    </div>
  );
}

/**
 * Screen-reader counterpart. A skeleton is aria-hidden, so without this a
 * screen-reader user gets silence while the screen loads.
 */
export function LoadingAnnouncement({ what }: { what: string }) {
  return (
    <p role="status" aria-live="polite" className="sr-only">
      Loading {what}
    </p>
  );
}
