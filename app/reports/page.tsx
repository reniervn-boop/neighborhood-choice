'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import { Card, Chip, EmptyState, SectionHeader, SkeletonCard, relativeTime } from '@/components/ui';
import { ClipboardIcon, PlusIcon, ChevronRightIcon } from '@/components/icons';
import { reportStatusView, sortForHome, headlineForReports } from '@/components/home/reportStatus';
import { useNow } from '@/lib/hooks/useCity';
import { getUserReports } from '@/lib/services/reportService';
import type { Report } from '@/lib/types';

/**
 * Everything this resident has reported, and where each one stands.
 *
 * The screen that was missing. A resident could log a pothole and then had no
 * way to find out what happened to it: the fault's own timeline existed at
 * `/reports/{id}`, but the only routes to it were the screen you saw once
 * straight after submitting, and the committee panel. "My faults" in the
 * navigation pointed at the profile, which was the burial this round was
 * supposed to undo.
 *
 * Ordering is deliberate and not chronological: overdue first, then still
 * open, then most recently moved. The thing you want to know is which of your
 * faults the City is sitting on.
 */

type Filter = 'open' | 'done' | 'all';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'open', label: 'Still open' },
  { id: 'done', label: 'Finished' },
  { id: 'all', label: 'All' },
];

export default function MyReportsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [reports, setReports] = useState<Report[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>('open');

  useEffect(() => {
    if (!loading && !user) router.push('/auth/login');
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const rows = await getUserReports(user.uid);
        if (!cancelled) setReports(rows);
      } catch (err) {
        console.error('[my-faults] could not load reports', err);
        if (!cancelled) {
          setFailed(true);
          setReports([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // A ticking clock rather than Date.now() in the component body: an impure
  // read in render makes "overdue" flicker as the component happens to
  // re-render. Five minutes is plenty — an SLA is measured in days.
  const now = useNow(300_000);

  const { sorted, openCount, overdueCount, headline } = useMemo(() => {
    const all = reports ?? [];
    const views = all.map((r) => reportStatusView(r, now));
    return {
      sorted: sortForHome(all, now),
      openCount: views.filter((v) => v.open).length,
      overdueCount: views.filter((v) => v.overdue).length,
      headline: headlineForReports(all, now),
    };
     
  }, [reports, now]);

  const visible = useMemo(
    () =>
      sorted.filter((r) => {
        if (filter === 'all') return true;
        const open = reportStatusView(r, now).open;
        return filter === 'open' ? open : !open;
      }),
     
    [sorted, filter, now],
  );

  if (loading || !user) return <LoadingScreen message="Loading your faults…" />;

  return (
    <div className="min-h-dvh pb-28 lg:pb-8 bg-surface-page">
      <AppHeader title="My faults" showBack backHref="/" />

      <div className="max-w-3xl mx-auto px-4 lg:px-8 py-4">
        {headline && (
          <Card tone="warn" className="mb-4">
            <p className="text-sm font-bold">{headline}</p>
            <p className="text-2xs mt-1">
              Overdue means the City has gone past its own stated turnaround time. The
              committee chases these for you.
            </p>
          </Card>
        )}

        {reports !== null && reports.length > 0 && (
          <p className="text-2xs text-muted mb-3">
            {reports.length} {reports.length === 1 ? 'fault' : 'faults'} logged ·{' '}
            {openCount} still open
            {overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}
          </p>
        )}

        {reports !== null && reports.length > 0 && (
          <div className="flex gap-2 mb-4 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
            {FILTERS.map((f) => (
              <Chip
                key={f.id}
                tone={filter === f.id ? 'brand' : 'neutral'}
                selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                aria-label={`Show ${f.label.toLowerCase()} faults`}
              >
                {f.label}
              </Chip>
            ))}
          </div>
        )}

        {reports === null && (
          <div className="space-y-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}

        {failed && (
          <Card tone="warn" className="mb-4">
            <p className="text-sm font-bold">Could not load your faults</p>
            <p className="text-2xs mt-1">
              Check your connection and pull down to try again. Nothing you reported has
              been lost.
            </p>
          </Card>
        )}

        {reports !== null && reports.length === 0 && !failed && (
          <EmptyState
            icon={<ClipboardIcon className="w-6 h-6" />}
            title="You have not reported anything yet"
            body="Report a pothole, a streetlight that is out, a burst pipe or a blocked drain. The committee sends it to the City and chases it, and you can follow what happens here."
            action={
              <Link
                href="/report"
                className="inline-flex items-center gap-2 min-h-tap px-5 rounded-card bg-primary text-on-brand font-bold text-sm"
              >
                <PlusIcon className="w-4 h-4" />
                Report something
              </Link>
            }
          />
        )}

        {reports !== null && reports.length > 0 && visible.length === 0 && (
          <EmptyState
            compact
            title={filter === 'open' ? 'Nothing open right now' : 'Nothing finished yet'}
            body={
              filter === 'open'
                ? 'Every fault you have reported has been closed off. Tap “All” to see them.'
                : 'None of your faults have been closed off yet. Tap “Still open” to see where they are.'
            }
          />
        )}

        {visible.length > 0 && (
          <>
            <SectionHeader title={filter === 'done' ? 'Finished' : 'Your faults'} />
            <div className="space-y-3">
              {visible.map((report) => {
                const view = reportStatusView(report, now);
                return (
                  <Card key={report.id} href={`/reports/${report.id}`}>
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <Chip tone={view.tone}>{view.label}</Chip>
                          {view.overdue && <Chip tone="critical">Overdue</Chip>}
                        </div>
                        <p className="font-bold text-strong text-sm leading-tight truncate">
                          {report.title}
                        </p>
                        {view.detail && (
                          <p className="text-2xs text-muted leading-snug mt-0.5">{view.detail}</p>
                        )}
                        <p className="text-2xs text-muted mt-1">
                          {report.category}
                          {view.movedAt > 0 ? ` · last moved ${relativeTime(view.movedAt)}` : ''}
                        </p>
                      </div>
                      <ChevronRightIcon
                        className="w-5 h-5 text-muted flex-shrink-0 mt-1"
                        aria-hidden="true"
                      />
                    </div>
                  </Card>
                );
              })}
            </div>
          </>
        )}

        {reports !== null && reports.length > 0 && (
          <Link
            href="/report"
            className="mt-5 flex items-center justify-center gap-2 min-h-tap rounded-card bg-primary text-on-brand font-bold text-sm"
          >
            <PlusIcon className="w-4 h-4" />
            Report something else
          </Link>
        )}
      </div>
    </div>
  );
}
