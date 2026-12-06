/**
 * GET /api/city/roads — road closures within 3 km of the suburb.
 *
 * Public, like the other City routes: a closed road is not private, and the
 * person who needs it is on their way out of the gate.
 *
 * ── Source ──────────────────────────────────────────────────────────────────
 * TomTom Traffic Incident Details v5. See ROAD_CLOSURES in
 * lib/data/cityConfig.ts for why this is not a City of Johannesburg feed —
 * short version: there isn't one, and both candidates were checked rather
 * than assumed.
 *
 * ── The key ─────────────────────────────────────────────────────────────────
 * `TOMTOM_API_KEY` lives in the environment and never reaches the browser,
 * which is the whole reason this route exists rather than the client calling
 * TomTom directly. Without it the route reports `no-api-key` and makes no
 * network call at all — it does not return an empty list, because "no
 * closures" and "we never looked" are different answers and only one of them
 * is safe to act on.
 */

import { NextResponse } from 'next/server';
import { ROAD_CLOSURES } from '@/lib/data/cityConfig';
import type { RoadClosuresView, RoadImpact, RoadIncident } from '@/lib/types/city';

// ─── TomTom's wire shape, as far as we ask for it ────────────────────────────

interface TomTomEvent {
  description?: string;
  code?: number;
  iconCategory?: number;
}

interface TomTomIncident {
  type?: string;
  geometry?: { type?: string; coordinates?: unknown };
  properties?: {
    id?: string;
    iconCategory?: number;
    magnitudeOfDelay?: number;
    events?: TomTomEvent[];
    startTime?: string | null;
    endTime?: string | null;
    from?: string | null;
    to?: string | null;
    length?: number;
    delay?: number | null;
    roadNumbers?: string[];
    timeValidity?: string;
  };
}

/** The selector. Braces are GraphQL-ish; `URLSearchParams` encodes them for us. */
const FIELDS =
  '{incidents{type,geometry{type,coordinates},properties{id,iconCategory,magnitudeOfDelay,startTime,endTime,length,delay,roadNumbers,timeValidity,from,to,events{description,iconCategory}}}}';

/** Documented v5 integers. 8 is the one that matters. */
function impactOf(iconCategory: number | undefined): RoadImpact {
  switch (iconCategory) {
    case 8:
      return 'closed';
    case 7:
      return 'lane-closed';
    case 9:
      return 'works';
    case 11:
      return 'flooding';
    default:
      return 'other';
  }
}

/** Worst first: a closed road outranks roadworks however long the roadworks are. */
const IMPACT_WEIGHT: Record<RoadImpact, number> = {
  closed: 0,
  flooding: 1,
  'lane-closed': 2,
  works: 3,
  other: 4,
};

