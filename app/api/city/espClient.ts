/**
 * EskomSePush (ESP) Business API 3.1 client — SERVER ONLY.
 *
 * This module reads `ESKOMSEPUSH_API_KEY`. It must never be imported from a
 * client component: the licence key must not reach a browser. It lives under
 * `app/api/city/` rather than `lib/` so that is obvious from the path, and
 * because ESP's own terms say not to embed the token in client-side code.
 *
 * ── Why the caching is this aggressive ──────────────────────────────────────
 * ESP meters by "API credits", typically daily, and the smaller plans are very
 * small (Personal 50/day, Professional 200/day — verified from the live spec on
 * 2026-12-06). One resident opening the app must not cost one credit, or a
 * suburb of 400 houses empties the day's quota before breakfast and the card
 * goes dark for everyone.
 *
 * Three layers, cheapest first:
 *   1. Module memory — one serverless instance serving many residents.
 *   2. Next's Data Cache (`next: { revalidate }`) — shared across instances
 *      and across cold starts on Vercel.
 *   3. `Cache-Control: s-maxage` on the route's response — the CDN answers
 *      most residents without invoking the function at all.
 *
 * NOTE ON FIRESTORE: the original plan was to cache in Firestore. A route
 * handler cannot write to Firestore in this project — there is no service
 * account credential (see the comment at the top of lib/server/verifyIdToken.ts)
 * and the client SDK would be writing unauthenticated, so rules reject it. The
 * three layers above achieve the same quota protection without a credential the
 * deployment does not have. See HANDOFF-A3.md.
 */

import {
  ESP_BASE_URL,
  ESP_CACHE,
  ESP_REPORTS,
  ESP_TOKEN_HEADER,
} from '@/lib/data/cityConfig';
import type { LoadSheddingProblem } from '@/lib/types/city';

// ─── Raw upstream shapes ─────────────────────────────────────────────────────
// Field names verified against https://developer.sepush.co.za/business/3.1/openapi.json

export interface EspStatusEntry {
  name?: string;
  stage?: string;
  stage_updated?: string;
  next_stages?: { stage?: string; stage_start_timestamp?: string }[];
}

export interface EspStatusResponse {
  status?: Record<string, EspStatusEntry>;
}

export interface EspScheduleResponse {
  name?: string;
  events?: { start?: string; end?: string; note?: string }[];
  schedule?: {
    days?: {
      date?: string;
      name?: string;
      schedule?: { name?: string; slots?: { start?: string; end?: string }[] }[];
    }[];
  };
}

export interface EspAreaResponse {
  id?: string;
  name?: string;
  province?: string;
  municipality?: string;
  schedules?: { id?: string; type?: string; auto_enabled?: boolean }[];
}

export interface EspAreasResponse {
  areas?: {
    id?: string;
    name?: string;
    province?: string;
    municipality?: string;
  }[];
}

/** Either the parsed body, or a classified reason we have nothing. */
export type EspResult<T> =
  | { ok: true; data: T; fromCache: boolean; fetchedAt: number }
  | { ok: false; problem: LoadSheddingProblem; fetchedAt: number };

// ─── Token ───────────────────────────────────────────────────────────────────

/** The licence key, or null when the deployment has not been given one. */
export function espToken(): string | null {
  const raw = process.env.ESKOMSEPUSH_API_KEY;
  if (!raw) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Whether load-shedding can be fetched at all. */
export function espConfigured(): boolean {
  return espToken() !== null;
}

// ─── TTLs (env-overridable, because they are a quota budget) ────────────────

function ttlFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  // A zero or negative TTL would mean "call ESP on every request", which is the
  // one thing this module exists to prevent. Ignore nonsense and keep the
  // default rather than honouring a value that empties the quota.
  if (!Number.isFinite(parsed) || parsed < 60) return fallback;
  return parsed;
}

export function statusTtlSeconds(): number {
  return ttlFromEnv('ESKOMSEPUSH_STATUS_TTL_SECONDS', ESP_CACHE.statusSeconds);
}

export function scheduleTtlSeconds(): number {
  return ttlFromEnv('ESKOMSEPUSH_SCHEDULE_TTL_SECONDS', ESP_CACHE.scheduleSeconds);
}

/**
 * The dial that matters most. `reports` costs **2 credits a call**, so at the
 * default two-hour TTL it is 24 of the 50 daily credits on its own — about
 * half the licence for one card. Raising this env var is the cheapest way to
 * buy quota headroom back without touching code: 14400 (four hours) halves
 * the line to 12 credits.
 */
export function reportsTtlSeconds(): number {
  return ttlFromEnv('ESKOMSEPUSH_REPORTS_TTL_SECONDS', ESP_REPORTS.ttlSeconds);
}

// ─── Quota tracking ──────────────────────────────────────────────────────────

/**
 * Credits left in the current quota period, from ESP's `x-ratelimit-remaining`
 * header. Null until the first successful call of this instance's life.
 */
let quotaRemaining: number | null = null;

export function lastKnownQuota(): number | null {
  return quotaRemaining;
}

function readQuota(response: Response): void {
  const raw = response.headers.get('x-ratelimit-remaining');
  if (!raw) return;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isFinite(parsed)) quotaRemaining = parsed;
}

// ─── Module-level memory cache ───────────────────────────────────────────────

interface CacheEntry {
  body: unknown;
  fetchedAt: number;
  expiresAt: number;
}

const memory = new Map<string, CacheEntry>();

function cacheGet(key: string): CacheEntry | null {
  return memory.get(key) ?? null;
}

