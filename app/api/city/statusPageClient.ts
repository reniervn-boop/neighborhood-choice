/**
 * Instatus v3 status-page client — SERVER ONLY.
 *
 * Reads the two public endpoints every Instatus page exposes:
 *   `/v3/summary.json`     page badge + open incidents and maintenances
 *   `/v3/components.json`  per-component health, optionally nested
 *
 * No key, no quota, no secret — it lives under `app/api/city/` only so that
 * it sits beside the ESP client it mirrors, and so the fetches happen on the
 * server where one cached call serves the whole suburb.
 *
 * ── The one piece of real judgement in here ─────────────────────────────────
 * `summary.json` carries a page-level badge, and it is tempting to render it
 * directly. Do not. On the day this was written Atomic's badge read
 * `ONEPARTIALOUTAGE` while every fibre network, every upstream NAP and the
 * Atomic core were OPERATIONAL — the badge was red because their support chat
 * was down. `classify()` below splits components into "affects getting online"
 * and "affects reaching the help desk", and the headline is derived from the
 * first group only. See the commentary on NetworkHealth in lib/types/city.ts.
 */

import { NETWORK_CACHE, type NetworkProviderConfig } from '@/lib/data/cityConfig';
import type {
  NetworkComponent,
  NetworkHealth,
  NetworkIncident,
  NetworkProviderView,
} from '@/lib/types/city';

// ─── Raw upstream shapes ─────────────────────────────────────────────────────
// Verified 2026-12-06 against https://status.atomic.co.za/v3/*.json
//
// NOTE: `activeMaintenances` and `recentlyResolvedIncidents` are ABSENT from
// the payload when empty — they are not sent as `[]`. Every read of them has
// to tolerate undefined, which is why `asArray` exists below.

interface RawComponent {
  id?: string;
  name?: string;
  status?: string;
  isParent?: boolean;
  children?: RawComponent[];
}

interface RawIncident {
  id?: string;
  name?: string;
  status?: string;
  impact?: string;
  started?: string;
  start?: string;
  url?: string;
  updatedAt?: string;
  lastUpdate?: { message?: string; createdAt?: string };
}

interface RawSummary {
  page?: { name?: string; url?: string; status?: string };
  activeIncidents?: RawIncident[];
  activeMaintenances?: RawIncident[];
  recentlyResolvedIncidents?: RawIncident[];
}

interface RawComponents {
  components?: RawComponent[];
}

type Provider = NetworkProviderConfig;

// ─── Small helpers ───────────────────────────────────────────────────────────

function asArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Map Instatus's status vocabulary onto ours.
 *
 * Unknown values deliberately become 'unknown' rather than 'operational':
 * inventing good news is the one failure this card must not have.
 */
function toHealth(raw: string | undefined): NetworkHealth {
  switch ((raw ?? '').toUpperCase()) {
    case 'OPERATIONAL':
      return 'operational';
    case 'DEGRADEDPERFORMANCE':
      return 'degraded';
    case 'PARTIALOUTAGE':
      return 'partial-outage';
    case 'MAJOROUTAGE':
      return 'major-outage';
    case 'UNDERMAINTENANCE':
      return 'maintenance';
    default:
      return 'unknown';
  }
}

/** Worst-first, so `worst()` can fold a list down to one headline. */
const SEVERITY: Record<NetworkHealth, number> = {
  'major-outage': 5,
  'partial-outage': 4,
  degraded: 3,
  maintenance: 2,
  unknown: 1,
  operational: 0,
};

export function worst(values: NetworkHealth[]): NetworkHealth {
  if (values.length === 0) return 'unknown';
  return values.reduce((a, b) => (SEVERITY[b] > SEVERITY[a] ? b : a));
}

/**
 * Strip a decorative leading emoji from a component name.
 *
 * Atomic prefixes every component with one ("🐙 Octotel Fibre"). They are
 * charming on their own page and noise next to our own status dots, and they
 * wreck alignment in a list. The name itself is never otherwise altered.
 */
function cleanName(raw: string): string {
  return raw
    .replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}️‍\s]+/u, '')
    .trim();
}

