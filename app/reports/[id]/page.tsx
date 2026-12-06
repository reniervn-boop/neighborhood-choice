'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import StaticLocationMap from '@/components/map/StaticLocationMap';
import ReportTimeline from '@/components/report/ReportTimeline';
import { categoryLabel } from '@/components/report/categories';
import { getReport, getReportEvents } from '@/lib/services/reportService';
import {
  buildDialerLink,
  buildMailtoLink,
  getAuthorityForCategory,
} from '@/lib/services/municipalityService';
import { escalationStatus, isFinished, slaWindowLabel } from '@/lib/services/slaService';
import ShareTicket from '@/components/reports/ShareTicket';
import { DEFAULT_WARD_NUMBER } from '@/lib/data/wardConfig';
import type { LifecycleReport, ReportEvent } from '@/lib/types/reports';
import { isRewardCategory } from '@/lib/types';
import { DATA_TIMEOUT_MS, withTimeout } from '@/lib/utils/async';

/**
 * A resident's own report, in full.
 *
 * Everything the app knows about a fault — the council reference, the date the
 * City is supposed to be done by, the day it was chased, the day it went to the
 * councillor — already existed in this codebase. It was only ever rendered
 * inside the committee panel. This page is where the person who actually stood
 * in the road and took the photo can see it.
 */

