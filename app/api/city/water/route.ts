/**
 * GET /api/city/water — Johannesburg Water's own notices.
 *
 * Public and keyless. This is the official half of the water answer: planned
 * Rand Water shutdowns, restriction levels, the daily system update. The other
 * half — "is it off right now?" — is /api/city/reports?category=water, which
 * aggregates neighbours. Neither replaces the other, and the UI keeps them
 * visibly apart so nobody reads a week-old bulletin as live news.
 *
 * Notices are returned with their publish date and the app always says how old
 * the newest one is, because Johannesburg Water's posting rhythm is their own
 * and silence here does not mean the water is on.
 */

import { NextResponse } from 'next/server';
import { WATER_NOTICES } from '@/lib/data/cityConfig';
import type { WaterNoticesView } from '@/lib/types/city';
import { parseWaterFeed } from './waterFeed';

/** A failed fetch is re-checked sooner than a good one. */
const PROBLEM_CACHE_SECONDS = 300;

function respond(view: WaterNoticesView, seconds: number) {
  return NextResponse.json(view, {
    headers: {
      'Cache-Control': `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 2}`,
    },
  });
}

export async function GET() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(WATER_NOTICES.feedUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
      next: { revalidate: WATER_NOTICES.ttlSeconds },
    });

    if (!response.ok) {
      console.warn(`[water] feed returned ${response.status}`);
      return respond(
        {
          status: 'problem',
          problem: 'unreachable',
          notices: [],
          newestAt: null,
          headlineOnlyCount: 0,
          fetchedAt: Date.now(),
          sourceUrl: WATER_NOTICES.siteUrl,
        },
        PROBLEM_CACHE_SECONDS,
      );
    }

    const view = parseWaterFeed(await response.text(), Date.now());
    return respond(
      view,
      view.status === 'ok' ? WATER_NOTICES.ttlSeconds : PROBLEM_CACHE_SECONDS,
    );
  } catch (err) {
    console.warn('[water] feed failed:', err);
    return respond(
      {
        status: 'problem',
        problem: 'unreachable',
        notices: [],
        newestAt: null,
        headlineOnlyCount: 0,
        fetchedAt: Date.now(),
        sourceUrl: WATER_NOTICES.siteUrl,
      },
      PROBLEM_CACHE_SECONDS,
    );
  } finally {
    clearTimeout(timer);
  }
}
