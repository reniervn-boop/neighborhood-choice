/**
 * GET /api/city/network — ISP and internet status for the City screen.
 *
 * Public, like /api/city/loadshedding: knowing whether the fibre is down is
 * not private, and a resident whose internet is broken is exactly the person
 * who should not have to sign in first.
 *
 * None of the five providers needs a key or has a quota, so the caching is
 * politeness and payload control rather than protection. See the registry in
 * ./providers/index.ts for how one dead status page is prevented from taking
 * the others down with it.
 */

import { NextResponse } from 'next/server';
import { NETWORK_CACHE, NETWORK_PROVIDERS } from '@/lib/data/cityConfig';
import type { NetworkStatusView } from '@/lib/types/city';
import { fetchAllProviders } from '../providers';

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
  if (NETWORK_PROVIDERS.length === 0) {
    return respond(
      {
        status: 'problem',
        problem: 'not-configured',
        providers: [],
        fetchedAt: Date.now(),
        cached: false,
      },
      PROBLEM_CACHE_SECONDS,
    );
  }

  const { providers, cached, fetchedAt } = await fetchAllProviders();

  // "Problem" means we cannot answer the question this card exists for, which
  // is about this house's line. A Cloudflare fetch failing is not that, so
  // only the `line` providers count towards it.
  const lineProviders = providers.filter((p) => p.audience === 'line');
  const everyLineProviderFailed =
    lineProviders.length > 0 && lineProviders.every((p) => p.failed);

  return respond(
    {
      status: everyLineProviderFailed ? 'problem' : 'ok',
      problem: everyLineProviderFailed ? 'unreachable' : null,
      providers,
      fetchedAt,
      cached,
    },
    everyLineProviderFailed ? PROBLEM_CACHE_SECONDS : NETWORK_CACHE.seconds,
  );
}
