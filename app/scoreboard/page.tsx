import type { Metadata } from 'next';
import Link from 'next/link';
import { restGetDoc } from '@/lib/server/firestoreRest';
import { MIN_SAMPLE_FOR_AVERAGE, type ScoreboardStats } from '@/lib/types/reports';
import { WARD, WARD_LABEL } from '@/lib/data/wardConfig';
import StatTile from '@/components/scoreboard/StatTile';
import ShareBar from '@/components/scoreboard/ShareBar';
import CategoryBreakdown from '@/components/scoreboard/CategoryBreakdown';
import MonthlyTrend from '@/components/scoreboard/MonthlyTrend';
import AgencyPerformance from '@/components/scoreboard/AgencyPerformance';
import { PUBLIC_STATS_PATH, STALE_AFTER_MS } from './_lib/publish';
import { parseScoreboardStats } from './_lib/parse';

/**
 * The public Scoreboard.
 *
 * No sign-in. A server component, so it loads on a weak connection and link
 * previews work. Every figure comes from one document, `publicStats/scoreboard`,
 * which is counted from real `reports` documents by the committee panel and by
 * the daily sweep — see `app/scoreboard/_lib/aggregate.ts`.
 *
 * The rules this page keeps, because residents will send it to other suburbs
 * and to journalists:
 *
 *  - If there are three reports, it says three.
 *  - Sample sizes are printed next to every statistic.
 *  - A median is withheld below five data points, and the page says why.
 *  - "Fixed" means a human confirmed the repair. A council reference number is
 *    counted separately, and labelled as what it is: paperwork.
 *  - Nothing is modelled, seeded or illustrative. If the figures have not been
 *    published yet, the page says that instead of showing a demo.
 */

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ?? '';
const PAGE_URL = SITE_URL ? `${SITE_URL}/scoreboard` : '';

/** Below this, counts are real but far too thin to characterise the City. */
const EARLY_DAYS_BELOW = 10;

/**
 * The share card. A relative path works in most crawlers via `metadataBase`,
 * but WhatsApp — which is how anything actually travels in this suburb — wants
 * an absolute URL, so it is absolute whenever NEXT_PUBLIC_SITE_URL is set.
 *
 * Deliberately carries no numbers. A share card with a figure baked in goes
 * stale the moment the next pothole is fixed, and a stale figure on a page
 * whose whole claim is "real numbers" is the one thing that would discredit it.
 */
const OG_IMAGE = SITE_URL ? `${SITE_URL}/og-scoreboard.png` : '/og-scoreboard.png';
const OG_ALT = 'SX7RA Service Scoreboard \u2014 what the City actually fixed in Sundowner Ext 7, Ward 134';

const TITLE = `${WARD.suburb} Service Scoreboard — what the City actually fixed`;
const DESCRIPTION = `Every fault residents of ${WARD.suburb} (${WARD_LABEL}) logged, what was sent to the City of Johannesburg, how long it took, and how many had to be chased to the ward councillor. Real numbers from real reports, sample sizes shown.`;

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: PAGE_URL ? { canonical: PAGE_URL } : undefined,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
    siteName: 'SX7RA',
    locale: 'en_ZA',
    ...(PAGE_URL ? { url: PAGE_URL } : {}),
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: OG_ALT }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  robots: { index: true, follow: true },
};

/** Figures are refreshed on the hour-ish; the page itself is cheap to re-render. */
export const revalidate = 900;

