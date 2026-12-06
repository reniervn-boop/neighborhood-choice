/**
 * One number, with the thing it counts and — where it matters — what it is out
 * of. No sparklines, no percentages without a denominator, no colour that
 * flatters. A server component: plain markup, no state.
 */
export default function StatTile({
  value,
  label,
  outOf,
  note,
  tone = 'normal',
}: {
  /** Already-formatted value, or null for "we cannot say yet". */
  value: string | number | null;
  label: string;
  /** e.g. "of 42 logged" */
  outOf?: string;
  note?: string;
  tone?: 'normal' | 'good' | 'bad' | 'muted';
}) {
  const colour =
    tone === 'good' ? '#065F46' : tone === 'bad' ? '#9F1239' : tone === 'muted' ? '#6b7280' : '#111827';

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <p className="text-2xl lg:text-3xl font-extrabold leading-none" style={{ color: colour }}>
        {value === null ? <span className="text-base text-gray-400">Not yet</span> : value}
      </p>
      <p className="text-xs font-bold text-gray-700 mt-1.5 leading-tight">{label}</p>
      {outOf && <p className="text-[11px] text-gray-400 mt-0.5">{outOf}</p>}
      {note && <p className="text-[11px] text-gray-400 mt-1 leading-snug">{note}</p>}
    </div>
  );
}
