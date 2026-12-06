/**
 * Load-shedding for this suburb's block.
 *
 * The browser calls this; the browser never calls EskomSePush. The licence key
 * stays on the server, which is both ESP's own licence condition and the only
 * way to keep the shared cache that makes the quota survive a whole suburb
 * refreshing at 06:00.
 *
 * It answers 200 with an honest `status: 'problem'` payload rather than an
 * error status when there is nothing to show. The card has to render something
 * truthful in every case, and making it read HTTP codes to decide which
 * sentence to print is how you end up with a hanging spinner instead.
 */

import { NextResponse } from 'next/server';
import { LOADSHEDDING, isLoadSheddingConfigured } from '@/lib/data/cityConfig';
import type { LoadSheddingView } from '@/lib/types/city';
import {
  espConfigured,
  fetchSchedule,
  fetchStatus,
  lastKnownQuota,
  statusTtlSeconds,
} from '../espClient';
import { buildView, problemView } from '../normalise';

function respond(view: LoadSheddingView, maxAgeSeconds: number) {
  return NextResponse.json(view, {
    headers: {
      // Layer 3 of the cache: the CDN serves most residents without ever
      // invoking this function, so a suburb-wide 06:00 rush costs nothing.
      'Cache-Control': `public, s-maxage=${maxAgeSeconds}, stale-while-revalidate=${maxAgeSeconds * 4}`,
    },
  });
}

/** Problems should not be cached for long — the committee is probably fixing them. */
const PROBLEM_CACHE_SECONDS = 60;

export async function GET() {
  // 1. No licence key on the server. This is the common case before the owner
  //    has signed up, and it must never look like "stage 0, all clear".
  if (!espConfigured()) {
    return respond(problemView('no-api-key'), PROBLEM_CACHE_SECONDS);
  }

  // 2. Key present, block not chosen yet. Do not spend a credit to find out.
  if (!isLoadSheddingConfigured()) {
    return respond(problemView('no-area-configured'), PROBLEM_CACHE_SECONDS);
  }

  const statusResult = await fetchStatus();
  if (!statusResult.ok) {
    return respond(
      problemView(statusResult.problem, lastKnownQuota()),
      PROBLEM_CACHE_SECONDS,
    );
  }

  const scheduleResult = await fetchSchedule(LOADSHEDDING.scheduleId);

  // The stage alone is still worth showing if the schedule call failed — "stage
  // 3 nationally, we could not reach the times for your block" is honest and
  // useful. `buildView` with a null schedule produces exactly that: a stage,
  // and no slots.
  const view = buildView({
    status: statusResult.data,
    schedule: scheduleResult.ok ? scheduleResult.data : null,
    municipalityKey: LOADSHEDDING.municipalityKey,
    blockLabel: LOADSHEDDING.blockLabel,
    fetchedAt: statusResult.fetchedAt,
    cached: statusResult.fromCache || (scheduleResult.ok && scheduleResult.fromCache),
    quotaRemaining: lastKnownQuota(),
  });

  return respond(view, statusTtlSeconds());
}
