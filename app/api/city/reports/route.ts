/**
 * GET /api/city/reports?category=water — community outage reports.
 *
 * The first thing in this app that can answer "is the water off, or is it just
 * my house?" without waiting for a committee member to post a notice. ESP
 * aggregates neighbours pressing "it's off" in their own app, per half hour,
 * per area.
 *
 * Costs 2 API credits a call against a 50-a-day licence — the most expensive
 * endpoint here. ESP_REPORTS in lib/data/cityConfig.ts holds the budget this
 * is funded from; read it before touching the TTL.
 */

import { NextResponse } from 'next/server';
import { LOADSHEDDING } from '@/lib/data/cityConfig';
import type {
  CommunityReportsView,
  ReportBucket,
  ReportChat,
  ReportsHealth,
} from '@/lib/types/city';
import { fetchReports, lastKnownQuota, reportsTtlSeconds } from '../espClient';

const CATEGORIES = ['water', 'electricity', 'internet'] as const;
type Category = (typeof CATEGORIES)[number];

function isCategory(value: string | null): value is Category {
  return value !== null && (CATEGORIES as readonly string[]).includes(value);
}

function toHealth(raw: string | undefined): ReportsHealth {
  switch ((raw ?? '').toUpperCase()) {
    case 'HEALTHY':
      return 'healthy';
    case 'DEGRADED':
      return 'degraded';
    case 'CRITICAL':
      return 'critical';
    default:
      return 'unknown';
  }
}

function toEpoch(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function problemResponse(
  category: Category,
  problem: CommunityReportsView['problem'],
): NextResponse {
  const view: CommunityReportsView = {
    status: 'problem',
    problem,
    category,
    health: 'unknown',
    currentReports: 0,
    windowMinutes: null,
    buckets: [],
    chats: [],
    fetchedAt: Date.now(),
    cached: false,
    quotaRemaining: lastKnownQuota(),
  };
  // Deliberately 60s and not the reports TTL: a problem is worth re-checking
  // soon, and none of these paths has spent a credit.
  return NextResponse.json(view, {
    headers: { 'Cache-Control': 'public, s-maxage=60' },
  });
}

export async function GET(request: Request) {
  const requested = new URL(request.url).searchParams.get('category');
  const category: Category = isCategory(requested) ? requested : 'water';

  if (!LOADSHEDDING.areaId) return problemResponse(category, 'no-area-configured');

  const result = await fetchReports(LOADSHEDDING.areaId, category);
  if (!result.ok) return problemResponse(category, result.problem);

  const raw = result.data;

  // Buckets are keyed by the category name, so the category has to be known to
  // read them: { start: "...", water: { off: 0, on: 1 } }.
  const buckets: ReportBucket[] = (raw.reports ?? [])
    .map((entry): ReportBucket | null => {
      const start = toEpoch(entry.start as string | undefined);
      const counts = entry[category] as { off?: number; on?: number } | undefined;
      if (start === null || !counts) return null;
      return {
        start,
        off: Number.isFinite(counts.off) ? Number(counts.off) : 0,
        on: Number.isFinite(counts.on) ? Number(counts.on) : 0,
      };
    })
    .filter((b): b is ReportBucket => b !== null)
    .sort((a, b) => b.start - a.start);

  const chats: ReportChat[] = (raw.chats ?? [])
    .map((c): ReportChat | null => {
      const body = c.body?.trim();
      if (!body) return null;
      return { body, createdAt: toEpoch(c.created), activeAt: toEpoch(c.active) };
    })
    .filter((c): c is ReportChat => c !== null);

  const view: CommunityReportsView = {
    status: 'ok',
    problem: null,
    category,
    health: toHealth(raw.health?.state),
    currentReports: Number.isFinite(raw.metrics?.current_reports)
      ? Number(raw.metrics?.current_reports)
      : 0,
    windowMinutes: Number.isFinite(raw.metrics?.window_minutes)
      ? Number(raw.metrics?.window_minutes)
      : null,
    buckets,
    chats,
    fetchedAt: result.fetchedAt,
    cached: result.fromCache === true,
    quotaRemaining: lastKnownQuota(),
  };

  const ttl = reportsTtlSeconds();
  return NextResponse.json(view, {
    headers: {
      // Kept in step with the origin TTL deliberately: if the edge refreshed
      // sooner than the in-process cache, every extra refresh would be a
      // 2-credit ESP call for data the origin already had.
      'Cache-Control': `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`,
    },
  });
}
