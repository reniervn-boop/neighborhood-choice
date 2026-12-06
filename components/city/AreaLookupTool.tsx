'use client';

/**
 * Committee tool: find Sundowner Ext 7's EskomSePush block from inside the app.
 *
 * This exists so nobody has to run curl to configure load-shedding. Search the
 * suburb, read off the area id and the schedule id, paste them into
 * `lib/data/cityConfig.ts`, done.
 *
 * It is behind a committee check because every lookup spends an EskomSePush API
 * credit, and unlike the resident-facing load-shedding route there is no shared
 * cache to amortise it.
 */

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { lookupAreas } from '@/lib/services/cityService';
import { SUBURB } from '@/lib/data/cityConfig';
import type { EspArea, EspSchedule } from '@/lib/types/city';

export default function AreaLookupTool() {
  const [text, setText] = useState('Sundowner');
  const [busy, setBusy] = useState(false);
  const [areas, setAreas] = useState<EspArea[]>([]);
  const [schedules, setSchedules] = useState<Record<string, EspSchedule[]>>({});
  const [message, setMessage] = useState<string | null>(null);

  async function run(
    params: { text: string } | { lat: number; lon: number },
  ): Promise<void> {
    setBusy(true);
    setMessage(null);
    const result = await lookupAreas(params);
    setBusy(false);

    if ('error' in result) {
      setMessage(result.error);
      setAreas([]);
      return;
    }
    setAreas(result.areas);
    if (result.areas.length === 0) {
      setMessage('No areas matched. Try a shorter name, or search nearby instead.');
    }
  }

  async function loadSchedules(areaId: string): Promise<void> {
    setBusy(true);
    const result = await lookupAreas({ id: areaId });
    setBusy(false);

    if ('error' in result) {
      toast.error(result.error);
      return;
    }
    setSchedules((current) => ({ ...current, [areaId]: result.schedules }));
    if (result.schedules.length === 0) {
      toast.error('That area has no schedules attached to it.');
    }
  }

  async function copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      toast.success('Copied');
    } catch {
      // Clipboard is blocked on insecure origins and in some in-app browsers.
      // The value is on screen either way, so this is not worth a scary error.
      toast.error('Could not copy — read it off the screen.');
    }
  }

  return (
    <div
      className="rounded-2xl p-4"
      style={{
        backgroundColor: 'var(--surface-card)',
        border: '1px solid var(--border-hairline)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <h3
        className="font-extrabold"
        style={{ color: 'var(--text-strong)', fontSize: 'var(--text-base)' }}
      >
        Find our load-shedding block
      </h3>
      <p
        className="mt-1 leading-relaxed"
        style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
      >
        Search for the suburb, then tap an area to see its schedule ids. Copy the
        area id and the <strong>loadshedding</strong> schedule id into{' '}
        <span className="font-mono">lib/data/cityConfig.ts</span>. Pick the match
        whose municipality is <strong>City of Johannesburg</strong>.
      </p>

      <div className="flex gap-2 mt-3">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Suburb name"
          className="flex-1 rounded-xl px-3 py-2.5 text-sm focus:outline-none"
          style={{
            border: '2px solid var(--border-hairline)',
            color: 'var(--text-strong)',
          }}
        />
        <button
          type="button"
          disabled={busy || text.trim().length < 2}
          onClick={() => void run({ text: text.trim() })}
          className="font-bold rounded-xl px-4 py-2.5 text-sm text-white disabled:opacity-50"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          {busy ? 'Looking…' : 'Search'}
        </button>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => void run({ lat: SUBURB.centre.lat, lon: SUBURB.centre.lon })}
        className="mt-2 font-bold rounded-xl px-4 py-2 text-xs w-full disabled:opacity-50"
        style={{
          backgroundColor: 'var(--primary-bg)',
          color: 'var(--primary)',
        }}
      >
        Or search around the middle of {SUBURB.name}
      </button>

      {message && (
        <p
          className="mt-3 leading-relaxed"
          style={{ color: 'var(--sx-alert-critical)', fontSize: 'var(--text-xs)' }}
        >
          {message}
        </p>
      )}

      {areas.length > 0 && (
        <ul className="mt-3 space-y-2">
          {areas.map((area) => {
            const found = schedules[area.id];
            return (
              <li
                key={area.id}
                className="rounded-xl p-3"
                style={{ backgroundColor: 'var(--sx-gray-50)' }}
              >
                <p
                  className="font-bold"
                  style={{
                    color: 'var(--text-strong)',
                    fontSize: 'var(--text-sm)',
                  }}
                >
                  {area.name}
                </p>
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                  {area.municipality}
                  {area.province ? ` · ${area.province}` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => void copy(area.id)}
                  className="font-mono text-left mt-1 break-all"
                  style={{ color: 'var(--primary)', fontSize: 'var(--text-xs)' }}
                >
                  {area.id} · tap to copy
                </button>

                {found ? (
                  <ul className="mt-2 space-y-1">
                    {found.map((schedule) => (
                      <li key={schedule.id}>
                        <button
                          type="button"
                          onClick={() => void copy(schedule.id)}
                          className="font-mono text-left break-all"
                          style={{
                            color:
                              schedule.type === 'loadshedding'
                                ? 'var(--primary)'
                                : 'var(--text-muted)',
                            fontSize: 'var(--text-xs)',
                          }}
                        >
                          {schedule.id} ({schedule.type}) · tap to copy
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void loadSchedules(area.id)}
                    className="mt-2 font-bold rounded-lg px-3 py-1.5 text-xs disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--primary-bg)',
                      color: 'var(--primary)',
                    }}
                  >
                    Show schedule ids
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