function cachePut(key: string, body: unknown, ttlSeconds: number): void {
  const now = Date.now();
  memory.set(key, { body, fetchedAt: now, expiresAt: now + ttlSeconds * 1000 });
}

// ─── The one place that talks to ESP ─────────────────────────────────────────

/**
 * GET an ESP endpoint, honouring every cache layer and the quota floor.
 *
 * @param path        endpoint path, e.g. `status` or `schedule`
 * @param params      query string parameters (the token is NOT one of these)
 * @param ttlSeconds  how long a successful response stays fresh
 * @param metered     false for `?test=` calls, which ESP does not charge for
 */
export async function espGet<T>(
  path: string,
  params: Record<string, string>,
  ttlSeconds: number,
  metered = true,
): Promise<EspResult<T>> {
  const token = espToken();
  if (!token) {
    return { ok: false, problem: 'no-api-key', fetchedAt: Date.now() };
  }

  const query = new URLSearchParams(params).toString();
  const url = `${ESP_BASE_URL}/${path}${query ? `?${query}` : ''}`;
  const cacheKey = url;
  const now = Date.now();

  // Layer 1 — still fresh in this instance's memory.
  const cached = cacheGet(cacheKey);
  if (cached && cached.expiresAt > now) {
    return {
      ok: true,
      data: cached.body as T,
      fromCache: true,
      fetchedAt: cached.fetchedAt,
    };
  }

  // Quota floor — serve stale rather than spend the last few credits. Without
  // this a single runaway loop takes the card down for the whole suburb until
  // the quota resets at midnight UTC.
  if (
    metered &&
    quotaRemaining !== null &&
    quotaRemaining <= ESP_CACHE.quotaFloor
  ) {
    if (cached) {
      return {
        ok: true,
        data: cached.body as T,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
      };
    }
    return { ok: false, problem: 'quota-exhausted', fetchedAt: now };
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { [ESP_TOKEN_HEADER]: token },
      // Layer 2 — Next's Data Cache, shared across instances on Vercel.
      next: { revalidate: ttlSeconds },
    });
  } catch (err) {
    console.error('[city] ESP request failed', path, err);
    if (cached) {
      return {
        ok: true,
        data: cached.body as T,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
      };
    }
    return { ok: false, problem: 'unreachable', fetchedAt: now };
  }

  readQuota(response);

  if (!response.ok) {
    const problem: LoadSheddingProblem =
      response.status === 403
        ? 'key-rejected'
        : response.status === 429
          ? 'quota-exhausted'
          : 'unreachable';
    console.error(`[city] ESP ${path} returned ${response.status} (${problem})`);

    // A stale copy beats an empty card, and beats inventing one.
    if (cached) {
      return {
        ok: true,
        data: cached.body as T,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
      };
    }
    return { ok: false, problem, fetchedAt: now };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (err) {
    console.error('[city] ESP returned a body that is not JSON', path, err);
    if (cached) {
      return {
        ok: true,
        data: cached.body as T,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
      };
    }
    return { ok: false, problem: 'unreachable', fetchedAt: now };
  }

  cachePut(cacheKey, body, ttlSeconds);
  return { ok: true, data: body as T, fromCache: false, fetchedAt: Date.now() };
}

// ─── Typed wrappers ──────────────────────────────────────────────────────────

export function fetchStatus(): Promise<EspResult<EspStatusResponse>> {
  return espGet<EspStatusResponse>('status', {}, statusTtlSeconds());
}

export function fetchSchedule(
  scheduleId: string,
): Promise<EspResult<EspScheduleResponse>> {
  return espGet<EspScheduleResponse>(
    'schedule',
    { id: scheduleId },
    scheduleTtlSeconds(),
  );
}

/** Raw shape of `/reports` and `/reports_nearby`. Verified 2026-12-06. */
export interface EspReportsResponse {
  chats?: { body?: string; created?: string | null; active?: string | null }[];
  health?: { state?: string };
  metrics?: { current_reports?: number; window_minutes?: number };
  /**
   * Buckets are keyed by the category name, e.g.
   *   { start: "...", water: { off: 0, on: 1 } }
   * so the category has to be known to read them.
   */
  reports?: Record<string, unknown>[];
}

/**
 * Community outage reports for one area.
 *
 * **Costs 2 API credits a call**, not 1 — the most expensive thing this app
 * asks ESP for. See ESP_REPORTS in lib/data/cityConfig.ts for how that is
 * funded out of a 50-a-day licence before changing the TTL.
 */
export function fetchReports(
  areaId: string,
  category: string,
): Promise<EspResult<EspReportsResponse>> {
  return espGet<EspReportsResponse>(
    'reports',
    { id: areaId, category },
    reportsTtlSeconds(),
  );
}

export function searchAreas(
  text: string,
  lat?: number,
  lon?: number,
): Promise<EspResult<EspAreasResponse>> {
  const params: Record<string, string> = { text };
  if (lat !== undefined) params.lat = String(lat);
  if (lon !== undefined) params.lon = String(lon);
  // One-off committee lookup: cache for an hour so a fat-fingered double click
  // does not cost two credits.
  return espGet<EspAreasResponse>('areas_search', params, 3600);
}

export function areasNearby(
  lat: number,
  lon: number,
  radiusKm = 2,
): Promise<EspResult<EspAreasResponse>> {
  return espGet<EspAreasResponse>(
    'areas_nearby',
    { lat: String(lat), lon: String(lon), radius: String(radiusKm) },
    3600,
  );
}

export function fetchArea(areaId: string): Promise<EspResult<EspAreaResponse>> {
  return espGet<EspAreaResponse>('area', { id: areaId }, 86400);
}
