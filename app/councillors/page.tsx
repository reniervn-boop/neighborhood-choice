'use client';

/**
 * Find your councillor.
 *
 * Every councillor elected in LGE2026, from the IEC's own published list.
 *
 * ── Three things this screen must not pretend ───────────────────────────────
 *  1. **There are no contact details in the source.** It records who was
 *     elected, their party, their municipality and their ward — no phone
 *     number, no email. The screen says so once, plainly, instead of showing
 *     an empty "Contact" row that reads like a loading failure.
 *  2. **There are no suburb names either.** Searching "Sundowner" cannot work
 *     from this data; searching a ward number, a name, a party or a
 *     municipality can. The placeholder and the empty state both say that,
 *     because a search box that silently finds nothing is worse than one that
 *     explains itself.
 *  3. **It is a snapshot.** Councillors resign and get replaced between
 *     elections, and this file does not update itself.
 *
 * Loaded a province at a time. The national list is ~1 MB of JSON, which is
 * not a reasonable thing to send to a phone so somebody can look up one name.
 * Gauteng is the default because that is where this suburb is.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AppHeader from '@/components/AppHeader';
import { Card, EmptyState, SkeletonCard } from '@/components/ui';
import { SearchIcon, LandmarkIcon } from '@/components/icons';
import { WARD } from '@/lib/data/wardConfig';

interface Councillor {
  name: string;
  party: string;
  municipality: string;
  /** null for a proportional-representation seat. */
  ward: number | null;
  seat: string;
}

const PROVINCES: { code: string; label: string }[] = [
  { code: 'GP', label: 'Gauteng' },
  { code: 'WC', label: 'Western Cape' },
  { code: 'KZN', label: 'KwaZulu-Natal' },
  { code: 'EC', label: 'Eastern Cape' },
  { code: 'FS', label: 'Free State' },
  { code: 'LIM', label: 'Limpopo' },
  { code: 'MP', label: 'Mpumalanga' },
  { code: 'NW', label: 'North West' },
  { code: 'NC', label: 'Northern Cape' },
];

/** Enough to be useful, few enough to stay scrollable on a phone. */
const MAX_RESULTS = 60;

/** "JHB - City of Johannesburg" → "City of Johannesburg". */
function municipalityName(raw: string): string {
  const dash = raw.indexOf(' - ');
  return dash === -1 ? raw : raw.slice(dash + 3);
}

function seatLabel(c: Councillor): string {
  return c.ward === null ? 'Proportional representation' : `Ward ${c.ward}`;
}

