/**
 * Atlassian Statuspage v2 adapter — Cloudflare, DigitalOcean.
 *
 * One endpoint does everything: `/api/v2/summary.json` carries the overall
 * indicator, every component, open incidents and scheduled maintenances.
 *
 * ── Why this adapter throws most of the payload away ────────────────────────
 * Cloudflare's summary is 224 KB with 487 components — every data centre it
 * runs. DigitalOcean's is 98 KB with 295. Passing either through to a phone on
 * mobile data would be indefensible, and nobody in this suburb wants a
 * per-city breakdown of Cloudflare's edge.
 *
 * Statuspage marks roll-up rows with `group: true`, and those are exactly the
 * right granularity: 8 rows for Cloudflare (its regions and its product
 * suite), 19 for DigitalOcean. Everything else is dropped, along with
 * resolved incidents and completed maintenances.
 *
 * These providers are `audience: 'internet'`, so nothing here can reach the
 * "is my line down" headline. See NetworkAudience in lib/data/cityConfig.ts.
 */

import type { NetworkProviderConfig } from '@/lib/data/cityConfig';
import type {
  NetworkComponent,
  NetworkIncident,
  NetworkProviderView,
} from '@/lib/types/city';
import { NETWORK_CACHE } from '@/lib/data/cityConfig';
import { asArray, getJson, toEpoch, toHealth, worst } from './shared';

// ─── Raw upstream shapes ─────────────────────────────────────────────────────
// Verified 2026-12-06 against cloudflarestatus.com and status.digitalocean.com.

interface RawComponent {
  id?: string;
  name?: string;
  status?: string;
  /** True when this row is a roll-up of other components. */
  group?: boolean;
  group_id?: string | null;
}

interface RawIncidentUpdate {
  body?: string;
  created_at?: string;
}

interface RawIncident {
  id?: string;
  name?: string;
  status?: string;
  impact?: string;
  created_at?: string;
  started_at?: string;
  scheduled_for?: string;
  updated_at?: string;
  shortlink?: string;
  incident_updates?: RawIncidentUpdate[];
}

interface RawSummary {
  page?: { name?: string; url?: string };
  status?: { indicator?: string; description?: string };
  components?: RawComponent[];
  incidents?: RawIncident[];
  scheduled_maintenances?: RawIncident[];
}

/** Statuspage says `resolved`/`completed` when something is over. */
const CLOSED = new Set(['resolved', 'completed', 'postmortem']);

function toIncident(
  raw: RawIncident,
  kind: 'incident' | 'maintenance',
): NetworkIncident | null {
  const id = raw.id?.trim();
  const name = raw.name?.trim();
  if (!id || !name) return null;
  if (CLOSED.has((raw.status ?? '').toLowerCase())) return null;

  const startedAt =
    toEpoch(raw.started_at) ?? toEpoch(raw.scheduled_for) ?? toEpoch(raw.created_at);
  if (startedAt === null) return null;

  // Updates are newest-first on Statuspage.
  const latest = asArray(raw.incident_updates)[0];

  return {
    id,
    name,
    impact: toHealth(raw.impact),
    stage: raw.status?.trim() || null,
    startedAt,
    updatedAt: toEpoch(raw.updated_at),
    lastMessage: latest?.body?.trim() || null,
    url: raw.shortlink?.trim() || null,
    kind,
  };
}

export async function fetchStatuspage(
  provider: NetworkProviderConfig,
): Promise<NetworkProviderView> {
  const summary = await getJson<RawSummary>(provider.summaryUrl);

  const base = {
    id: provider.id,
    name: provider.name,
    statusPageUrl: provider.statusPageUrl,
    audience: provider.audience,
    covers: provider.covers,
  };

  if (!summary) {
    return {
      ...base,
      summaryText: null,
      connectivity: 'unknown',
      support: 'unknown',
      connectivityComponents: [],
      supportComponents: [],
      chain: [],
      incidents: [],
      failed: true,
    };
  }

  // Roll-up rows only. See the note at the top of this file.
  const components: NetworkComponent[] = asArray(summary.components)
    .filter((c) => c.group === true && (c.name ?? '').trim())
    .map((c) => ({
      id: c.id ?? `${provider.id}-${c.name}`,
      name: (c.name ?? '').trim(),
      status: toHealth(c.status),
      group: null,
      segment: 'core' as const,
    }));

  // Scheduled maintenance is only carried for providers on the path to this
  // house. For the wider-internet ones it is somebody else's maintenance
  // calendar for another continent — Cloudflare alone returned 25 such
  // entries, for cities like Atlanta and Toronto, and they were most of the
  // response body. A resident wants to know whether a chunk of the web is
  // broken right now, not when a data centre in Georgia is being patched.
  const wantsMaintenance = provider.audience === 'line';

  const incidents = [
    ...asArray(summary.incidents).map((i) => toIncident(i, 'incident')),
    ...(wantsMaintenance
      ? asArray(summary.scheduled_maintenances).map((i) => toIncident(i, 'maintenance'))
      : []),
  ]
    .filter((i): i is NetworkIncident => i !== null)
    // Newest first, then capped — see NETWORK_CACHE.maxIncidents.
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, NETWORK_CACHE.maxIncidents);

  // Prefer the provider's own overall indicator — unlike Instatus, Statuspage's
  // indicator is computed from the components rather than from anything to do
  // with their help desk, so it is trustworthy here. Fall back to the roll-up.
  const indicated = toHealth(summary.status?.indicator);
  const fromComponents = worst(components.map((c) => c.status));

  return {
    ...base,
    summaryText: summary.status?.description?.trim() || null,
    connectivity: indicated === 'unknown' ? fromComponents : indicated,
    support: 'operational',
    connectivityComponents: components,
    supportComponents: [],
    // No chain: these providers are not on the path to the house, and drawing
    // one would imply they were.
    chain: [],
    incidents,
    failed: false,
  };
}
