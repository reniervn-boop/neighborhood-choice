import type { MonthStat } from '@/lib/types/reports';
import { monthLabel } from '@/app/scoreboard/_lib/parse';

/**
 * Month by month: logged against fixed.
 *
 * Bars are scaled to the largest single month, and the number sits next to
 * every bar — so a two-report month looks like two reports and not like a
 * trend. With fewer than three months of data there is no trend to draw and
 * the component says so instead of drawing one.
 */
export default function MonthlyTrend({ rows }: { rows: MonthStat[] }) {
  if (rows.length === 0) {
    return <p className="text-sm text-gray-500">No reports yet, so there is no history to show.</p>;
  }

  if (rows.length < 3) {
    return (
      <div>
        <p className="text-sm text-gray-600 leading-relaxed">
          Only {rows.length} {rows.length === 1 ? 'month' : 'months'} of reports so far — not enough
          to show a trend. Here are the raw counts:
        </p>
        <ul className="mt-2 space-y-1">
          {rows.map((row) => (
            <li key={row.month} className="text-sm text-gray-700">
              <strong>{monthLabel(row.month)}</strong> — {row.logged} logged, {row.resolved} fixed
              {row.escalated > 0 ? `, ${row.escalated} chased to the councillor` : ''}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const peak = Math.max(...rows.map((r) => Math.max(r.logged, r.resolved)), 1);

  return (
    <div>
      <div className="space-y-2.5">
        {rows.map((row) => (
          <div key={row.month}>
            <div className="flex items-baseline justify-between">
              <p className="text-xs font-bold text-gray-700">{monthLabel(row.month)}</p>
              <p className="text-[11px] text-gray-400">
                {row.logged} logged · {row.resolved} fixed
                {row.escalated > 0 ? ` · ${row.escalated} to councillor` : ''}
              </p>
            </div>
            <div className="mt-1 space-y-1">
              <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(row.logged / peak) * 100}%`,
                    backgroundColor: 'var(--primary)',
                  }}
                />
              </div>
              <div className="h-2.5 rounded-full bg-gray-100 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${(row.resolved / peak) * 100}%`, backgroundColor: '#059669' }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-4 mt-3">
        <span className="flex items-center gap-1.5 text-[11px] text-gray-500">
          <span
            className="w-3 h-2 rounded-full inline-block"
            style={{ backgroundColor: 'var(--primary)' }}
          />
          Logged by residents
        </span>
        <span className="flex items-center gap-1.5 text-[11px] text-gray-500">
          <span
            className="w-3 h-2 rounded-full inline-block"
            style={{ backgroundColor: '#059669' }}
          />
          Confirmed fixed
        </span>
      </div>
      <p className="text-[11px] text-gray-400 mt-2">
        Bars are scaled to the busiest month shown ({peak}{' '}
        {peak === 1 ? 'report' : 'reports'}), not to a fixed scale.
      </p>
    </div>
  );
}