function fmt(ms: number): string {
  return new Date(ms).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const STATUS_COPY: Record<string, { label: string; bg: string; text: string }> = {
  within_sla: { label: 'With the City', bg: '#DBEAFE', text: '#1D4ED8' },
  breached: { label: 'The City is late', bg: '#FEF3C7', text: '#92400E' },
  escalated: { label: 'With the councillor', bg: '#FFE4E6', text: '#9F1239' },
  resolved: { label: 'Finished', bg: '#D1FAE5', text: '#065F46' },
};

export default function ReportDetailPage() {
  const params = useParams<{ id: string }>();
  const reportId = typeof params?.id === 'string' ? params.id : '';
  const router = useRouter();
  const { user, loading: authLoading, isStaff } = useAuth();

  const [report, setReport] = useState<LifecycleReport | null>(null);
  const [events, setEvents] = useState<ReportEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setError(null);
    try {
      const found = await withTimeout(getReport(reportId), DATA_TIMEOUT_MS);
      setReport(found);
      if (found) {
        try {
          setEvents(await withTimeout(getReportEvents(reportId), DATA_TIMEOUT_MS));
        } catch {
          // The timeline is the nice-to-have; the report itself still renders.
          setEvents([]);
        }
      }
    } catch {
      setError('We could not load this report. Check your signal and try again.');
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    if (!authLoading && !user) router.push('/auth/login');
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user, load]);

  if (authLoading) return <LoadingScreen />;
  if (!user) return null;

  if (loading) return <LoadingScreen message="Loading your report…" />;

  if (error || !report) {
    return (
      <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
        <AppHeader title="Report" showBack backHref="/profile" />
        <main className="max-w-lg mx-auto px-4 py-10 text-center">
          <div className="text-4xl mb-3">🤷</div>
          <p className="font-bold text-gray-900">{error ? 'Could not load it' : 'Not found'}</p>
          <p className="text-sm text-gray-500 mt-1">
            {error ?? 'This report does not exist, or it has been removed.'}
          </p>
          {error && (
            <button
              onClick={load}
              className="mt-4 px-4 py-2.5 rounded-xl text-white text-sm font-bold"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Try again
            </button>
          )}
        </main>
      </div>
    );
  }

  const mine = report.userId === user.uid;
  if (!mine && !isStaff) {
    return (
      <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
        <AppHeader title="Report" showBack backHref="/" />
        <main className="max-w-lg mx-auto px-4 py-10 text-center">
          <div className="text-4xl mb-3">🔒</div>
          <p className="font-bold text-gray-900">This is somebody else&apos;s report</p>
          <p className="text-sm text-gray-500 mt-1">
            Reports show a street address, so only the resident who logged it and the committee can
            open it. The suburb-wide numbers are public on the{' '}
            <Link href="/scoreboard" className="underline" style={{ color: 'var(--primary)' }}>
              Scoreboard
            </Link>
            .
          </p>
        </main>
      </div>
    );
  }

  const authority = getAuthorityForCategory(report.category);
  const reward = isRewardCategory(report.category);
  const status = escalationStatus(report);
  const statusCopy = STATUS_COPY[status] ?? STATUS_COPY.within_sla;
  const reference = report.councilReference ?? report.jraSubmission?.referenceNumber;

  const summary = {
    id: report.id,
    title: report.title,
    description: report.description,
    category: report.category,
    location: report.location,
    photos: report.photos,
    createdAt: report.createdAt,
    // Reporter details only when the person reading this IS the reporter.
    // A committee member opening somebody else's fault must not have their own
    // name and number pasted into the ticket as the person who reported it.
    ...(mine
      ? {
          reporterName: user.name,
          reporterCell: user.cell ?? user.phone,
          wardNumber: DEFAULT_WARD_NUMBER,
        }
      : {}),
    councilReference: reference,
  };

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Your report" showBack backHref="/profile" />

      <main className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-4 space-y-4">
        {/* ── Headline ─────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                {categoryLabel(report.category)}
              </p>
              <h1 className="text-lg font-extrabold text-gray-900 leading-tight mt-0.5 break-words">
                {report.title}
              </h1>
              <p className="text-xs text-gray-400 mt-1">Logged {fmt(report.createdAt)}</p>
            </div>
            <span
              className="text-xs font-bold px-2.5 py-1 rounded-full flex-shrink-0"
              style={{ backgroundColor: statusCopy.bg, color: statusCopy.text }}
            >
              {statusCopy.label}
            </span>
          </div>

          {report.description && (
            <p className="text-sm text-gray-600 leading-relaxed mt-3 break-words">
              {report.description}
            </p>
          )}

          {reference && (
            <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                {authority.shortName} reference
              </p>
              <p className="font-mono text-sm text-gray-900 break-all">{reference}</p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Quote this number if you phone them yourself.
              </p>
            </div>
          )}
        </div>

        {/* ── Photos ───────────────────────────────────────────────────── */}
        {report.photos?.length > 0 && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
            <h2 className="font-bold text-gray-900 mb-3 text-sm">What you photographed</h2>
            <div className={report.photos.length === 1 ? '' : 'grid grid-cols-2 gap-2'}>
              {report.photos.map((url, i) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`Photo ${i + 1} of the ${categoryLabel(report.category).toLowerCase()}`}
                    className="w-full rounded-xl object-cover"
                    style={{ maxHeight: report.photos.length === 1 ? 320 : 160 }}
                  />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* ── Where ────────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
          <h2 className="font-bold text-gray-900 text-sm">Where it is</h2>
          <StaticLocationMap lat={report.location.lat} lng={report.location.lng} />
          <p className="text-sm text-gray-700">{report.location.address}</p>
          <a
            href={`https://www.google.com/maps?q=${report.location.lat},${report.location.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-bold"
            style={{ color: 'var(--primary)' }}
          >
            Open in Google Maps ↗
          </a>
        </div>

        {/* ── Who is responsible and how long they get ─────────────────── */}
        {!reward && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div
              className="px-4 py-3 flex items-center gap-3"
              style={{ backgroundColor: authority.color + '22' }}
            >
              <span className="text-2xl">{authority.icon}</span>
              <div className="min-w-0">
                <p className="font-extrabold text-gray-900 text-sm">{authority.name}</p>
                <p className="text-xs text-gray-500">
                  Supposed to deal with this within{' '}
                  {slaWindowLabel(report.category, report.severity)}
                </p>
              </div>
            </div>
            <div className="p-4 space-y-2">
              {report.slaDueAt && !isFinished(report) && (
                <p className="text-sm text-gray-700">
                  Their time runs out on <strong>{fmt(report.slaDueAt)}</strong>. If nothing has
                  happened by then the app chases them, and after that it hands the fault to the
                  ward councillor — with the dates.
                </p>
              )}
              <div className="flex gap-2 pt-1">
                {authority.phone && (
                  <a
                    href={buildDialerLink(authority)}
                    className="flex-1 text-center text-white font-bold py-3 rounded-xl text-sm"
                    style={{ backgroundColor: authority.color }}
                  >
                    📞 Phone them
                  </a>
                )}
                {authority.method === 'email' && authority.email && (
                  <a
                    href={buildMailtoLink(summary, authority)}
                    className="flex-1 text-center border font-bold py-3 rounded-xl text-sm"
                    style={{ borderColor: authority.color, color: authority.color }}
                  >
                    📧 Email them
                  </a>
                )}
              </div>
              {authority.portalUrl && (
                <a
                  href={authority.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-center text-xs text-gray-500 underline pt-1"
                >
                  {authority.portalLabel ?? 'Their self-service portal'} ↗
                </a>
              )}
            </div>
          </div>
        )}

        {/* ── Share it on ──────────────────────────────────────────────
            Placed after the agency actions and before the timeline, because
            it is the same kind of thing: something you can do about the fault
            right now. Rewards are excluded — there is no ticket to share. */}
        {!reward && (
          <div className="shadow-sm border border-gray-100 rounded-2xl overflow-hidden">
            <ShareTicket report={summary} />
          </div>
        )}

        {/* ── The timeline ─────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
          <h2 className="font-bold text-gray-900 text-sm mb-1">What has happened</h2>
          <p className="text-xs text-gray-400 mb-4">
            Every step below is a dated record. If there is a gap, the gap is real.
          </p>
          <ReportTimeline report={report} events={events} />
        </div>

        {/* ── Committee note ───────────────────────────────────────────── */}
        {report.committeeNote && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
            <h2 className="font-bold text-gray-900 text-sm">Note from the committee</h2>
            <p className="text-sm text-gray-600 leading-relaxed mt-1 break-words">
              {report.committeeNote}
            </p>
            {report.committeeNoteAt && (
              <p className="text-[11px] text-gray-400 mt-1">{fmt(report.committeeNoteAt)}</p>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <Link
            href="/profile"
            className="flex-1 text-center border border-gray-200 bg-white text-gray-700 font-bold py-3 rounded-xl text-sm"
          >
            My reports
          </Link>
          <Link
            href="/scoreboard"
            className="flex-1 text-center border border-gray-200 bg-white text-gray-700 font-bold py-3 rounded-xl text-sm"
          >
            Suburb Scoreboard
          </Link>
        </div>
      </main>
    </div>
  );
}