function toEpoch(value: string | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

// ─── Classification: connectivity vs support ─────────────────────────────────

/**
 * Does this component answer "is my internet down" or "can I reach them"?
 *
 * Matches the component's own name and its parent group's name against the
 * provider's `supportMatchers`. Group first, because Atomic's grouping
 * ("Atomic Systems") is the reliable signal and the individual names
 * ("Website") are the ambiguous ones.
 */
function isSupport(
  provider: Provider,
  name: string,
  group: string | null,
): boolean {
  const haystack = `${group ?? ''} ${name}`.toLowerCase();
  return provider.supportMatchers.some((m) => haystack.includes(m));
}

/** Flatten Instatus's one level of nesting, remembering the parent's name. */
function flatten(raw: RawComponent[]): { component: RawComponent; group: string | null }[] {
  const out: { component: RawComponent; group: string | null }[] = [];
  for (const c of raw) {
    const children = asArray(c.children);
    if (children.length > 0) {
      // A parent's own status is just the roll-up of its children, so keeping
      // it would double-count it in `worst()`. The children carry the detail.
      const groupName = cleanName(c.name ?? '');
      for (const child of children) out.push({ component: child, group: groupName });
    } else {
      out.push({ component: c, group: null });
    }
  }
  return out;
}

function toIncident(raw: RawIncident, kind: 'incident' | 'maintenance'): NetworkIncident | null {
  const id = raw.id?.trim();
  const name = raw.name?.trim();
  if (!id || !name) return null;
  const startedAt = toEpoch(raw.started) ?? toEpoch(raw.start);
  if (startedAt === null) return null;
  return {
    id,
    name,
    impact: toHealth(raw.impact),
    stage: raw.status?.trim() || null,
    startedAt,
    updatedAt: toEpoch(raw.updatedAt),
    lastMessage: raw.lastUpdate?.message?.trim() || null,
    url: raw.url?.trim() || null,
    kind,
  };
}

// ─── Fetching ────────────────────────────────────────────────────────────────

async function getJson<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_CACHE.timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      next: { revalidate: NETWORK_CACHE.seconds },
    });
    if (!response.ok) {
      console.warn(`[network] ${url} returned ${response.status}`);
      return null;
    }
    return (await response.json()) as T;
  } catch (err) {
    console.warn(`[network] ${url} failed:`, err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Read one provider's status page.
 *
 * Never throws and never returns null: a provider that cannot be reached comes
 * back with `failed: true` and 'unknown' health, so one dead status page
 * cannot take the card down for the others.
 */
export async function fetchProvider(provider: Provider): Promise<NetworkProviderView> {
  const [summary, componentsPayload] = await Promise.all([
    getJson<RawSummary>(provider.summaryUrl),
    getJson<RawComponents>(provider.componentsUrl),
  ]);

  const base = {
    id: provider.id,
    name: provider.name,
    statusPageUrl: provider.statusPageUrl,
  };

  const rawComponents = asArray(componentsPayload?.components);
  const connectivityComponents: NetworkComponent[] = [];
  const supportComponents: NetworkComponent[] = [];

  for (const { component, group } of flatten(rawComponents)) {
    const name = cleanName(component.name ?? '');
    if (!name) continue;
    const entry: NetworkComponent = {
      id: component.id ?? `${provider.id}-${name}`,
      name,
      status: toHealth(component.status),
      group,
    };
    if (isSupport(provider, name, group)) supportComponents.push(entry);
    else connectivityComponents.push(entry);
  }

  const incidents = [
    ...asArray(summary?.activeIncidents).map((i) => toIncident(i, 'incident')),
    ...asArray(summary?.activeMaintenances).map((i) => toIncident(i, 'maintenance')),
  ].filter((i): i is NetworkIncident => i !== null);

  // Both endpoints down: say so rather than reporting a healthy-looking card
  // built from nothing.
  const failed = summary === null && componentsPayload === null;

  return {
    ...base,
    connectivity: failed
      ? 'unknown'
      : worst(connectivityComponents.map((c) => c.status)),
    support: failed ? 'unknown' : worst(supportComponents.map((c) => c.status)),
    connectivityComponents,
    supportComponents,
    incidents,
    failed,
  };
}
