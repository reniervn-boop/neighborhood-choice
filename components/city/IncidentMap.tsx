'use client';

/**
 * Incidents plotted on the suburb.
 *
 * Only incidents that named a street we could geocode are drawn. An incident
 * whose street was never mentioned is not placed at the suburb centroid to
 * make the map look fuller — that would turn "we don't know where" into a pin,
 * which is a lie a map tells very convincingly.
 *
 * Six streets (Kowie, Montrose, Aureole, Main, Kapital, Blandford) geocoded to
 * the suburb centroid rather than to themselves; they were excluded upstream
 * for the same reason.
 *
 * Leaflet is loaded dynamically because it reaches for `window` at import, and
 * this page is server-rendered. The project already depends on it — no new
 * package was added for this screen.
 */

import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import type { OutageIncident } from '@/lib/services/outageHistoryService';

const SUBURB: [number, number] = [-26.0768, 27.9399];

export default function IncidentMap({
  incidents,
  tone,
}: {
  incidents: OutageIncident[];
  tone: Record<string, string>;
}) {
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<import('leaflet').Map | null>(null);
  const layer = useRef<import('leaflet').LayerGroup | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !el.current) return;

      if (!map.current) {
        map.current = L.map(el.current, { scrollWheelZoom: false }).setView(SUBURB, 15);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap',
          maxZoom: 19,
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
      }

      layer.current?.clearLayers();

      // Several incidents share a street, so they share coordinates. Grouping
      // them makes one proportional circle instead of a stack of identical
      // pins that hides its own depth.
      const groups = new Map<string, { lat: number; lng: number; items: OutageIncident[] }>();
      for (const i of incidents) {
        if (!i.located || i.lat == null || i.lng == null) continue;
        const key = `${i.lat},${i.lng}`;
        const g = groups.get(key) ?? { lat: i.lat, lng: i.lng, items: [] };
        g.items.push(i);
        groups.set(key, g);
      }

      const biggest = Math.max(1, ...[...groups.values()].map((g) => g.items.length));

      for (const g of groups.values()) {
        const top = g.items.reduce<Record<string, number>>((acc, i) => {
          acc[i.category] = (acc[i.category] ?? 0) + 1;
          return acc;
        }, {});
        const main = Object.entries(top).sort((a, b) => b[1] - a[1])[0][0];
        const open = g.items.filter((i) => i.status === 'ongoing').length;

        L.circleMarker([g.lat, g.lng], {
          radius: 6 + 14 * Math.sqrt(g.items.length / biggest),
          color: tone[main] ?? '#6B7280',
          fillColor: tone[main] ?? '#6B7280',
          fillOpacity: 0.45,
          weight: 2,
        })
          .bindPopup(
            `<strong>${g.items[0].streets[0] ?? 'Unnamed'}</strong><br/>` +
              `${g.items.length} incident${g.items.length === 1 ? '' : 's'}<br/>` +
              Object.entries(top)
                .sort((a, b) => b[1] - a[1])
                .map(([c, n]) => `${c}: ${n}`)
                .join('<br/>') +
              (open ? `<br/><em>${open} still open</em>` : ''),
          )
          .addTo(layer.current!);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [incidents, tone]);

  useEffect(
    () => () => {
      map.current?.remove();
      map.current = null;
    },
    [],
  );

  const placed = incidents.filter((i) => i.located).length;

  return (
    <div>
      <div ref={el} className="h-72 rounded-xl overflow-hidden border border-gray-200" />
      {placed < incidents.length && (
        <p className="text-[11px] text-gray-400 mt-1.5 leading-relaxed">
          {incidents.length - placed} incident{incidents.length - placed === 1 ? '' : 's'} not shown
          — no street was named, so there is nowhere honest to put them.
        </p>
      )}
    </div>
  );
}
