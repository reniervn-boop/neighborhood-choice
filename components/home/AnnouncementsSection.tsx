'use client';

import Link from 'next/link';
import type { Announcement } from '@/lib/types';
import {
  Chip,
  EmptyState,
  SectionHeader,
  isRecent,
  newSinceNote,
  relativeTime,
  stalenessNote,
} from '@/components/ui';
import { ChevronRightIcon, MegaphoneIcon, PinIcon } from '@/components/icons';

interface Props {
  announcements: Announcement[];
  /** Everything fetched, so the note counts what is new rather than what fits. */
  allTimestamps: number[];
  lastSeen: number | null;
  /** Clock reading from useHomeFeed — never read the clock during render. */
  now: number;
}

/**
 * The latest announcements.
 *
 * These were already being fetched on the old home screen — twenty-five of them,
 * through two live listeners — and then thrown away unrendered. This is the
 * single cheapest piece of "something happened here" in the whole app.
 */
export default function AnnouncementsSection({
  announcements,
  allTimestamps,
  lastSeen,
  now,
}: Props) {
  const shown = announcements.slice(0, 3);
  const newest = allTimestamps.length > 0 ? Math.max(...allTimestamps) : undefined;

  /* Prefer the reader's own last visit, and fall back to a week when this is
     their first time here — "3 new since Tuesday" means nothing on day one. */
  const note = lastSeen
    ? newSinceNote(allTimestamps, {
        now,
        withinHours: Math.max(1, (now - lastSeen) / 3_600_000),
      })
    : newSinceNote(allTimestamps, { now });

  const stale = stalenessNote(newest, { staleAfterDays: 30, now });

  return (
    <section>
      <SectionHeader
        title="From the committee"
        note={note}
        href={shown.length > 0 ? '/noticeboard' : undefined}
        icon={<MegaphoneIcon className="w-4 h-4" />}
      />

      {shown.length === 0 ? (
        <EmptyState
          compact
          icon={<MegaphoneIcon className="w-5 h-5" />}
          title="No announcements yet"
          body="When the committee posts something, it appears here first."
        />
      ) : (
        <>
          <ul className="rounded-card border border-hairline bg-surface-card shadow-card overflow-hidden">
            {shown.map((a, i) => {
              const fresh = lastSeen
                ? a.publishedAt > lastSeen
                : isRecent(a.publishedAt, 72, now);
              return (
                <li key={a.id} className={i > 0 ? 'border-t border-hairline' : ''}>
                  {/* The noticeboard has no detail route, so this lands on the
                      list rather than inventing a deep link that 404s. */}
                  <Link href="/noticeboard" className="flex items-start gap-3 px-4 py-3 min-h-tap">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        {a.isPinned ? (
                          <PinIcon className="w-3.5 h-3.5 flex-shrink-0 text-primary" strokeWidth={2} />
                        ) : null}
                        <p className="text-sm font-bold text-strong leading-snug line-clamp-2">
                          {a.title}
                        </p>
                      </div>
                      <p className="text-xs text-muted line-clamp-1">{a.bodyText}</p>
                      <p className="text-2xs text-muted mt-1 flex items-center gap-1.5">
                        <span>{relativeTime(a.publishedAt, now)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{a.authorName}</span>
                        {fresh ? (
                          <Chip tone="brand" className="ml-0.5">
                            New
                          </Chip>
                        ) : null}
                      </p>
                    </div>
                    <ChevronRightIcon className="w-4 h-4 flex-shrink-0 mt-1 text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>

          {/*
            Empty and stale are different facts. A noticeboard whose newest post
            is two months old should say so rather than presenting it as news.
          */}
          {stale ? (
            <p className="text-2xs font-semibold text-warn mt-2 px-1">
              {stale} — the committee has not posted in a while.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
