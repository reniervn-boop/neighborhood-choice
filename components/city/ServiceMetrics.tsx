'use client';

/**
 * The ward as a service, measured the way you would measure any other.
 *
 * Built for a reader who manages services for a living: availability, MTTR,
 * MTBF, a percentile view of restoration, a Pareto of where the faults sit,
 * and how fast the councillor answers. All of it from
 * lib/data/serviceMetrics.ts, which is computed from the association's own
 * logbook and the ward group — not estimated, not modelled.
 *
 * ── What this page is for ───────────────────────────────────────────────────
 * Holding a councillor to account needs numbers he cannot argue with and a
 * fair reading of them. Two of the figures here are in his favour (response
 * time, falling MTTR) and two are not (falling MTBF, the SLA tail). Presenting
 * only the damning half is how a committee loses a councillor's cooperation in
 * one meeting, so the good news is given the same weight as the bad.
 */

import { SERVICE_METRICS } from '@/lib/data/serviceMetrics';

const M = SERVICE_METRICS;
const AMBER = '#F59E0B';
const GREEN = '#059669';
const RED = '#DC2626';
const BLUE = '#3B82F6';

function Card({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
      <h3 className="font-extrabold text-gray-900 text-sm">{title}</h3>
      {note && <p className="text-xs text-gray-500 mt-0.5 mb-3 leading-relaxed">{note}</p>}
      {!note && <div className="mb-3" />}
      {children}
    </div>
  );
}

/** A small sparkline-ish bar row with the value printed. */
function Trend({
  rows,
  value,
  format,
  colour,
  goodWhenLower,
}: {
  rows: typeof M.years;
  value: (y: (typeof M.years)[number]) => number;
  format: (n: number) => string;
  colour: string;
  goodWhenLower: boolean;
}) {
  const vals = rows.map(value);
  const max = Math.max(...vals);
  const first = vals[0];
  const last = vals[vals.length - 1];
  const better = goodWhenLower ? last < first : last > first;

  return (
    <div>
      <div className="flex items-end gap-1.5" style={{ height: 70 }}>
        {rows.map((y, i) => (
          <div key={y.year} className="flex-1 flex flex-col justify-end items-center h-full">
            <span className="text-[9px] font-semibold text-gray-600 mb-0.5">{format(vals[i])}</span>
            <div
              className="w-full rounded-t"
              style={{ height: `${(vals[i] / max) * 100}%`, backgroundColor: colour, minHeight: 2 }}
            />
            <span className="text-[9px] text-gray-400 mt-0.5">{String(y.year).slice(2)}</span>
          </div>
        ))}
      </div>
      <p
        className="text-[11px] font-semibold mt-1.5"
        style={{ color: better ? GREEN : RED }}
      >
        {better ? '▼ improving' : '▲ getting worse'} — {format(first)} in {rows[0].year} to{' '}
        {format(last)} in {rows[rows.length - 1].year}
      </p>
    </div>
  );
}

