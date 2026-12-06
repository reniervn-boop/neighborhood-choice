'use client';

import { useEffect, useState } from 'react';
import Skeleton, { LoadingAnnouncement, SkeletonText } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui';

/**
 * The shared loading state for routes that have not yet grown their own
 * skeleton.
 *
 * ── Why it looks like this now ────────────────────────────────────────────────
 * Fifteen routes gate their first render on this component, and it used to be a
 * full-screen takeover: the logo, a spinning red ring and "Loading…" centred in
 * an otherwise empty viewport. That makes every in-app navigation feel like a
 * browser page reload — the screen is replaced, then replaced again when the
 * data lands, and nothing is ever where you left it.
 *
 * It is now a page-shaped skeleton: a brand bar the same height as AppHeader
 * and a few card placeholders. The reader's eye stays put, the header does not
 * jump, and the content fades into the space its placeholder was holding. The
 * same props as before, so the fifteen call sites did not have to change —
 * every one of them is owned by another agent this round.
 *
 * A route with a known shape should still prefer its own skeleton. This is the
 * sensible default, not the goal.
 */
export default function LoadingScreen({ message = 'Loading…' }: { message?: string }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    /* The Firestore SDK retries forever on a degraded connection rather than
       rejecting, so without this a resident on bad mobile data sits here with
       no explanation and no way out. */
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="min-h-dvh pb-24 lg:pb-8 bg-background">
      <LoadingAnnouncement what={message.replace(/^Loading\s*/i, '').replace(/[….]+$/, '') || 'this page'} />

      {/* Same height and colour as AppHeader, so the real header replaces this
          without the page shifting under the reader's thumb. */}
      <div className="bg-surface-brand app-bar-safe">
        <div className="flex items-center gap-3 px-4 lg:px-8 py-3 max-w-lg lg:max-w-none mx-auto">
          <Skeleton onBrand className="w-8 h-8 rounded-tile flex-shrink-0" />
          <Skeleton onBrand className="h-4 w-36" />
        </div>
      </div>

      <div className="max-w-lg lg:max-w-4xl mx-auto px-4 lg:px-8 py-5 space-y-4">
        <Skeleton className="h-3 w-24" />

        <div className="rounded-card border border-hairline bg-surface-card p-4 space-y-3">
          <Skeleton className="h-4 w-1/2" />
          <SkeletonText lines={3} />
        </div>

        <div className="rounded-card border border-hairline bg-surface-card p-4 space-y-3">
          <Skeleton className="h-4 w-2/3" />
          <SkeletonText lines={2} />
        </div>

        <div className="rounded-card border border-hairline bg-surface-card p-4 space-y-3">
          <Skeleton className="h-4 w-1/3" />
          <SkeletonText lines={2} />
        </div>

        {slow ? (
          <div
            role="status"
            className="rounded-card border border-hairline bg-surface-card p-4 text-center shadow-card"
          >
            <p className="text-sm text-strong font-bold mb-1">This is taking longer than usual</p>
            <p className="text-xs text-muted leading-relaxed">
              Check your signal. If it stays like this, reload the page.
            </p>
            <div className="mt-3">
              <Button block size="md" onClick={() => window.location.reload()}>
                Reload
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