export default function CouncillorsPage() {
  const [province, setProvince] = useState('GP');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<Councillor[] | null>(null);
  const [failed, setFailed] = useState(false);

  // Each province is fetched once and kept, so flipping back is instant.
  const cache = useRef<Map<string, Councillor[]>>(new Map());

  const load = useCallback(async (code: string) => {
    const cached = cache.current.get(code);
    if (cached) {
      setData(cached);
      setFailed(false);
      return;
    }
    setData(null);
    setFailed(false);
    try {
      const res = await fetch(`/data/councillors/${code}.json`);
      if (!res.ok) throw new Error(`${res.status}`);
      const rows = (await res.json()) as Councillor[];
      cache.current.set(code, rows);
      setData(rows);
    } catch (err) {
      console.error('[councillors] could not load', code, err);
      setFailed(true);
      setData([]);
    }
  }, []);

  useEffect(() => {
    void load(province);
  }, [province, load]);

  const results = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) {
      // No query: show this suburb's own ward first. It is the one answer a
      // resident of SX7 is most likely to want, and it makes the screen
      // useful before they have typed anything.
      return data
        .filter((c) => c.municipality.includes('Johannesburg') && c.ward === WARD.wardNumber)
        .concat(data.filter((c) => c.ward !== null).slice(0, MAX_RESULTS));
    }
    // A bare number is almost always a ward number, so match that exactly
    // before falling back to text — typing "13" should not bury Ward 13 under
    // every councillor whose name happens to contain "13".
    const asNumber = /^\d+$/.test(q) ? Number(q) : null;
    const scored = data.filter((c) => {
      if (asNumber !== null && c.ward === asNumber) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.party.toLowerCase().includes(q) ||
        municipalityName(c.municipality).toLowerCase().includes(q) ||
        (c.ward !== null && `ward ${c.ward}`.includes(q))
      );
    });
    if (asNumber !== null) {
      scored.sort((a, b) => Number(b.ward === asNumber) - Number(a.ward === asNumber));
    }
    return scored.slice(0, MAX_RESULTS);
  }, [data, query]);

  const total = data?.length ?? 0;
  const truncated = !!data && results.length === MAX_RESULTS;

  return (
    <div className="min-h-dvh pb-28 lg:pb-8 bg-surface-page">
      <AppHeader title="Find your councillor" showBack backHref="/ward" />

      <div className="max-w-3xl mx-auto px-4 lg:px-8 py-4">
        <Card className="mb-4">
          <p className="text-2xs text-muted leading-relaxed">
            Every councillor elected in the 2026 local government elections, from the
            IEC&rsquo;s published list. It records <strong>who was elected and nothing
            more</strong> — there are no phone numbers or email addresses in it, and no
            suburb names, so search by ward number, name, party or municipality rather
            than by suburb. Councillors can be replaced between elections.
          </p>
        </Card>

        <label className="relative block mb-3">
          <span className="sr-only">Search councillors</span>
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden>
            <SearchIcon className="w-4 h-4" />
          </span>
          <input
            type="search"
            inputMode="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ward number, councillor, party or municipality"
            className="w-full min-h-tap rounded-card pl-9 pr-3 text-sm bg-surface-card border"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-strong)' }}
          />
        </label>

        <div className="flex gap-2 mb-4 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          {PROVINCES.map((p) => {
            const selected = p.code === province;
            return (
              <button
                key={p.code}
                type="button"
                onClick={() => setProvince(p.code)}
                aria-pressed={selected}
                className="flex-shrink-0 px-3 min-h-tap rounded-card text-xs font-bold"
                style={{
                  backgroundColor: selected ? 'var(--primary)' : 'var(--surface-card)',
                  color: selected ? 'var(--text-on-brand)' : 'var(--text-body)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {data === null && !failed && (
          <div className="space-y-3">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        )}

        {failed && (
          <Card tone="warn">
            <p className="text-sm font-bold">Could not load that province</p>
            <p className="text-2xs mt-1">
              Check your connection and try again. Nothing is wrong with your search.
            </p>
          </Card>
        )}

        {data !== null && !failed && (
          <>
            <p className="text-2xs text-muted mb-3">
              {query.trim()
                ? `${results.length === MAX_RESULTS ? `${MAX_RESULTS}+` : results.length} of ${total}`
                : `${total} councillors`}
              {truncated ? ' — narrow your search to see more' : ''}
            </p>

            {results.length === 0 ? (
              <EmptyState
                icon={<LandmarkIcon className="w-6 h-6" />}
                title="Nothing matched"
                body="This list has no suburb names in it, so a suburb will not match. Try a ward number, a councillor's name, a party, or a municipality like “Johannesburg”."
              />
            ) : (
              <div className="space-y-2.5">
                {results.map((c, i) => {
                  const isOurs =
                    c.ward === WARD.wardNumber && c.municipality.includes('Johannesburg');
                  return (
                    <Card key={`${c.municipality}-${c.ward ?? 'pr'}-${c.name}-${i}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-strong text-sm leading-tight">{c.name}</p>
                          <p className="text-2xs text-muted mt-0.5">{c.party}</p>
                          <p className="text-2xs text-muted mt-1">
                            {municipalityName(c.municipality)}
                          </p>
                        </div>
                        <span
                          className="flex-shrink-0 px-2 py-1 rounded-card text-2xs font-bold text-center"
                          style={{
                            backgroundColor: isOurs ? 'var(--primary-bg)' : 'var(--surface-page)',
                            color: isOurs ? 'var(--primary)' : 'var(--text-muted)',
                          }}
                        >
                          {seatLabel(c)}
                          {isOurs && <span className="block mt-0.5">Your ward</span>}
                        </span>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
