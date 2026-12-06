/**
 * The provider registry — SERVER ONLY.
 *
 * Dispatches each configured provider to the adapter for its schema and
 * gathers the results. Three rules it enforces:
 *
 *  1. `Promise.allSettled`, not `Promise.all`. Five status pages means five
 *     chances for somebody else's outage to take this card down, and the
 *     provider most likely to be unreachable is the one having the incident
 *     you wanted to read about.
 *  2. A rejected adapter becomes a `failed: true` view rather than vanishing,
 *     so the UI can say "could not read this one" instead of quietly showing a
 *     shorter list.
 *  3. One in-process cache across all providers. Next's Data Cache already
 *     dedupes the fetches, but this also caps the work of normalising 780-odd
 *     Statuspage components on every cold request.
 */

import { NETWORK_CACHE, NETWORK_PROVIDERS } from '@/lib/data/cityConfig';
import type { NetworkProviderConfig } from '@/lib/data/cityConfig';
import type { NetworkProviderView } from '@/lib/types/city';
import { fetchAwsRss } from './awsRss';
import { fetchInstatus } from './instatus';
import { fetchStatuspage } from './statuspage';

function unreachable(provider: NetworkProviderConfig): NetworkProviderView {
  return {
    id: provider.id,
    name: provider.name,
    statusPageUrl: provider.statusPageUrl,
    audience: provider.audience,
    covers: provider.covers,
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

function adapterFor(provider: NetworkProviderConfig): Promise<NetworkProviderView> {
  switch (provider.kind) {
    case 'instatus':
      return fetchInstatus(provider);
    case 'statuspage':
      return fetchStatuspage(provider);
    case 'aws-rss':
      return fetchAwsRss(provider);
    default:
      return Promise.resolve(unreachable(provider));
  }
}

interface CacheEntry {
  at: number;
  providers: NetworkProviderView[];
}

let cache: CacheEntry | null = null;

export async function fetchAllProviders(): Promise<{
  providers: NetworkProviderView[];
  cached: boolean;
  fetchedAt: number;
}> {
  const now = Date.now();
  if (cache && now - cache.at < NETWORK_CACHE.seconds * 1000) {
    return { providers: cache.providers, cached: true, fetchedAt: cache.at };
  }

  const settled = await Promise.allSettled(NETWORK_PROVIDERS.map(adapterFor));

  const providers = settled.map((result, index) => {
    if (result.status === 'fulfilled') return result.value;
    console.warn(
      `[network] adapter threw for ${NETWORK_PROVIDERS[index].id}:`,
      result.reason,
    );
    return unreachable(NETWORK_PROVIDERS[index]);
  });

  cache = { at: now, providers };
  return { providers, cached: false, fetchedAt: now };
}
