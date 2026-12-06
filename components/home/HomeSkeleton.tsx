'use client';

import Skeleton, { LoadingAnnouncement, SkeletonText } from '@/components/ui/Skeleton';

/**
 * The home screen's own loading state.
 *
 * It mirrors the real layout — brand bar, three stat tiles, two cards, a list —
 * so the content lands where the placeholders were instead of the whole screen
 * being replaced by a centred spinner and then redrawn.
 */
export default function HomeSkeleton() {
  return (
    <div className="min-h-dvh pb-28 lg:pb-8 bg-background">
      <LoadingAnnouncement what="your neighbourhood" />

      <header className="bg-surface-brand app-bar-safe">
        <div className="max-w-lg lg:max-w-none mx-auto px-4 lg:px-8 pt-3 pb-4">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex-1 min-w-0 space-y-2">
              <Skeleton onBrand className="h-7 w-28" />
              <Skeleton onBrand className="h-6 w-44" />
              <Skeleton onBrand className="h-3.5 w-52" />
            </div>
            <Skeleton onBrand className="w-11 h-11 rounded-chip flex-shrink-0" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Skeleton onBrand className="h-14" />
            <Skeleton onBrand className="h-14" />
            <Skeleton onBrand className="h-14" />
          </div>
        </div>
      </header>

      <main className="max-w-lg lg:max-w-5xl mx-auto px-4 lg:px-8 py-4 space-y-5">
        <Skeleton className="h-20 rounded-card" />

        <div>
          <Skeleton className="h-3 w-24 mb-2.5" />
          <div className="rounded-card border border-hairline bg-surface-card p-4 space-y-3">
            <Skeleton className="h-4 w-2/3" />
            <SkeletonText lines={2} />
          </div>
        </div>

        <div>
          <Skeleton className="h-3 w-20 mb-2.5" />
          <div className="space-y-2">
            <Skeleton className="h-20 rounded-card" />
            <Skeleton className="h-20 rounded-card" />
          </div>
        </div>
      </main>
    </div>
  );
}