export default function ServiceMetrics() {
  const latest = M.years[M.years.length - 1];
  const sla = M.sla;
  const c = M.councillor;
  const refPct = Math.round((M.escalations.withRef / M.escalations.total) * 100);

  const slaRows = [
    { label: 'Restored within 4h', n: sla.n - sla.over4 },
    { label: 'Took over 4h', n: sla.over4 - sla.over8 },
    { label: 'Took over 8h', n: sla.over8 - sla.over24 },
    { label: 'Took over 24h', n: sla.over24 - sla.over48 },
    { label: 'Took over 48h', n: sla.over48 },
  ];

  return (
    <div className="space-y-3">
      {/* Scorecard */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-white rounded-xl border border-gray-100 p-3">
          <p className="text-2xl font-extrabold text-gray-900 leading-none">
            {latest.availability}%
          </p>
          <p className="text-[11px] font-semibold text-gray-500 mt-1">
            Power availability {latest.year}
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">{latest.hours}h lost</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-100 p-3">
          <p className="text-2xl font-extrabold leading-none" style={{ color: GREEN }}>
            {c.medianHours}h
          </p>
          <p className="text-[11px] font-semibold text-gray-500 mt-1">
            Councillor median reply
          </p>
          <p className="text-[10px] text-gray-400 mt-0.5">{c.within24h}% within a day</p>
        </div>
      </div>

      {/* The headline argument */}
      <Card
        title="The one chart for the next meeting"
        note="Repairs are getting faster. Faults are getting more frequent. Those are different people's problems and it is worth saying so out loud."
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] font-bold text-gray-700 mb-1">MTTR — time to restore</p>
            <Trend
              rows={M.years}
              value={(y) => y.mttr}
              format={(n) => `${n}h`}
              colour={GREEN}
              goodWhenLower
            />
          </div>
          <div>
            <p className="text-[11px] font-bold text-gray-700 mb-1">MTBF — time between</p>
            <Trend
              rows={M.years}
              value={(y) => y.mtbf}
              format={(n) => `${Math.round(n / 24)}d`}
              colour={AMBER}
              goodWhenLower={false}
            />
          </div>
        </div>
        <p className="text-[11px] text-gray-500 mt-3 leading-relaxed">
          City Power is repairing faster every year — that is real and worth acknowledging. But the
          gap between faults has collapsed from {Math.round(M.years[0].mtbf / 24)} days to{' '}
          {Math.round(latest.mtbf / 24)}. Faster repair of a network that breaks more often is
          managing a symptom. The question for the councillor is what is being done about the
          underlying infrastructure, not about response.
        </p>
      </Card>

      {/* Availability */}
      <Card
        title="Availability, year on year"
        note="Hours with power, as a percentage of the year. A single 9 is poor by any utility standard; four nines would be 53 minutes a year."
      >
        <div className="space-y-2">
          {M.years.map((y) => (
            <div key={y.year} className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-gray-700 w-9">{y.year}</span>
              <div className="flex-1 h-5 bg-gray-100 rounded overflow-hidden relative">
                <div
                  className="h-full"
                  style={{
                    width: `${((y.availability - 90) / 10) * 100}%`,
                    backgroundColor: y.availability >= 98 ? GREEN : y.availability >= 95 ? AMBER : RED,
                  }}
                />
              </div>
              <span className="text-[11px] font-bold text-gray-900 w-14 text-right">
                {y.availability}%
              </span>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-gray-400 mt-1.5">
          Scale starts at 90% so the differences are visible.
        </p>
      </Card>

      {/* SLA tail */}
      <Card
        title="How long restoration takes"
        note={`${sla.n} power cuts with a recorded restore time. The median is fine; the tail is what hurts.`}
      >
        <div className="space-y-1.5 mb-3">
          {slaRows.map((r, i) => (
            <div key={r.label} className="flex items-center gap-2">
              <span className="text-[11px] text-gray-600 w-28 flex-shrink-0">{r.label}</span>
              <div className="flex-1 h-4 bg-gray-50 rounded overflow-hidden">
                <div
                  className="h-full rounded"
                  style={{
                    width: `${(r.n / sla.n) * 100}%`,
                    backgroundColor: [GREEN, AMBER, '#EA580C', RED, '#7F1D1D'][i],
                  }}
                />
              </div>
              <span className="text-[11px] font-bold text-gray-900 w-7 text-right">{r.n}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2 pt-2 border-t border-gray-100">
          {[
            ['p50', sla.p50],
            ['p90', sla.p90],
            ['p95', sla.p95],
            ['worst', sla.max],
          ].map(([k, v]) => (
            <div key={String(k)} className="text-center">
              <p className="text-sm font-extrabold text-gray-900">{v}h</p>
              <p className="text-[10px] text-gray-400">{k}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
          Half are back inside {sla.p50} hours. One in ten runs past {sla.p90}. That spread is the
          argument: the average is not the resident&apos;s experience.
        </p>
      </Card>

      {/* Councillor */}
      <Card
        title="Councillor responsiveness"
        note="How quickly Moses or Devon answered a resident in the ward group, over six months."
      >
        <div className="space-y-1.5">
          {[
            ['Within 1 hour', c.within1h],
            ['Within 4 hours', c.within4h],
            ['Within 24 hours', c.within24h],
          ].map(([label, pct]) => (
            <div key={String(label)} className="flex items-center gap-2">
              <span className="text-[11px] text-gray-600 w-24 flex-shrink-0">{label}</span>
              <div className="flex-1 h-4 bg-gray-50 rounded overflow-hidden">
                <div
                  className="h-full rounded"
                  style={{ width: `${pct}%`, backgroundColor: GREEN }}
                />
              </div>
              <span className="text-[11px] font-bold text-gray-900 w-9 text-right">{pct}%</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
          Across {c.replies.toLocaleString()} exchanges, median {c.medianHours}h. That is good, and
          it is worth saying so before raising anything else. But it measures <strong>answering</strong>,
          not fixing — a reply inside an hour and a fault open for three days are both in this data.
        </p>
      </Card>

      {/* Pareto */}
      <Card
        title="Where to spend the attention"
        note={`The top five streets carry ${M.pareto[4].cumulative}% of all logged incidents. This is where a targeted fix would actually move the numbers.`}
      >
        <div className="space-y-1">
          {M.pareto.map((p, i) => (
            <div key={p.street} className="flex items-center gap-2">
              <span className="text-[10px] text-gray-400 w-4">{i + 1}</span>
              <span className="text-[11px] font-semibold text-gray-700 w-20 flex-shrink-0 truncate">
                {p.street}
              </span>
              <div className="flex-1 h-4 bg-gray-50 rounded overflow-hidden relative">
                <div
                  className="h-full rounded"
                  style={{
                    width: `${(p.incidents / M.pareto[0].incidents) * 100}%`,
                    backgroundColor: BLUE,
                  }}
                />
              </div>
              <span className="text-[11px] font-bold text-gray-900 w-6 text-right">
                {p.incidents}
              </span>
              <span className="text-[10px] text-gray-400 w-10 text-right">{p.cumulative}%</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Process quality */}
      <Card
        title="Our own paperwork"
        note="Not the City's performance — ours. An escalation without a reference number is one the City has no record of."
      >
        <div className="flex items-center gap-3">
          <div
            className="rounded-full flex items-center justify-center flex-shrink-0"
            style={{
              width: 64,
              height: 64,
              background: `conic-gradient(${GREEN} ${refPct}%, #E5E7EB ${refPct}%)`,
            }}
          >
            <div className="bg-white rounded-full flex items-center justify-center" style={{ width: 46, height: 46 }}>
              <span className="text-sm font-extrabold text-gray-900">{refPct}%</span>
            </div>
          </div>
          <p className="text-[11px] text-gray-600 leading-relaxed">
            {M.escalations.withRef} of {M.escalations.total} escalations carried a City reference.
            The other {M.escalations.total - M.escalations.withRef} cannot be chased, because as far
            as the City is concerned they were never logged. This is the one number on this page
            the association controls entirely.
          </p>
        </div>
      </Card>

      <p className="text-[11px] text-gray-400 leading-relaxed">
        Availability, MTTR, MTBF and the percentiles come from the association&apos;s outage logbook
        (2022&ndash;2026). Response times and the Pareto come from six months of the Ward 134 group.
        Water is excluded from availability and MTTR because the logbook records it in days, not
        hours.
      </p>
    </div>
  );
}