function toEpoch(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * A single representative point.
 *
 * Geometry is a GeoJSON Point (`[lon, lat]`) or a LineString (an array of
 * those). For a LineString the midpoint of the array is taken rather than the
 * first coordinate: the start of a closure's line is often a junction some
 * way from the closure itself.
 *
 * Note the coordinate order — GeoJSON is [longitude, latitude], which is the
 * reverse of how everyone says it out loud, and getting it wrong drops the pin
 * in the Indian Ocean.
 */
function pointOf(geometry: TomTomIncident['geometry']): RoadIncident['point'] {
  const coords = geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length === 0) return null;

  const pair =
    typeof coords[0] === 'number'
      ? (coords as unknown as number[])
      : (coords[Math.floor(coords.length / 2)] as number[] | undefined);

  if (!Array.isArray(pair) || pair.length < 2) return null;
  const [lon, lat] = pair;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

function toIncident(raw: TomTomIncident, now: number): RoadIncident | null {
  const p = raw.properties;
  if (!p?.id) return null;

  const description =
    p.events?.find((e) => e.description?.trim())?.description?.trim() ?? '';
  const impact = impactOf(p.iconCategory);
  const startsAt = toEpoch(p.startTime);

  return {
    id: p.id,
    impact,
    // Never left blank: an incident with no description still has a category,
    // and a row reading "Road closed" with a street name beats a blank row.
    description: description || 'No description given',
    road: p.roadNumbers?.find((r) => r.trim()) ?? null,
    from: p.from?.trim() || null,
    to: p.to?.trim() || null,
    lengthM: Number.isFinite(p.length) ? Number(p.length) : null,
    delaySeconds: Number.isFinite(p.delay) ? Number(p.delay) : null,
    startsAt,
    endsAt: toEpoch(p.endTime),
    // Trust `timeValidity` first — it is TomTom's own judgement — and fall
    // back to the clock when the field is missing.
    planned: p.timeValidity === 'future' || (startsAt !== null && startsAt > now),
    point: pointOf(raw.geometry),
  };
}

// ─── Cache ───────────────────────────────────────────────────────────────────

let cache: { view: RoadClosuresView; at: number } | null = null;

function problem(p: RoadClosuresView['problem']): NextResponse {
  const view: RoadClosuresView = {
    status: 'problem',
    problem: p,
    current: [],
    planned: [],
    radiusKm: ROAD_CLOSURES.radiusKm,
    fetchedAt: Date.now(),
    cached: false,
  };
  return NextResponse.json(view, {
    headers: { 'Cache-Control': 'public, s-maxage=300' },
  });
}

export async function GET() {
  const key = process.env.TOMTOM_API_KEY?.trim();
  if (!key) return problem('no-api-key');

  const now = Date.now();
  if (cache && now - cache.at < ROAD_CLOSURES.ttlSeconds * 1000) {
    return NextResponse.json(
      { ...cache.view, cached: true },
      {
        headers: {
          'Cache-Control': `public, s-maxage=${ROAD_CLOSURES.ttlSeconds}`,
        },
      },
    );
  }

  const params = new URLSearchParams({
    key,
    bbox: ROAD_CLOSURES.bbox,
    fields: FIELDS,
    language: 'en-GB',
    categoryFilter: ROAD_CLOSURES.categoryFilter,
    timeValidityFilter: ROAD_CLOSURES.timeValidityFilter,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ROAD_CLOSURES.timeoutMs);

  try {
    const response = await fetch(`${ROAD_CLOSURES.baseUrl}?${params}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip' },
      cache: 'no-store',
    });

    if (!response.ok) {
      // 403 means the key is wrong, 429 means the free tier is spent. Both are
      // worth a log line that names the status, because the symptom in the app
      // is identical and silent otherwise.
      console.warn(`[roads] TomTom returned ${response.status}`);
      return problem('unreachable');
    }

    const body = (await response.json()) as { incidents?: TomTomIncident[] };
    const all = (body.incidents ?? [])
      .map((raw) => toIncident(raw, now))
      .filter((i): i is RoadIncident => i !== null)
      .sort(
        (a, b) =>
          IMPACT_WEIGHT[a.impact] - IMPACT_WEIGHT[b.impact] ||
          (a.startsAt ?? 0) - (b.startsAt ?? 0),
      );

    const view: RoadClosuresView = {
      status: 'ok',
      problem: null,
      current: all.filter((i) => !i.planned).slice(0, ROAD_CLOSURES.maxIncidents),
      planned: all.filter((i) => i.planned).slice(0, ROAD_CLOSURES.maxIncidents),
      radiusKm: ROAD_CLOSURES.radiusKm,
      fetchedAt: now,
      cached: false,
    };

    cache = { view, at: now };
    return NextResponse.json(view, {
      headers: {
        'Cache-Control': `public, s-maxage=${ROAD_CLOSURES.ttlSeconds}, stale-while-revalidate=${ROAD_CLOSURES.ttlSeconds * 2}`,
      },
    });
  } catch (err) {
    console.warn('[roads] TomTom fetch failed:', err);
    return problem('unreachable');
  } finally {
    clearTimeout(timer);
  }
}
