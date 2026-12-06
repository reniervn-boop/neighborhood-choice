import { MIN_SAMPLE_FOR_AVERAGE, type CategoryStat } from '@/lib/types/reports';
import { categoryLabel } from '@/components/report/categories';

/**
 * Logged / sent / fixed per kind of fault, with the sample size on every row.
 *
 * Rows are plain counts. The only derived figure is the median, and it is
 * withheld — visibly, with the reason — when there are too few fixed faults in
 * that category to say anything true.
 */
export default function CategoryBreakdown({ rows }: { rows: CategoryStat[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-gray-500">
        Nothing has been logged yet, so there is nothing to break down.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto -mx-4 px-4">
      <table className="w-full text-sm border-collapse min-w-[520px]">
        <thead>
          <tr className="text-left">
            <th className="py-2 pr-2 text-xs font-bold text-gray-400 uppercase tracking-wider">
              Problem
            </th>
            <th className="py-2 px-2 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">
              Logged
            </th>
            <th className="py-2 px-2 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">
              Sent to the City
            </th>
            <th className="py-2 px-2 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">
              Fixed
            </th>
            <th className="py-2 px-2 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">
              Chased to the councillor
            </th>
            <th className="py-2 pl-2 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">
              Typical days to fix
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.category} className="border-t border-gray-100">
              <td className="py-2.5 pr-2 font-semibold text-gray-900">
                {categoryLabel(row.category)}
              </td>
              <td className="py-2.5 px-2 text-right text-gray-700">{row.logged}</td>
              <td className="py-2.5 px-2 text-right text-gray-700">{row.sentToAgency}</td>
              <td className="py-2.5 px-2 text-right text-gray-700">{row.resolved}</td>
              <td className="py-2.5 px-2 text-right text-gray-700">{row.escalated}</td>
              <td className="py-2.5 pl-2 text-right">
                {row.medianDaysToResolve === null ? (
                  <span className="text-xs text-gray-400">
                    {row.resolvedSample === 0
                      ? 'none fixed yet'
                      : `only ${row.resolvedSample} fixed — too few to say`}
                  </span>
                ) : (
                  <span className="text-gray-900 font-semibold">
                    {row.medianDaysToResolve}{' '}
                    <span className="text-[11px] font-normal text-gray-400">
                      (from {row.resolvedSample})
                    </span>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[11px] text-gray-400 mt-2 leading-snug">
        &ldquo;Typical days to fix&rdquo; is the middle value, not an average, and it is left out
        wherever fewer than {MIN_SAMPLE_FOR_AVERAGE} faults of that kind have been fixed.
      </p>
    </div>
  );
}
