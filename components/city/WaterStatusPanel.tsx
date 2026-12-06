'use client';

/**
 * The water panel on the City screen.
 *
 * Built because the app had no water answer at all: every other utility had a
 * live source and water had a committee member typing a notice by hand. There
 * are now two sources, and the whole design of this panel is about not letting
 * a reader mistake one for the other.
 *
 *   1. "Right now" — neighbours' outage reports, via EskomSePush. Live, local,
 *      and weak evidence in the negative direction: no reports means nobody
 *      pressed the button, not that the water is on.
 *   2. "From Johannesburg Water" — their published notices. Authoritative and
 *      often days old, and for most posts the app can only hand over the link,
 *      because the utility publishes its daily bulletins as photographs.
 *
 * ── Why neighbours' chat messages are not shown ─────────────────────────────
 * The reports endpoint also returns free-text comments from EskomSePush users.
 * They are deliberately dropped. This app blocks a resident from describing a
 * person by race before the post is written (lib/services/moderation), and
 * piping unmoderated text from another platform straight onto the City screen
 * would walk around that on day one. The counts are data; the comments are
 * somebody else's unmoderated feed.
 */

import { Card, Chip, relativeTime } from '@/components/ui';
import { ExternalLinkIcon, RefreshIcon } from '@/components/icons';
import type { CommunityReportsView, WaterNotice, WaterNoticesView } from '@/lib/types/city';
import {
  noticeAgeWords,
  noticeKindLabel,
  relevanceLabel,
  reportsHeadline,
  waterToneColour,
} from './waterFormat';
import type { ChipTone } from '@/components/ui';

interface Props {
  reports: CommunityReportsView | null;
  notices: WaterNoticesView | null;
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
  now: number;
}

/** Relevance drives the chip colour: ours is loud, elsewhere is quiet. */
function relevanceTone(notice: WaterNotice): ChipTone {
  switch (notice.relevance) {
    case 'local':
      return 'critical';
    case 'city-wide':
      return 'warn';
    case 'unknown':
      return 'neutral';
    default:
      return 'neutral';
  }
}

/**
 * The 48-hour trend, as bars.
 *
 * ESP returns half-hour buckets of "off" and "on" presses. One bar per bucket,
 * height from the "off" count, so a building outage shows as a rising edge
 * before anyone has posted a notice about it. Flat and empty is the normal
 * state and looks like it.
 */
function ReportTrend({ buckets }: { buckets: CommunityReportsView['buckets'] }) {
  // Oldest on the left, which is how every other chart in the world reads.
  const ordered = [...buckets].sort((a, b) => a.start - b.start).slice(-24);
  const anyReports = ordered.some((b) => b.off > 0);

  // ESP returns a bucket only for half-hours it has data for, so a quiet area
  // comes back with two or three. Two flat grey bars across the full width
  // read as a divider rule, not a chart — worse than nothing, because it looks
  // like a broken element. Draw it only when there is a shape to see.
  if (ordered.length < 6 && !anyReports) return null;

  const peak = Math.max(1, ...ordered.map((b) => b.off));

  return (
    <div className="mt-3">
      <p
        className="font-bold uppercase mb-1.5"
        style={{
          color: 'var(--text-muted)',
          fontSize: '10px',
          letterSpacing: 'var(--tracking-eyebrow)',
        }}
      >
        Reports of water off · last {ordered.length} half-hours
      </p>
      <div className="flex items-end gap-0.5 h-8" aria-hidden="true">
        {ordered.map((bucket) => {
          const height = bucket.off === 0 ? 2 : Math.max(4, (bucket.off / peak) * 32);
          return (
            <div
              key={bucket.start}
              className="flex-1 rounded-sm"
              style={{
                height: `${height}px`,
                backgroundColor:
                  bucket.off === 0 ? 'var(--sx-gray-200, #E5E7EB)' : 'var(--primary)',
              }}
            />
          );
        })}
      </div>
      <p
        className="mt-1"
        style={{ color: 'var(--text-muted)', fontSize: '10px' }}
      >
        {anyReports
          ? `Busiest half-hour: ${peak} ${peak === 1 ? 'report' : 'reports'}.`
          : 'No reports in this window.'}
      </p>
    </div>
  );
}

