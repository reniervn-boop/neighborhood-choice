/**
 * Pieces every status-page adapter needs — SERVER ONLY.
 *
 * Three providers publish three different schemas (Instatus v3, Atlassian
 * Statuspage v2, an RSS feed). What they have in common is small and lives
 * here, so each adapter is only the part that is genuinely different.
 */

import { NETWORK_CACHE } from '@/lib/data/cityConfig';
import type { NetworkHealth, NetworkSegmentSummary, NetworkSegment, NetworkComponent } from '@/lib/types/city';

/**
 * How this app identifies itself when it reads somebody else's status page.
 *
 * Node sends no `User-Agent` at all unless one is set, and a request with no
 * UA is one of the oldest things a WAF blocks. Network Platforms' page sits
 * behind Cloudflare and returned **403 to the Vercel function** on 2026-12-06
 * while answering the same two URLs fine from a South African laptop — so the
 * card read "Unreadable" in production and nowhere else.
 *
 * Deliberately a plain identifier and a contact URL, not a spoofed browser
 * string: the point is to be a recognisable, blockable, well-behaved client,
 * not to sneak past a rule somebody meant to apply. If this is still refused
 * the block is on the IP rather than the agent, and the honest answer is to
 * keep saying "Unreadable" rather than to work around it.
 *
 * No personal or committee details belong in here — it goes to third parties.
 */
const CLIENT_UA = 'SX7RA-Neighbourhood-App/1.0 (+https://neighborhood-choice.vercel.app)';

export function asArray<T>(value: T[] | undefined | null): T[] {
  return Array.isArray(value) ? value : [];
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
 * Map a provider's status vocabulary onto ours.
 *
 * Handles both Instatus (`PARTIALOUTAGE`) and Statuspage (`partial_outage`)
 * spellings, because the only difference between them is punctuation and case.
 *
 * Unknown values deliberately become 'unknown' rather than 'operational':
 * inventing good news is the one failure this card must not have.
 */
export function toHealth(raw: string | undefined): NetworkHealth {
  const key = (raw ?? '').toUpperCase().replace(/[_\-\s]/g, '');
  switch (key) {
    case 'OPERATIONAL':
    case 'NONE':
    case 'UP':
    case 'RESOLVED':
      return 'operational';
    case 'DEGRADEDPERFORMANCE':
    case 'MINOR':
      return 'degraded';
    case 'PARTIALOUTAGE':
    case 'MAJOR':
      return 'partial-outage';
    case 'MAJOROUTAGE':
    case 'CRITICAL':
      return 'major-outage';
    case 'UNDERMAINTENANCE':
    case 'MAINTENANCE':
      return 'maintenance';
    default:
      return 'unknown';
  }
}

/**
 * Strip a decorative leading emoji from a component name.
 *
 * Atomic prefixes every component with one ("🐙 Octotel Fibre"). They are
 * charming on their own page and noise next to our own status dots, and they
 * wreck alignment in a list. The name itself is never otherwise altered.
 */
export function cleanName(raw: string): string {
  return raw
    .replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}️‍\s]+/u, '')
    .trim();
}

export function toEpoch(value: string | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** Roll a segment's components up into one node of the chain diagram. */
export function summarise(
  segment: NetworkSegment,
  components: NetworkComponent[],
): NetworkSegmentSummary {
  const mine = components.filter((c) => c.segment === segment);
  return {
    segment,
    status: worst(mine.map((c) => c.status)),
    okCount: mine.filter((c) => c.status === 'operational').length,
    total: mine.length,
    troubled: mine.filter((c) => c.status !== 'operational').map((c) => c.name),
  };
}

/** Fetch and parse JSON, or null. Never throws. */
export async function getJson<T>(url: string): Promise<T | null> {
  const text = await getText(url, 'application/json');
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    console.warn(`[network] ${url} was not valid JSON:`, err);
    return null;
  }
}

/** Fetch raw text (used by the RSS adapter), or null. Never throws. */
export async function getText(url: string, accept: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NETWORK_CACHE.timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: accept, 'User-Agent': CLIENT_UA },
      next: { revalidate: NETWORK_CACHE.seconds },
    });
    if (!response.ok) {
      console.warn(`[network] ${url} returned ${response.status}`);
      return null;
    }
    return await response.text();
  } catch (err) {
    console.warn(`[network] ${url} failed:`, err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
