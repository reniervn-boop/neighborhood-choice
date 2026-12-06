'use client';

import Link from 'next/link';
import type { Report } from '@/lib/types';
import { Button, Chip, EmptyState, SectionHeader, relativeTime } from '@/components/ui';
import { ChevronRightIcon, ClipboardIcon, MapPinIcon, PlusIcon } from '@/components/icons';
import { reportStatusView, sortForHome } from './reportStatus';
import { MY_FAULTS_HREF } from './destinations';

interface Props {
  reports: Report[];
  openCount: number;
  /** Clock reading from useHomeFeed — never read the clock during render. */
  now: number;
}

/**
 * The resident's own fault reports, with live status.
 *
 * This is the section the whole rebuild was for. It was the fifth block of the
 * sixth tab — a resident who reported a pothole had to find their way to
 * Profile and scroll past their points, their badges and their membership card
 * to learn what had happened to it. It is the single thing residents most want
 * to see, and the app treated it as an afterthought.
 *
 * Three at most. The full list is a tap away, and a home screen is a summary.
 */
export default function MyReportsSection({ reports, openCount, now }: Props) {
  const sorted = sortForHome(reports, now).slice(0, 3);

  return (
    <section>
      <SectionHeader
        title="Your faults"
        note={
          openCount > 0
            ? `${openCount} still open`
            : reports.length > 0
              ? 'All of yours are closed'
              : undefined
        }
        href={reports.length > 0 ? MY_FAULTS_HREF : undefined}
        icon={<ClipboardIcon className="w-4 h-4" />}
      />

      {sorted.length === 0 ? (
        <EmptyState
          icon={<ClipboardIcon className="w-5 h-5" />}
          title="You have not reported anything yet"
          body="A pothole, a streetlight that is out, a blocked drain. Report it once and you can follow it here until it is fixed."
          action={
            <Button href="/report" size="md" leading={<PlusIcon className="w-4 h-4" strokeWidth={2.25} />}>
              Report a fault
            </Button>
          }
        />
      ) : (
        <ul className="space-y-2">
          {sorted.map((r) => {
            const view = reportStatusView(r, now);
            return (
              <li key={r.id}>
                <Link
                  /* A5's detail page: reference number, due date, and the
                     timeline of what the committee and the City have done. */
                  href={`/reports/${r.id}`}
                  className="flex items-start gap-3 rounded-card border border-hairline bg-surface-card shadow-card px-4 py-3 transition-transform duration-150 ease-emphasis active:scale-[0.99]"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-bold text-strong leading-snug truncate max-w-full">
                        {r.title}
                      </p>
                      <Chip tone={view.tone}>{view.label}</Chip>
                    </div>

                    {view.detail ? (
                      <p className="text-xs text-body leading-snug mt-1 line-clamp-2">
                        {view.detail}
                      </p>
                    ) : null}

                    <p className="text-2xs text-muted mt-1.5 flex items-center gap-1 min-w-0">
                      <MapPinIcon className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate">{r.location?.address || r.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="flex-shrink-0">
                        {/* "Moved" rather than "updated": the question a
                            resident is actually asking is whether anything has
                            happened lately. */}
                        moved {relativeTime(view.movedAt, now)}
                      </span>
                    </p>
                  </div>
                  <ChevronRightIcon className="w-4 h-4 flex-shrink-0 mt-1 text-muted" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
