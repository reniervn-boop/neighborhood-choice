/**
 * Instatus v3 adapter — Atomic Network, Network Platforms.
 *
 * Two endpoints: `/v3/summary.json` for the page badge and open incidents,
 * `/v3/components.json` for per-component health, nested one level deep.
 *
 * ── The judgement call this adapter encodes ─────────────────────────────────
 * `summary.json` carries a page-level badge and it is tempting to render it.
 * Do not. On the day this was written Atomic's badge read ONEPARTIALOUTAGE
 * while every fibre network, every upstream NAP and the Atomic core were
 * OPERATIONAL — the badge was red because their support chat was down.
 * `classify()` splits components into the path to the house and the help desk,
 * and the headline comes from the first group only.
 */

import type { NetworkProviderConfig } from '@/lib/data/cityConfig';
import type {
  NetworkComponent,
  NetworkIncident,
  NetworkProviderView,
  NetworkSegment,
} from '@/lib/types/city';
import {
  asArray,
  cleanName,
  getJson,
  summarise,
  toEpoch,
  toHealth,
  worst,
} from './shared';

// ─── Raw upstream shapes ─────────────────────────────────────────────────────
// Verified 2026-12-06 against status.atomic.co.za and
// status.networkplatforms.co.za.
//
// NOTE: `activeMaintenances` and `recentlyResolvedIncidents` are ABSENT from
// the payload when empty — they are not sent as `[]`. Every read of them has
// to tolerate undefined, which is why `asArray` exists.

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

/**
 * Which link in the house→internet chain does this component sit on?
 *
 * Order of checks matters: support wins outright, then the last-mile fibre
 * network, then upstream. Anything connectivity-related that matches neither
 * is the provider's own core, which is the right default — a component they
 * bother to publish and do not label as fibre or peering is theirs.
 */
function classify(
  provider: NetworkProviderConfig,
  name: string,
  group: string | null,
): NetworkSegment {
  const haystack = `${group ?? ''} ${name}`.toLowerCase();
  const hit = (list: readonly string[] | undefined) =>
    (list ?? []).some((m) => haystack.includes(m));
  if (hit(provider.supportMatchers)) return 'support';
  if (hit(provider.fibreMatchers)) return 'fibre';
  if (hit(provider.upstreamMatchers)) return 'upstream';
  return 'core';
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

export async function fetchInstatus(
  provider: NetworkProviderConfig,
): Promise<NetworkProviderView> {
  const [summary, componentsPayload] = await Promise.all([
    getJson<RawSummary>(provider.summaryUrl),
    provider.componentsUrl
      ? getJson<RawComponents>(provider.componentsUrl)
      : Promise.resolve(null),
  ]);

  const connectivityComponents: NetworkComponent[] = [];
  const supportComponents: NetworkComponent[] = [];

  for (const { component, group } of flatten(asArray(componentsPayload?.components))) {
    const name = cleanName(component.name ?? '');
    if (!name) continue;
    const segment = classify(provider, name, group);
    const entry: NetworkComponent = {
      id: component.id ?? `${provider.id}-${name}`,
      name,
      status: toHealth(component.status),
      group,
      segment,
    };
    if (segment === 'support') supportComponents.push(entry);
    else connectivityComponents.push(entry);
  }

  // House-outwards. A segment with no components is dropped rather than drawn
  // as an empty node: not every provider publishes all three.
  const chain = (['fibre', 'core', 'upstream'] as const)
    .map((s) => summarise(s, connectivityComponents))
    .filter((s) => s.total > 0);

  const incidents = [
    ...asArray(summary?.activeIncidents).map((i) => toIncident(i, 'incident')),
    ...asArray(summary?.activeMaintenances).map((i) => toIncident(i, 'maintenance')),
  ].filter((i): i is NetworkIncident => i !== null);

  // Both endpoints down: say so rather than reporting a healthy-looking card
  // built from nothing.
  const failed = summary === null && componentsPayload === null;

  return {
    id: provider.id,
    name: provider.name,
    statusPageUrl: provider.statusPageUrl,
    audience: provider.audience,
    covers: provider.covers,
    summaryText: null,
    connectivity: failed ? 'unknown' : worst(connectivityComponents.map((c) => c.status)),
    support: failed ? 'unknown' : worst(supportComponents.map((c) => c.status)),
    connectivityComponents,
    supportComponents,
    chain,
    incidents,
    failed,
  };
}
