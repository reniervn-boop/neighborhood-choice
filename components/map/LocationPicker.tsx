'use client';

import 'leaflet/dist/leaflet.css';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Tap-a-map location picker, bounded to the suburb.
 *
 * This replaces two required "Latitude" and "Longitude" number fields on the
 * report form. Nobody standing next to a burst pipe is going to type
 * `-26.075556` into a phone, and the ones who try will mistype it, which puts
 * the City's repair crew in a different suburb.
 *
 * Generalised from the Monster Walk admin picker (which stays as it is — it is
 * another agent's file and it has its own dark Halloween styling).
 */

export interface LatLng {
  lat: number;
  lng: number;
}

interface LocationPickerProps {
  value: LatLng | null;
  onChange: (value: LatLng) => void;
  /** Pixel height of the map. Default suits a phone. */
  height?: number;
  /** Shown over the map until a pin is placed. */
  hint?: string;
  /** Offer a "use my location" button. Default true. */
  allowLocate?: boolean;
  /** Called when the resident asks for their location. */
  onLocateRequest?: () => void;
  /** Disable interaction, e.g. while the form is submitting. */
  disabled?: boolean;
}

function mapDefaults() {
  return {
    lat: parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT ?? '-26.0755556'),
    lng: parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG ?? '27.9372222'),
    zoom: parseInt(process.env.NEXT_PUBLIC_MAP_ZOOM ?? '15', 10),
    minZoom: parseInt(process.env.NEXT_PUBLIC_MAP_MIN_ZOOM ?? '13', 10),
    maxZoom: parseInt(process.env.NEXT_PUBLIC_MAP_MAX_ZOOM ?? '19', 10),
    bounds: {
      swLat: parseFloat(process.env.NEXT_PUBLIC_MAP_BOUNDS_SW_LAT ?? '-26.105'),
      swLng: parseFloat(process.env.NEXT_PUBLIC_MAP_BOUNDS_SW_LNG ?? '27.900'),
      neLat: parseFloat(process.env.NEXT_PUBLIC_MAP_BOUNDS_NE_LAT ?? '-26.045'),
      neLng: parseFloat(process.env.NEXT_PUBLIC_MAP_BOUNDS_NE_LNG ?? '27.975'),
    },
  };
}

/** True when a point is inside the configured suburb box. */
export function isInSuburb(point: LatLng): boolean {
  const { bounds } = mapDefaults();
  return (
    point.lat >= bounds.swLat &&
    point.lat <= bounds.neLat &&
    point.lng >= bounds.swLng &&
    point.lng <= bounds.neLng
  );
}

export default function LocationPicker({
  value,
  onChange,
  height = 300,
  hint = 'Tap the map where the problem is',
  allowLocate = true,
  onLocateRequest,
  disabled = false,
}: LocationPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import('leaflet').Map | null>(null);
  const markerRef = useRef<import('leaflet').Marker | null>(null);
  const leafletRef = useRef<typeof import('leaflet') | null>(null);
  const iconRef = useRef<import('leaflet').DivIcon | null>(null);
  const onChangeRef = useRef(onChange);
  const disabledRef = useRef(disabled);
  const [ready, setReady] = useState(false);

  // Keep the callback and the disabled flag fresh without re-creating the map
  // on every render — the click handler is registered once, so it must read
  // these through refs or it will act on whatever was true at mount.
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  const placeMarker = useCallback((point: LatLng) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !iconRef.current) return;
    if (markerRef.current) {
      markerRef.current.setLatLng([point.lat, point.lng]);
    } else {
      markerRef.current = L.marker([point.lat, point.lng], {
        icon: iconRef.current,
        draggable: true,
      }).addTo(map);
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current?.getLatLng();
        if (pos) onChangeRef.current({ lat: pos.lat, lng: pos.lng });
      });
    }
  }, []);

  // ── Create the map once ──────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;

    const init = async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;

      const d = mapDefaults();
      const map = L.map(containerRef.current, {
        center: [value?.lat ?? d.lat, value?.lng ?? d.lng],
        zoom: value ? Math.max(d.zoom, 17) : d.zoom,
        minZoom: d.minZoom,
        maxZoom: d.maxZoom,
        maxBounds: L.latLngBounds(
          [d.bounds.swLat, d.bounds.swLng],
          [d.bounds.neLat, d.bounds.neLng],
        ),
        maxBoundsViscosity: 1.0,
        zoomControl: true,
      });
      mapRef.current = map;

      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      iconRef.current = L.divIcon({
        className: '',
        html: `<div style="
          width: 34px; height: 34px; border-radius: 50%;
          background: var(--primary, #e8501a);
          border: 3px solid #fff;
          box-shadow: 0 2px 8px rgba(0,0,0,0.35);
          display: flex; align-items: center; justify-content: center;
          font-size: 16px; line-height: 1;
        ">📍</div>`,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

      map.on('click', (e: import('leaflet').LeafletMouseEvent) => {
        if (disabledRef.current) return;
        const point = { lat: e.latlng.lat, lng: e.latlng.lng };
        placeMarker(point);
        onChangeRef.current(point);
      });

      if (value) placeMarker(value);
      setReady(true);

      // Leaflet measures its container on creation; inside a card that is still
      // laying out it can come up blank until something nudges it.
      setTimeout(() => map.invalidateSize(), 150);
    };

    init();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Created once on mount; later prop changes are handled by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Follow the value when it changes from outside (geolocation, reset) ───
  useEffect(() => {
    if (!ready || !value) return;
    placeMarker(value);
    mapRef.current?.setView([value.lat, value.lng], Math.max(mapRef.current.getZoom(), 17));
  }, [ready, value, placeMarker]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        style={{ height }}
        className="w-full rounded-xl border border-gray-200 overflow-hidden z-0"
      />

      {!value && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-[400] pointer-events-none">
          <span className="text-xs font-semibold bg-white/95 text-gray-700 border border-gray-200 rounded-full px-3 py-1 shadow-sm">
            👆 {hint}
          </span>
        </div>
      )}

      {allowLocate && onLocateRequest && (
        <button
          type="button"
          onClick={onLocateRequest}
          disabled={disabled}
          className="absolute bottom-3 right-3 z-[400] bg-white/95 border border-gray-200 rounded-full px-3 py-2 text-xs font-bold shadow-sm disabled:opacity-50"
          style={{ color: 'var(--primary)' }}
        >
          ◎ Use my location
        </button>
      )}
    </div>
  );
}
