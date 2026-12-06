'use client';

/**
 * What has actually been happening — six months of the ward's own WhatsApp
 * groups, counted.
 *
 * The committee has been running the suburb's faults through two WhatsApp
 * groups for a year. Everything needed to answer "is water worse than power?"
 * or "which street does the City keep failing?" was already written down, and
 * completely unusable, because it was 32,000 lines of chat scroll.
 *
 * This is that scroll, counted. See lib/services/outageHistoryService.ts for
 * what an "incident" is and — more importantly — what these timestamps do NOT
 * mean.
 */

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import AppHeader from '@/components/AppHeader';
import TrackerCharts from '@/components/city/TrackerCharts';
import ServiceMetrics from '@/components/city/ServiceMetrics';
import LoadingScreen from '@/components/LoadingScreen';
import { useAuth } from '@/lib/hooks/useAuth';
import {
  REPORTING_CAVEAT,
  byCategory,
  byMonth,
  fetchContacts,
  fetchEscalations,
  fetchIncidents,
  reportingHeatmap,
  worstStreets,
  type OutageContact,
  type OutageEscalation,
  type OutageIncident,
} from '@/lib/services/outageHistoryService';

const IncidentMap = dynamic(() => import('@/components/city/IncidentMap'), {
  ssr: false,
  loading: () => (
    <div className="h-72 rounded-xl bg-gray-100 flex items-center justify-center text-xs text-gray-400">
      Loading map…
    </div>
  ),
});

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CATEGORY_TONE: Record<string, string> = {
  Power: '#F59E0B',
  Water: '#3B82F6',
  Refuse: '#10B981',
  Roads: '#6B7280',
  Safety: '#DC2626',
  'Traffic signals': '#8B5CF6',
  Streetlights: '#EAB308',
  'Verges/Parks': '#84CC16',
};

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
      <h2 className="font-extrabold text-gray-900 text-sm">{title}</h2>
      {subtitle && <p className="text-xs text-gray-500 mt-0.5 mb-3 leading-relaxed">{subtitle}</p>}
      {!subtitle && <div className="mb-3" />}
      {children}
    </section>
  );
}

