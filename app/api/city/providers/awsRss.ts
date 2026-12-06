/**
 * AWS Service Health RSS adapter.
 *
 * AWS publishes no component list and no machine-readable overall status — just
 * an RSS feed of events at `status.aws.amazon.com/rss/all.rss`. So this adapter
 * produces incidents only, and derives an overall status from whether any of
 * them are recent.
 *
 * ── The trap in this feed ───────────────────────────────────────────────────
 * It is a history, not a list of open problems. The first item in it was dated
 * 15 September when this was written — nearly three months old. Rendering the
 * newest item as "current" would have put a permanent, long-finished AWS
 * outage on a Johannesburg neighbourhood app. Items are therefore filtered to
 * NETWORK_CACHE.awsRecentMs, and anything older is dropped rather than shown.
 *
 * ── Why parse XML by hand ───────────────────────────────────────────────────
 * The build contract forbids adding dependencies, so there is no XML parser
 * available and `DOMParser` does not exist on the server. The feed is a flat,
 * machine-generated RSS 2.0 document with no nesting inside <item>, which is
 * the one shape a regex can read safely. Anything it cannot parse is skipped,
 * never guessed at.
 */

import { NETWORK_CACHE } from '@/lib/data/cityConfig';
import type { NetworkProviderConfig } from '@/lib/data/cityConfig';
import type { NetworkIncident, NetworkProviderView } from '@/lib/types/city';
import { getText, toEpoch } from './shared';

/** Pull one tag's text out of an <item>, unwrapping CDATA. */
function tag(block: string, name: string): string | null {
  const match = block.match(
    new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'),
  );
  if (!match) return null;
  return match[1]
    .replace(/^\s*<!\[CDATA\[/, '')
    .replace(/\]\]>\s*$/, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * AWS says so in the title when an event is over, e.g.
 * "Service disruption: Increased Error Rates" vs "...[RESOLVED]".
 */
function looksResolved(title: string, body: string): boolean {
  const haystack = `${title} ${body}`.toLowerCase();
  return (
    haystack.includes('[resolved]') ||
    haystack.includes('service is operating normally') ||
    haystack.includes('resolved and the service is operating normally')
  );
}

export async function fetchAwsRss(
  provider: NetworkProviderConfig,
): Promise<NetworkProviderView> {
  const xml = await getText(provider.summaryUrl, 'application/rss+xml, text/xml');

  const base = {
    id: provider.id,
    name: provider.name,
    statusPageUrl: provider.statusPageUrl,
    audience: provider.audience,
    covers: provider.covers,
    support: 'operational' as const,
    supportComponents: [],
    connectivityComponents: [],
    chain: [],
  };

  if (!xml) {
    return {
      ...base,
      summaryText: null,
      connectivity: 'unknown',
      incidents: [],
      failed: true,
    };
  }

  const cutoff = Date.now() - NETWORK_CACHE.awsRecentMs;
  const incidents: NetworkIncident[] = [];

  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const block = match[1];
    const title = tag(block, 'title');
    const published = toEpoch(tag(block, 'pubDate') ?? undefined);
    if (!title || published === null) continue;
    if (published < cutoff) continue; // history, not news — see the note above

    const body = tag(block, 'description') ?? '';
    if (looksResolved(title, body)) continue;

    incidents.push({
      id: tag(block, 'guid') ?? `${provider.id}-${published}`,
      name: title,
      // The feed carries no severity field, so this does not pretend to know.
      impact: 'unknown',
      stage: null,
      startedAt: published,
      updatedAt: published,
      lastMessage: body || null,
      url: tag(block, 'link'),
      kind: 'incident',
    });
  }

  return {
    ...base,
    summaryText:
      incidents.length === 0 ? 'No events in the last 24 hours' : null,
    // No components to read, so the only honest signal is whether AWS has
    // posted anything recently.
    connectivity: incidents.length > 0 ? 'degraded' : 'operational',
    incidents,
    failed: false,
  };
}