function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function fmtDateTime(ms: number): string {
  return `${fmtDate(ms)} at ${new Date(ms).toLocaleTimeString('en-ZA', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

interface Loaded {
  stats: ScoreboardStats | null;
  /** True only when something is actually broken, as opposed to nothing published. */
  failed: boolean;
  /** Whole days since the figures were worked out; null when nothing is published. */
  ageDays: number | null;
}

async function loadStats(): Promise<Loaded> {
  // No ID token: this document is world-readable on purpose, and the page has
  // no user. A failed read must never be rendered as a zero.
  const result = await restGetDoc(PUBLIC_STATS_PATH, undefined, { revalidate: 900 });

  // 'denied' means the figures are not public: either nothing has been
  // published or the rule allowing the world to read them is not deployed yet.
  // Either way, from a reader's point of view there is nothing to show — and
  // that is a different sentence from "something is broken".
  if (!result.ok) {
    return { stats: null, failed: result.reason !== 'denied', ageDays: null };
  }

  const stats = parseScoreboardStats(result.data);
  return {
    stats,
    failed: false,
    ageDays: stats ? Math.round((Date.now() - stats.generatedAt) / 86_400_000) : null,
  };
}

export default async function ScoreboardPage() {
  const { stats, failed, ageDays } = await loadStats();
  const published = stats !== null && stats.sampleSize > 0;

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <header className="px-4 lg:px-8 pt-8 pb-6 max-w-lg lg:max-w-4xl mx-auto">
        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'var(--primary)' }}>
          {WARD.suburb} · {WARD_LABEL}
        </p>
        <h1 className="text-2xl lg:text-4xl font-extrabold text-gray-900 leading-tight mt-1">
          Service Scoreboard
        </h1>
        <p className="text-sm text-gray-600 leading-relaxed mt-2">
          What residents reported, what the City did about it, and how long it took. Counted from
          real reports — not estimates, not a demo.
        </p>
        <div className="mt-4">
          <ShareBar url={PAGE_URL} title={TITLE} />
        </div>
      </header>

      <main className="max-w-lg lg:max-w-4xl mx-auto px-4 lg:px-8 space-y-6">
        {/* ── Nothing published yet ──────────────────────────────────────── */}
        {!published && (
          <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
            <div className="text-3xl mb-2">📭</div>
            <h2 className="font-extrabold text-gray-900">
              {failed ? 'The figures are not loading right now' : 'Not enough data yet'}
            </h2>
            <p className="text-sm text-gray-600 leading-relaxed mt-1">
              {failed
                ? 'We could not read the published figures. Rather than show you a number we are not sure of, this page shows nothing. Please try again later.'
                : stats === null
                  ? 'No figures have been published yet. As soon as residents have logged faults and the committee has worked through them, the real counts appear here.'
                  : 'No fault reports have been logged yet, so there is nothing to count. This page will fill itself in — it has no demo mode and no sample data.'}
            </p>
            <Link
              href="/report"
              className="inline-block mt-4 px-4 py-2.5 rounded-xl text-white text-sm font-bold"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Log the first fault
            </Link>
          </section>
        )}

        {published && stats && (
          <>
            {/* ── Early days warning ───────────────────────────────────── */}
            {stats.sampleSize < EARLY_DAYS_BELOW && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm text-amber-900 leading-relaxed">
                  <strong>Early days.</strong> These are all {stats.sampleSize} fault
                  {stats.sampleSize === 1 ? '' : 's'} logged so far. That is a real count but far too
                  small to judge the City by — read it as a start, not as a verdict.
                </p>
              </section>
            )}

            {/* ── Headline numbers ─────────────────────────────────────── */}
            <section>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatTile value={stats.totals.logged} label="Faults logged by residents" />
                <StatTile
                  value={stats.totals.sentToAgency}
                  label="Sent to the City"
                  outOf={`of ${stats.totals.logged} logged`}
                />
                <StatTile
                  value={stats.totals.resolved}
                  label="Confirmed fixed"
                  outOf={`of ${stats.totals.logged} logged`}
                  tone="good"
                />
                <StatTile
                  value={stats.totals.escalated}
                  label="Chased to the ward councillor"
                  outOf={`of ${stats.totals.logged} logged`}
                  tone={stats.totals.escalated > 0 ? 'bad' : 'normal'}
                />
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
                <StatTile
                  value={stats.medianDaysToResolve}
                  label="Typical days to fix"
                  outOf={
                    stats.medianDaysToResolve === null
                      ? stats.resolvedSample === 0
                        ? 'nothing confirmed fixed yet'
                        : `only ${stats.resolvedSample} fixed — too few to say`
                      : `middle value of ${stats.resolvedSample} fixed`
                  }
                />
                <StatTile
                  value={stats.totals.openNow}
                  label="Still open today"
                  note={`${stats.totals.openAndOverdue} of these are already past the time the City is supposed to take.`}
                  tone="muted"
                />
                <StatTile
                  value={stats.totals.withReference}
                  label="Have a City reference number"
                  note="A reference means the City wrote it down. It does not mean anyone fixed it."
                  tone="muted"
                />
                <StatTile
                  value={stats.totals.openAndOverdue}
                  label="Open and past their deadline"
                  tone={stats.totals.openAndOverdue > 0 ? 'bad' : 'good'}
                />
              </div>

              <p className="text-[11px] text-gray-400 mt-3 leading-snug">
                Counted from {stats.sampleSize} fault report{stats.sampleSize === 1 ? '' : 's'}
                {stats.firstReportAt ? ` logged since ${fmtDate(stats.firstReportAt)}` : ''}. Figures
                worked out {fmtDateTime(stats.generatedAt)}.
                {ageDays !== null && ageDays * 86_400_000 > STALE_AFTER_MS && (
                  <>
                    {' '}
                    <strong>
                      These figures have not been refreshed in {ageDays} days
                    </strong>{' '}
                    — treat them as out of date.
                  </>
                )}
              </p>
            </section>

            {/* ── By kind of fault ─────────────────────────────────────── */}
            <section>
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
                By kind of fault
              </h2>
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <CategoryBreakdown rows={stats.byCategory} />
              </div>
            </section>

            {/* ── Month by month ───────────────────────────────────────── */}
            <section>
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
                Month by month
              </h2>
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <MonthlyTrend rows={stats.byMonth} />
              </div>
            </section>

            {/* ── The agencies ─────────────────────────────────────────── */}
            <section>
              <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
                The agencies, against their own standards
              </h2>
              <AgencyPerformance rows={stats.byAgency} />
            </section>
          </>
        )}

        {/* ── How these numbers are made ─────────────────────────────── */}
        <section>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            How these numbers are made
          </h2>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2.5">
            <p className="text-sm text-gray-600 leading-relaxed">
              Every figure is a count of fault reports logged by residents in this app. There is no
              sample data on this page and no modelling: if three faults were logged, it says three.
            </p>
            <p className="text-sm text-gray-600 leading-relaxed">
              <strong>&ldquo;Confirmed fixed&rdquo;</strong> means somebody from the committee saw the
              repair and recorded it. A reference number from the City is counted on its own line,
              because a reference is paperwork, not a repair.
            </p>
            <p className="text-sm text-gray-600 leading-relaxed">
              <strong>&ldquo;Typical days to fix&rdquo;</strong> is the middle value (the median), not
              an average, so one fault that took a year cannot flatter or ruin the figure. It is left
              out entirely wherever fewer than {MIN_SAMPLE_FOR_AVERAGE} faults have been fixed.
            </p>
            <p className="text-sm text-gray-600 leading-relaxed">
              <strong>The time each agency gets</strong> is the service standard for that kind of
              fault, as used by this app when it decides whether to chase the City. It is not a
              target this association invented for them.
            </p>
            <p className="text-sm text-gray-600 leading-relaxed">
              What this page cannot show: faults residents reported straight to the City without
              using the app, and repairs nobody told us about. Both would make the City look better
              than these figures do.
            </p>
            {WARD.publicContactEmail ? (
              <p className="text-sm text-gray-600 leading-relaxed">
                Questions about any number here?{' '}
                <a
                  href={`mailto:${WARD.publicContactEmail}`}
                  className="underline"
                  style={{ color: 'var(--primary)' }}
                >
                  {WARD.publicContactEmail}
                </a>
              </p>
            ) : (
              <p className="text-xs text-gray-400 leading-relaxed">
                A contact address for questions about these figures has not been set up yet.
              </p>
            )}
          </div>
        </section>

        {/* ── Join in ────────────────────────────────────────────────── */}
        <section className="rounded-2xl p-5 text-center" style={{ backgroundColor: 'var(--primary-bg)' }}>
          <h2 className="font-extrabold text-gray-900">Live in {WARD.suburb}?</h2>
          <p className="text-sm text-gray-600 leading-relaxed mt-1">
            Log a fault once and you can see exactly where it is — the reference number, the date the
            City is supposed to be done by, and the day it was handed to the councillor.
          </p>
          <Link
            href="/report"
            className="inline-block mt-3 px-5 py-3 rounded-xl text-white text-sm font-bold"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            Report something
          </Link>
          <p className="mt-3 text-[11px] text-gray-500">
            <Link href="/ward" className="underline">
              Ward {WARD.wardNumber} and your councillor
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
