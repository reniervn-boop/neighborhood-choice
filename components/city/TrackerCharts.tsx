'use client';

/**
 * Five years of the committee's own outage logbook, drawn.
 *
 * Everything here is computed from lib/data/outageTracker.ts — the
 * association's spreadsheet, where somebody wrote down when the power went off
 * and when it came back. No chat inference, no estimates.
 *
 * The charts are plain SVG and CSS. The project has no charting library and
 * the build contract forbids adding one, which turns out not to matter: a bar
 * is a div with a width and a heatmap is a grid of squares.
 *
 * ── The one finding worth arguing with ──────────────────────────────────────
 * The WhatsApp analysis on this same page says problems get REPORTED around
 * 08:00. This says power actually goes OFF around 02:00-04:00. Both are true.
 * The gap between them is roughly how long the suburb sleeps through a fault,
 * and it is the reason the reporting heatmap is labelled so carefully.
 */

import { useMemo, useState } from 'react';
import { OUTAGE_TRACKER, TRACKER_YEARS, type TrackerRow } from '@/lib/data/outageTracker';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const POWER = '#F59E0B';
const WATER = '#3B82F6';

function Card({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
      <h3 className="font-extrabold text-gray-900 text-sm">{title}</h3>
      {note && <p className="text-xs text-gray-500 mt-0.5 mb-3 leading-relaxed">{note}</p>}
      {!note && <div className="mb-3" />}
      {children}
    </div>
  );
}

