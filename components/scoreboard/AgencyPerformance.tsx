import type { AgencyStat } from '@/lib/types/reports';
import type { ReportCategory } from '@/lib/types';
import { categoryLabel } from '@/components/report/categories';
import { slaDaysFor } from '@/lib/services/slaService';

/**
 * Each agency, named, measured against the time it is supposed to take.
 *
 * The comparison is against the City's and the agencies' own service standards
 * as encoded in `slaService` — not against a target this app invented. Every
 * row carries its sample size, and a row with nothing fixed yet says exactly
 * that rather than showing a flattering zero.
 */

/** "7 to 14 days" — the window this agency works to across its own categories. */
function windowLabel(categories: string[]): string {
  const days = categories
    .filter((c): c is ReportCategory => c.length > 0)
    .map((c) => slaDaysFor(c))
    .sort((a, b) => a - b);
  if (days.length === 0) return 'no published standard';
  const low = days[0];
  const high = days[days.length - 1];
  if (low === high) return `${low} ${low === 1 ? 'day' : 'days'}`;
  return `${low} to ${high} days`;
}

export default function AgencyPerformance({ rows }: { rows: AgencyStat[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-500">
        No faults have been logged yet, so no agency has been measured.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {rows.map((row) => {
        const measured = row.resolvedWithinTheirWindow + row.resolvedLate;
        return (
          <div key={row.authorityId} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-extrabold text-gray-900 text-sm">{row.authorityName}</p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {row.responsibleFor.length > 0
                    ? row.responsibleFor
                        .map((c) => categoryLabel(c as ReportCategory).toLowerCase())
                        .join(', ')
                    : 'faults routed here by the committee'}
                </p>
                <p className="text-[11px] text-gray-400">
                  Supposed to take: {windowLabel(row.responsibleFor)}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xl font-extrabold text-gray-900 leading-none">{row.logged}</p>
                <p className="text-[11px] text-gray-400">logged</p>
              </div>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
              <div className="rounded-xl bg-gray-50 px-2.5 py-2">
                <dt className="text-[11px] text-gray-500">Fixed</dt>
                <dd className="text-sm font-bold text-gray-900">{row.resolved}</dd>
              </div>
              <div className="rounded-xl bg-gray-50 px-2.5 py-2">
                <dt className="text-[11px] text-gray-500">Fixed in time</dt>
                <dd className="text-sm font-bold text-gray-900">
                  {measured === 0 ? (
                    <span className="text-xs font-normal text-gray-400">nothing fixed yet</span>
                  ) : (
                    <>
                      {row.resolvedWithinTheirWindow}
                      <span className="text-[11px] font-normal text-gray-400"> of {measured}</span>
                    </>
                  )}
                </dd>
              </div>
              <div className="rounded-xl bg-gray-50 px-2.5 py-2">
                <dt className="text-[11px] text-gray-500">Still open &amp; late</dt>
                <dd className="text-sm font-bold" style={{ color: row.openAndOverdue > 0 ? '#9F1239' : '#111827' }}>
                  {row.openAndOverdue}
                </dd>
              </div>
              <div className="rounded-xl bg-gray-50 px-2.5 py-2">
                <dt className="text-[11px] text-gray-500">Typical days to fix</dt>
                <dd className="text-sm font-bold text-gray-900">
                  {row.medianDaysToResolve === null ? (
                    <span className="text-xs font-normal text-gray-400">
                      {row.resolvedSample === 0
                        ? 'none fixed yet'
                        : `only ${row.resolvedSample} — too few`}
                    </span>
                  ) : (
                    <>
                      {row.medianDaysToResolve}
                      <span className="text-[11px] font-normal text-gray-400">
                        {' '}
                        (from {row.resolvedSample})
                      </span>
                    </>
                  )}
                </dd>
              </div>
            </dl>

            {row.escalated > 0 && (
              <p className="text-[11px] text-gray-500 mt-2">
                {row.escalated} {row.escalated === 1 ? 'fault' : 'faults'} had to be handed to the
                ward councillor because this agency ran out of time.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
