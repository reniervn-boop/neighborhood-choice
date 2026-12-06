/**
 * GET /api/city/network — ISP status for the City screen.
 *
 * Public, like /api/city/loadshedding: knowing whether the fibre is down is
 * not private, and a resident whose internet is broken is exactly the person
 * who should not have to sign in first.
 *
 * No key and no quota here, so the caching is politeness rather than
 * protection — see NETWORK_CACHE in lib/data/cityConfig.ts.
 */

import { NextResponse } from 'next/server';
import { NETWORK_CACHE, NETWORK_PROVIDERS } from '@/lib/data/cityConfig';
import type { NetworkStatusView } from '@/lib/types/city';
import { fetchProvider } from '../statusPageClient';

function respond(view: NetworkStatusView, maxAgeSeconds: number) {
  return NextResponse.json(view, {
    headers: {
      'Cache-Control': `public, s-maxage=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 4}`,
    },
  });
}

/** A problem is worth re-checking sooner than a healthy reading. */
const PROBLEM_CACHE_SECONDS = 60;

export async function GET() {
  const now = Date.now();

  if (NETWORK_PROVIDERS.length === 0) {
    return respond(
      {
        status: 'problem',
        problem: 'not-configured',
        providers: [],
        fetchedAt: now,
        cached: false,
      },
      PROBLEM_CACHE_SECONDS,
    );
  }

  // One slow provider must not hold up the rest, and none of them can throw:
  // fetchProvider always resolves to a view.
  const providers = await Promise.all(NETWORK_PROVIDERS.map((p) => fetchProvider(p)));

  const everyProviderFailed = providers.every((p) => p.failed);

  return respond(
    {
      status: everyProviderFailed ? 'problem' : 'ok',
      problem: everyProviderFailed ? 'unreachable' : null,
      providers,
      fetchedAt: now,
      cached: false,
    },
    everyProviderFailed ? PROBLEM_CACHE_SECONDS : NETWORK_CACHE.seconds,
  );
}