export default function TrackerCharts() {
  const [year, setYear] = useState<number | null>(null);

  const rows = useMemo(
    () => (year ? OUTAGE_TRACKER.filter((r) => r.d.startsWith(String(year))) : OUTAGE_TRACKER),
    [year],
  );
  const power = useMemo(() => rows.filter((r) => r.u === 'P'), [rows]);
  const water = useMemo(() => rows.filter((r) => r.u === 'W'), [rows]);

  /** Hours lost / days without, per year. */
  const perYear = useMemo(
    () =>
      TRACKER_YEARS.map((y) => {
        const p = OUTAGE_TRACKER.filter((r) => r.u === 'P' && r.d.startsWith(String(y)));
        const w = OUTAGE_TRACKER.filter((r) => r.u === 'W' && r.d.startsWith(String(y)));
        return {
          year: y,
          powerHours: Math.round(p.reduce((s, r) => s + (r.dur ?? 0), 0)),
          powerCount: p.length,
          waterDays: w.length,
        };
      }),
    [],
  );
  const maxHours = Math.max(1, ...perYear.map((y) => y.powerHours));
  const maxWater = Math.max(1, ...perYear.map((y) => y.waterDays));

  /** Real onset: day-of-week × hour. Water has no clock times, so power only. */
  const heat = useMemo(() => {
    const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const r of power) {
      if (r.h == null) continue;
      const d = new Date(r.d + 'T00:00:00');
      g[(d.getDay() + 6) % 7][r.h] += 1;
    }
    return g;
  }, [power]);
  const heatMax = Math.max(1, ...heat.flat());
  const timed = power.filter((r) => r.h != null).length;

  /** How long they last. */
  const buckets = useMemo(() => {
    const b = [
      { label: 'under 2h', lo: 0, hi: 2, n: 0 },
      { label: '2–4h', lo: 2, hi: 4, n: 0 },
      { label: '4–8h', lo: 4, hi: 8, n: 0 },
      { label: '8–24h', lo: 8, hi: 24, n: 0 },
      { label: 'over 24h', lo: 24, hi: Infinity, n: 0 },
    ];
    for (const r of power) {
      if (r.dur == null) continue;
      const hit = b.find((x) => r.dur! >= x.lo && r.dur! < x.hi);
      if (hit) hit.n += 1;
    }
    return b;
  }, [power]);
  const maxBucket = Math.max(1, ...buckets.map((b) => b.n));

  const durations = useMemo(
    () => power.map((r) => r.dur).filter((d): d is number => d != null).sort((a, b) => a - b),
    [power],
  );
  const median = durations.length ? durations[Math.floor(durations.length / 2)] : 0;
  const worst = durations.length ? durations[durations.length - 1] : 0;
  const totalHours = Math.round(durations.reduce((s, d) => s + d, 0));

  /** Water days by calendar month. */
  const waterByMonth = useMemo(() => {
    const m = Array<number>(12).fill(0);
    for (const r of water) m[Number(r.d.slice(5, 7)) - 1] += 1;
    return m;
  }, [water]);
  const maxWaterMonth = Math.max(1, ...waterByMonth);

  return (
    <div className="space-y-3">
      {/* Year filter */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        <button
          onClick={() => setYear(null)}
          className="px-3 py-1.5 rounded-full text-xs font-bold border flex-shrink-0"
          style={{
            backgroundColor: year === null ? 'var(--primary)' : 'white',
            color: year === null ? 'white' : '#374151',
            borderColor: year === null ? 'var(--primary)' : '#E5E7EB',
          }}
        >
          All years
        </button>
        {TRACKER_YEARS.map((y) => (
          <button
            key={y}
            onClick={() => setYear(y === year ? null : y)}
            className="px-3 py-1.5 rounded-full text-xs font-bold border flex-shrink-0"
            style={{
              backgroundColor: year === y ? 'var(--primary)' : 'white',
              color: year === y ? 'white' : '#374151',
              borderColor: year === y ? 'var(--primary)' : '#E5E7EB',
            }}
          >
            {y}
          </button>
        ))}
      </div>

      {/* Headline */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { n: power.length, label: 'Power cuts' },
          { n: `${totalHours}h`, label: 'Hours lost' },
          { n: `${median.toFixed(1)}h`, label: 'Median length' },
          { n: water.length, label: 'Days no water' },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl border border-gray-100 p-2.5 text-center">
            <p className="text-lg font-extrabold text-gray-900 leading-none">{s.n}</p>
            <p className="text-[10px] font-semibold text-gray-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Year on year */}
      <Card
        title="Year on year"
        note="Power in hours lost; water in days affected. They are not the same unit because the logbook never recorded water by the hour."
      >
        <div className="space-y-2.5">
          {perYear.map((y) => (
            <div key={y.year}>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-bold text-gray-700">{y.year}</span>
                <span className="text-gray-500">
                  {y.powerHours}h over {y.powerCount} cut{y.powerCount === 1 ? '' : 's'} ·{' '}
                  {y.waterDays} day{y.waterDays === 1 ? '' : 's'} without water
                </span>
              </div>
              <div className="flex gap-1 items-center">
                <div className="flex-1 h-3 bg-gray-50 rounded overflow-hidden">
                  <div
                    className="h-full rounded"
                    style={{ width: `${(y.powerHours / maxHours) * 100}%`, backgroundColor: POWER }}
                  />
                </div>
                <div className="flex-1 h-3 bg-gray-50 rounded overflow-hidden">
                  <div
                    className="h-full rounded"
                    style={{ width: `${(y.waterDays / maxWater) * 100}%`, backgroundColor: WATER }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="flex gap-3 mt-2">
          <span className="flex items-center gap-1 text-[10px] text-gray-500">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: POWER }} /> power hours
          </span>
          <span className="flex items-center gap-1 text-[10px] text-gray-500">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: WATER }} /> water days
          </span>
        </div>
      </Card>

      {/* The real heatmap */}
      <Card
        title="When the power actually goes off"
        note={`Real onset times from the logbook — ${timed} power cuts where somebody wrote down the clock time. This is when the fault started, not when anyone noticed.`}
      >
        <div className="overflow-x-auto">
          <div className="min-w-[320px]">
            <div className="flex mb-1 pl-8">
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
                    title={`${DAYS[d]} ${String(h).padStart(2, '0')}:00 — ${n} outage${n === 1 ? '' : 's'} started`}
                    className="flex-1 rounded-[2px]"
                    style={{
                      height: 14,
                      backgroundColor:
                        n === 0 ? '#F3F4F6' : `rgba(245, 158, 11, ${0.2 + 0.8 * (n / heatMax)})`,
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
          Compare this with the reporting heatmap further up the page. Problems get reported around
          08:00; the power actually goes off in the small hours. The gap between the two is roughly
          how long the suburb sleeps through a fault.
        </p>
      </Card>

      {/* Duration */}
      <Card
        title="How long they last"
        note={`Median ${median.toFixed(1)} hours. The worst single outage in this logbook ran ${worst.toFixed(1)} hours.`}
      >
        <div className="space-y-1.5">
          {buckets.map((b) => (
            <div key={b.label} className="flex items-center gap-2">
              <span className="text-[11px] text-gray-600 w-16 flex-shrink-0">{b.label}</span>
              <div className="flex-1 h-4 bg-gray-50 rounded overflow-hidden">
                <div
                  className="h-full rounded"
                  style={{ width: `${(b.n / maxBucket) * 100}%`, backgroundColor: POWER }}
                />
              </div>
              <span className="text-[11px] font-bold text-gray-900 w-6 text-right">{b.n}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* Water seasonality */}
      <Card
        title="Water, by month of year"
        note="Every year stacked together, so a seasonal pattern shows up if there is one."
      >
        <div className="flex gap-1 items-end" style={{ height: 90 }}>
          {waterByMonth.map((n, i) => (
            <div key={i} className="flex-1 flex flex-col justify-end items-center h-full">
              <span className="text-[9px] text-gray-400 mb-0.5">{n || ''}</span>
              <div
                className="w-full rounded-t"
                style={{
                  height: `${(n / maxWaterMonth) * 100}%`,
                  backgroundColor: WATER,
                  minHeight: n ? 2 : 0,
                }}
              />
              <span className="text-[9px] text-gray-400 mt-0.5">{MONTHS[i][0]}</span>
            </div>
          ))}
        </div>
      </Card>

      <p className="text-[11px] text-gray-400 leading-relaxed">
        Source: the association&apos;s own SUNDOWNER_X7_TRACKING spreadsheet, 2022–2026. Power rows
        carry a start time, a restore time and an hours figure. Water rows are dates only — the
        logbook never recorded water by the hour, so neither does this.
      </p>
    </div>
  );
}