export default function OutageHistoryPage() {
  const router = useRouter();
  const { user, loading: authLoading, isSuperAdmin } = useAuth();

  const [incidents, setIncidents] = useState<OutageIncident[]>([]);
  const [escalations, setEscalations] = useState<OutageEscalation[]>([]);
  const [contacts, setContacts] = useState<Record<string, OutageContact>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [catFilter, setCatFilter] = useState<string | null>(null);

  const uid = user?.uid;

  /**
   * Whether the WhatsApp half has anything to show.
   *
   * Deliberately NOT `!error`. The fetch does not run at all until auth
   * resolves, so early on there is no error and no data — and a block gated on
   * `!error` rendered four zeros, which reads as "nothing ever happened in
   * this suburb" rather than "we have not loaded it". Presence of data is the
   * only honest test.
   */
  const hasChatData = incidents.length > 0 || escalations.length > 0;

  useEffect(() => {
    if (!authLoading && !user) router.replace('/auth/login');
  }, [authLoading, user, router]);

  useEffect(() => {
    // Wait for auth before touching Firestore.
    //
    // This used to fire on mount. useAuth has not resolved a user that early,
    // so the request went out unauthenticated, the rules correctly refused it
    // (`allow read: if isSignedIn()`), and the page settled into its "not
    // seeded yet" state — for a signed-in resident looking at data that was
    // sitting right there. The console said "Missing or insufficient
    // permissions" and the screen said the opposite, which is the worst kind
    // of wrong: a real failure wearing an explanation that fits.
    if (authLoading || !uid) return;

    let alive = true;
    (async () => {
      try {
        const [inc, esc] = await Promise.all([fetchIncidents(), fetchEscalations()]);
        if (!alive) return;
        setIncidents(inc);
        setEscalations(esc);
        // Only a super_admin gets numbers; for anyone else this resolves to {}.
        if (isSuperAdmin) setContacts(await fetchContacts());
      } catch (err) {
        console.error('[outage-history] load failed', err);
        if (alive) setError('Could not load the history. It may not have been seeded yet.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // Depend on the UID, never on the `user` object.
    //
    // useAuth hands back a fresh object on every render, so `user` in this
    // list re-ran the effect on every render, and the setLoading(true) it used
    // to start with re-rendered the page — a loop that never settled, which
    // the UI showed as a skeleton and then "This is taking longer than usual".
    // The uid is a string and changes only when the signed-in person does.
  }, [authLoading, uid, isSuperAdmin]);

  const stats = useMemo(() => byCategory(incidents), [incidents]);
  const shown = useMemo(
    () => (catFilter ? incidents.filter((i) => i.category === catFilter) : incidents),
    [incidents, catFilter],
  );
  const months = useMemo(
    () => byMonth(incidents, ['Power', 'Water', 'Refuse', 'Safety']),
    [incidents],
  );
  const heat = useMemo(
    () => reportingHeatmap(incidents, catFilter ? [catFilter] : ['Power', 'Water']),
    [incidents, catFilter],
  );
  const heatMax = useMemo(() => Math.max(1, ...heat.flat()), [heat]);
  const streets = useMemo(() => worstStreets(shown, 10), [shown]);
  const safety = useMemo(() => incidents.filter((i) => i.category === 'Safety'), [incidents]);

  const totals = useMemo(() => {
    const r = incidents.filter((i) => i.status === 'resolved').length;
    const o = incidents.filter((i) => i.status === 'ongoing').length;
    return { total: incidents.length, resolved: r, ongoing: o, unknown: incidents.length - r - o };
  }, [incidents]);

  if (authLoading || loading) return <LoadingScreen message="Counting six months of chat…" />;
  if (!user) return null;

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="What's been happening" showBack backHref="/city" />

      <div className="px-4 py-4 space-y-3">
        {/* ── Headline ─────────────────────────────────────────────────
            Chat-derived, so it is hidden entirely when that data has not
            been seeded. A row of zeros reads as "nothing happened", which is
            the opposite of "we have not loaded it". */}
        {hasChatData && (
        <div className="grid grid-cols-4 gap-2">
          {[
            { n: totals.total, label: 'Incidents', tone: '#111827' },
            { n: totals.resolved, label: 'Resolved', tone: '#059669' },
            { n: totals.ongoing, label: 'Still open', tone: '#DC2626' },
            { n: totals.unknown, label: 'No outcome', tone: '#9CA3AF' },
          ].map((s) => (
            <div key={s.label} className="bg-white rounded-xl border border-gray-100 p-2.5 text-center">
              <p className="text-xl font-extrabold leading-none" style={{ color: s.tone }}>
                {s.n}
              </p>
              <p className="text-[10px] font-semibold text-gray-500 mt-1">{s.label}</p>
            </div>
          ))}
        </div>
        )}
        {hasChatData && (
        <p className="text-[11px] text-gray-400 leading-relaxed">
          &ldquo;No outcome&rdquo; is the honest answer for {totals.unknown} of them: the thread
          simply stopped. Nobody said it was fixed and nobody said it wasn&apos;t.
        </p>
        )}

        {/* ── Service view ─────────────────────────────────────────────
            First on the page because it is the one a committee can act on:
            availability, MTTR, MTBF, the restoration tail and where the
            faults actually cluster. Everything below it is the evidence. */}
        <div className="pt-1">
          <h2 className="font-extrabold text-gray-900 text-sm mb-1">The ward as a service</h2>
          <p className="text-xs text-gray-500 mb-3 leading-relaxed">
            Availability, time-to-restore, time-between-faults, and how fast the councillor
            answers &mdash; measured the way you would measure any other service.
          </p>
          <ServiceMetrics />
        </div>

        {/* ── The logbook ──────────────────────────────────────────────
            Placed FIRST because it is the better evidence: the committee's
            own spreadsheet, with real clock times, against the chat analysis
            below which can only ever say when people complained. */}
        <div className="pt-1">
          <h2 className="font-extrabold text-gray-900 text-sm mb-1">The logbook, 2022&ndash;2026</h2>
          <p className="text-xs text-gray-500 mb-3 leading-relaxed">
            The association&apos;s own outage tracker. Real start and restore times, written down
            at the time &mdash; the strongest evidence on this page.
          </p>
          <TrackerCharts />
        </div>

        {!hasChatData ? (
          <div className="pt-3">
            <h2 className="font-extrabold text-gray-900 text-sm mb-1">From the WhatsApp groups</h2>
            <p className="text-xs text-gray-500 leading-relaxed">
              Not loaded yet. The chat analysis lives in Firestore and has to be seeded once with{' '}
              <code className="text-[11px]">scripts/seed-outage-history.mjs</code>. The logbook
              above does not depend on it and is complete.
            </p>
          </div>
        ) : (
         <>
        <div className="pt-3">
          <h2 className="font-extrabold text-gray-900 text-sm mb-1">From the WhatsApp groups</h2>
          <p className="text-xs text-gray-500 leading-relaxed">
            Six months of chat, counted. Weaker evidence than the logbook above &mdash; it records
            what people said, not what the meters did &mdash; but it covers streets, refuse,
            safety and the City&apos;s reference numbers, which the logbook does not.
          </p>
        </div>

        {/* ── Service management ───────────────────────────────────────── */}
        <Section
          title="Service management"
          subtitle="Tap a service to filter the map, streets and timing below."
        >
          <div className="space-y-1.5">
            {stats.map((s) => {
              const active = catFilter === s.category;
              const pct = Math.round((s.resolved / Math.max(1, s.incidents)) * 100);
              return (
                <button
                  key={s.category}
                  onClick={() => setCatFilter(active ? null : s.category)}
                  className="w-full text-left rounded-xl border px-3 py-2.5 transition-colors"
                  style={{
                    borderColor: active ? CATEGORY_TONE[s.category] ?? '#111' : '#E5E7EB',
                    backgroundColor: active ? '#F9FAFB' : 'white',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: CATEGORY_TONE[s.category] ?? '#9CA3AF' }}
                      />
                      <span className="font-bold text-sm text-gray-900 truncate">{s.category}</span>
                    </div>
                    <span className="text-sm font-extrabold text-gray-900">{s.incidents}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-gray-100 overflow-hidden flex">
                    <div style={{ width: `${(s.resolved / s.incidents) * 100}%`, backgroundColor: '#059669' }} />
                    <div style={{ width: `${(s.ongoing / s.incidents) * 100}%`, backgroundColor: '#DC2626' }} />
                  </div>
                  <p className="text-[11px] text-gray-500 mt-1">
                    {s.resolved} resolved ({pct}%) · {s.ongoing} still open · {s.voices} voices
                  </p>
                </button>
              );
            })}
          </div>
        </Section>

        {/* ── Map ──────────────────────────────────────────────────────── */}
        <Section
          title={`Where it happens${catFilter ? ` — ${catFilter}` : ''}`}
          subtitle={`${shown.filter((i) => i.located).length} of ${shown.length} incidents name a street we could place. The rest never said where.`}
        >
          <IncidentMap incidents={shown} tone={CATEGORY_TONE} />
        </Section>

        {/* ── Worst streets ────────────────────────────────────────────── */}
        <Section title="Streets that come up most">
          {streets.length === 0 ? (
            <p className="text-xs text-gray-400">No streets named for this filter.</p>
          ) : (
            <div className="space-y-1.5">
              {streets.map((s) => (
                <div key={s.street} className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-700 w-24 flex-shrink-0 truncate">
                    {s.street}
                  </span>
                  <div className="flex-1 h-4 bg-gray-100 rounded overflow-hidden">
                    <div
                      className="h-full rounded"
                      style={{
                        width: `${(s.incidents / streets[0].incidents) * 100}%`,
                        backgroundColor: 'var(--primary)',
                      }}
                    />
                  </div>
                  <span className="text-xs font-bold text-gray-900 w-7 text-right">{s.incidents}</span>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* ── Heatmap ──────────────────────────────────────────────────── */}
        <Section
          title={`When it gets reported${catFilter ? ` — ${catFilter}` : ' — power and water'}`}
          subtitle={REPORTING_CAVEAT}
        >
          <div className="overflow-x-auto">
            <div className="min-w-[320px]">
              <div className="flex gap-[2px] mb-1 pl-8">
                {[0, 6, 12, 18].map((h) => (
                  <span key={h} className="text-[9px] text-gray-400" style={{ width: '25%' }}>
                    {String(h).padStart(2, '0')}:00
                  </span>
                ))}
              </div>
              {heat.map((row, d) => (
                <div key={d} className="flex items-center gap-[2px] mb-[2px]">
                  <span className="text-[10px] text-gray-500 w-7 flex-shrink-0">{DAYS[d]}</span>
                  {row.map((n, h) => (
                    <div
                      key={h}
                      title={`${DAYS[d]} ${String(h).padStart(2, '0')}:00 — ${n} reported`}
                      className="flex-1 rounded-[2px]"
                      style={{
                        height: 14,
                        backgroundColor:
                          n === 0 ? '#F3F4F6' : `rgba(220, 38, 38, ${0.15 + 0.85 * (n / heatMax)})`,
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </Section>

        {/* ── Month trend ──────────────────────────────────────────────── */}
        <Section title="Month by month">
          <div className="space-y-2">
            {months.map((m) => {
              const max = Math.max(
                1,
                ...months.flatMap((x) => Object.values(x.counts)),
              );
              return (
                <div key={m.month}>
                  <p className="text-[11px] font-semibold text-gray-600 mb-0.5">{m.month}</p>
                  <div className="flex gap-1">
                    {Object.entries(m.counts).map(([cat, n]) => (
                      <div key={cat} className="flex-1" title={`${cat}: ${n}`}>
                        <div className="h-10 bg-gray-50 rounded flex items-end overflow-hidden">
                          <div
                            className="w-full rounded-t"
                            style={{
                              height: `${(n / max) * 100}%`,
                              backgroundColor: CATEGORY_TONE[cat],
                            }}
                          />
                        </div>
                        <p className="text-[9px] text-center text-gray-400 mt-0.5">{n}</p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="flex gap-3 pt-1">
              {['Power', 'Water', 'Refuse', 'Safety'].map((c) => (
                <span key={c} className="flex items-center gap-1 text-[10px] text-gray-500">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CATEGORY_TONE[c] }} />
                  {c}
                </span>
              ))}
            </div>
          </div>
        </Section>

        {/* ── Security ─────────────────────────────────────────────────── */}
        <Section
          title="Security incidents"
          subtitle={`${safety.length} raised in six months. These are what residents posted — not SAPS figures, and nothing here was verified by anybody.`}
        >
          {safety.length === 0 ? (
            <p className="text-xs text-gray-400">None recorded.</p>
          ) : (
            <div className="space-y-1.5">
              {safety.slice(0, 12).map((i) => (
                <div key={i.id} className="flex items-start gap-2 text-xs">
                  <span className="text-gray-400 w-16 flex-shrink-0">{i.start.slice(0, 10)}</span>
                  <span className="text-gray-700 flex-1">
                    {i.streets.length ? i.streets.join(', ') : 'Street not named'}
                    <span className="text-gray-400">
                      {' '}
                      · {i.voices} {i.voices === 1 ? 'person' : 'people'}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </Section>

        {/* ── Escalations ──────────────────────────────────────────────── */}
        <Section
          title="Formal escalations"
          subtitle={`${escalations.length} logged in the agreed format, ${escalations.filter((e) => e.refs.length).length} with a City reference.`}
        >
          <div className="space-y-2">
            {escalations.slice(0, 25).map((e) => {
              const c = contacts[e.id];
              return (
                <div key={e.id} className="border border-gray-100 rounded-xl p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-gray-900">{e.name ?? 'Name not given'}</p>
                    <span className="text-[10px] text-gray-400 flex-shrink-0">{e.ts.slice(0, 10)}</span>
                  </div>
                  {e.address && <p className="text-[11px] text-gray-600">{e.address}</p>}
                  {e.issue && <p className="text-[11px] text-gray-500 mt-0.5">{e.issue}</p>}
                  {e.refs.length > 0 && (
                    <p className="text-[11px] font-mono text-gray-700 mt-1">{e.refs.join(', ')}</p>
                  )}
                  {/* Numbers are a super_admin-only collection; for everyone
                      else `contacts` is empty and nothing renders. */}
                  {c?.phones?.length ? (
                    <p className="text-[11px] mt-1 font-semibold" style={{ color: 'var(--primary)' }}>
                      {c.phones.map((p) => (
                        <a key={p} href={`tel:${p.replace(/\s/g, '')}`} className="mr-2 underline">
                          {p}
                        </a>
                      ))}
                      <span className="text-gray-400 font-normal">· visible to you only</span>
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
          {escalations.length > 25 && (
            <p className="text-[11px] text-gray-400 mt-2">
              Showing the 25 most recent of {escalations.length}.
            </p>
          )}
        </Section>

         </>
        )}

        {hasChatData && (
        <p className="text-[11px] text-gray-400 leading-relaxed">
          Source: WhatsApp exports of the Ward 134 councillor group and the Sundowner X7 community
          chat, 6 June – 6 December 2026. Categories were matched on wording, so a message that
          never used a recognisable word is not counted. This undercounts; it does not invent.
        </p>
        )}
      </div>
    </div>
  );
}