function NoticeRow({ notice, now }: { notice: WaterNotice; now: number }) {
  return (
    <a
      href={notice.url}
      target="_blank"
      rel="noopener noreferrer"
      className="block rounded-tile border border-hairline px-3 py-2.5"
      style={{ backgroundColor: 'var(--surface-card)' }}
    >
      <div className="flex items-center gap-1.5 flex-wrap mb-1">
        <Chip tone={relevanceTone(notice)}>{relevanceLabel(notice.relevance)}</Chip>
        <Chip tone="neutral">{noticeKindLabel(notice.kind)}</Chip>
      </div>
      <p
        className="font-bold leading-snug"
        style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
      >
        {notice.title}
      </p>
      {notice.hasDetail ? (
        <p
          className="mt-1 leading-snug"
          style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
        >
          {notice.summary}
        </p>
      ) : (
        <p
          className="mt-1 leading-snug"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
        >
          Johannesburg Water published this one as a picture, so the list of
          affected areas is only readable on their page.
        </p>
      )}
      <p
        className="mt-1 flex items-center gap-1"
        style={{ color: 'var(--text-muted)', fontSize: '10px' }}
      >
        {relativeTime(notice.publishedAt, now)}
        {notice.matchedAreas.length > 0 && ` · names ${notice.matchedAreas.join(', ')}`}
        <ExternalLinkIcon className="w-3 h-3" aria-hidden="true" />
      </p>
    </a>
  );
}

export default function WaterStatusPanel({
  reports,
  notices,
  loading,
  failed,
  onRefresh,
  now,
}: Props) {
  if (loading && !reports && !notices) {
    return (
      <Card>
        <div
          className="h-5 w-48 rounded animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
        <div
          className="h-3 w-64 rounded mt-2 animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
      </Card>
    );
  }

  const headline = reportsHeadline(failed ? null : reports);

  return (
    <div className="space-y-3">
      {/* ── 1. Right now ─────────────────────────────────────────────────── */}
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p
              className="font-bold uppercase"
              style={{
                color: 'var(--text-muted)',
                fontSize: 'var(--text-2xs)',
                letterSpacing: 'var(--tracking-eyebrow)',
              }}
            >
              Right now · from neighbours
            </p>
            <p
              className="font-extrabold leading-tight mt-1"
              style={{ color: 'var(--text-strong)', fontSize: 'var(--text-lg)' }}
            >
              {headline.text}
            </p>
            <p
              className="mt-1 leading-snug"
              style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
            >
              {headline.detail}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <span
              aria-hidden="true"
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: waterToneColour(headline.tone) }}
            />
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Check again"
              className="p-1.5 rounded-full"
              style={{ color: 'var(--text-muted)' }}
            >
              <RefreshIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {reports && reports.status === 'ok' && (
          <ReportTrend buckets={reports.buckets} />
        )}

        <p
          className="mt-3 pt-2.5 border-t border-hairline leading-snug"
          style={{ color: 'var(--text-muted)', fontSize: '10px' }}
        >
          Counted from neighbours reporting an outage in the EskomSePush app for
          this area — the fastest warning available, and not an official
          confirmation. If your water is off, report it so the committee can
          log a reference number.
        </p>
      </Card>

      {/* ── 2. The utility's own notices ─────────────────────────────────── */}
      <Card>
        <div className="flex items-start justify-between gap-3 mb-2.5">
          <p
            className="font-bold uppercase"
            style={{
              color: 'var(--text-muted)',
              fontSize: 'var(--text-2xs)',
              letterSpacing: 'var(--tracking-eyebrow)',
            }}
          >
            From Johannesburg Water
          </p>
          {notices && (
            <p
              className="flex-shrink-0"
              style={{ color: 'var(--text-muted)', fontSize: '10px' }}
            >
              {noticeAgeWords(notices.newestAt, now)}
            </p>
          )}
        </div>

        {!notices || notices.status === 'problem' || notices.notices.length === 0 ? (
          <p
            className="leading-snug"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
          >
            Could not read Johannesburg Water&rsquo;s notices just now. Their own
            page is still the place to look.
          </p>
        ) : (
          <div className="space-y-2">
            {notices.notices.map((notice) => (
              <NoticeRow key={notice.id} notice={notice} now={now} />
            ))}
          </div>
        )}

        <a
          href={notices?.sourceUrl ?? 'https://www.johannesburgwater.co.za/'}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex items-center justify-center gap-1.5 min-h-tap rounded-tile border border-hairline font-bold"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-xs)' }}
        >
          Open johannesburgwater.co.za
          <ExternalLinkIcon className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </Card>
    </div>
  );
}
