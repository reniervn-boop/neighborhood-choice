/**
 * Wording for the water cards, in one place so the home strip and the City
 * panel can never disagree about what the same data means.
 *
 * ── The rule this file exists to enforce ────────────────────────────────────
 * There are two water sources and they answer different questions. Keeping
 * their wording apart is not fussiness: a resident who reads "Level 2
 * restrictions" as "the water is off now", or reads an empty report count as
 * "the water is on", has been actively misled.
 *
 *   ESP community reports → "is anyone near me saying it is off right now?"
 *     It is a count of neighbours pressing a button in a different app. Zero
 *     reports is NOT evidence the water is on — it is the absence of evidence,
 *     and the wording says "no reports", never "water on".
 *
 *   Johannesburg Water notices → "what has the utility published?"
 *     Official, authoritative, and often days old. Their daily bulletins
 *     arrive as pictures with no readable text (see app/api/city/water/
 *     waterFeed.ts), so for most notices the app can only hand over the link.
 */

import type {
  CommunityReportsView,
  ReportsHealth,
  WaterNotice,
  WaterNoticeKind,
  WaterRelevance,
} from '@/lib/types/city';

/** Reuses the network palette so one colour means one thing across the app. */
export type WaterTone = 'operational' | 'degraded' | 'major-outage' | 'unknown';

export function waterToneColour(tone: WaterTone): string {
  switch (tone) {
    case 'operational':
      return 'var(--sx-green, #1A7F37)';
    case 'degraded':
      return 'var(--sx-amber, #B45309)';
    case 'major-outage':
      return 'var(--primary)';
    default:
      return 'var(--text-muted)';
  }
}

function toneForHealth(health: ReportsHealth, reports: number): WaterTone {
  switch (health) {
    case 'critical':
      return 'major-outage';
    case 'degraded':
      return 'degraded';
    case 'healthy':
      // ESP can call an area healthy while a handful of reports stand. Trust
      // the count over the label when they disagree — the count is the thing
      // a neighbour actually did.
      return reports > 0 ? 'degraded' : 'operational';
    default:
      return 'unknown';
  }
}

export interface WaterHeadline {
  text: string;
  /** One short sentence under it. Never a conclusion the data cannot carry. */
  detail: string;
  tone: WaterTone;
}

/**
 * The headline for the reports half.
 *
 * Note what the operational case does not say. "No reports of water off" is
 * true; "water is on" would not be, and it is the sentence somebody would
 * screenshot and send to the group when their water is in fact off.
 */
export function reportsHeadline(
  reports: CommunityReportsView | null,
): WaterHeadline {
  if (!reports || reports.status === 'problem') {
    return {
      text: 'No live reading',
      detail:
        reports?.problem === 'no-api-key'
          ? 'The outage-report feed is not connected yet.'
          : 'Could not reach the neighbourhood report feed.',
      tone: 'unknown',
    };
  }

  const count = reports.currentReports;
  const window = reports.windowMinutes;
  const windowWords = window ? `in the last ${window} minutes` : 'just now';

  if (count > 0) {
    return {
      text:
        count === 1
          ? '1 report of water off'
          : `${count} reports of water off`,
      detail: `Neighbours in this area reported it ${windowWords}.`,
      tone: toneForHealth(reports.health, count),
    };
  }

  return {
    text: 'No reports of water off',
    detail: `Nobody nearby has reported an outage ${windowWords}. That is not the same as confirmed on.`,
    tone: toneForHealth(reports.health, 0),
  };
}

const KIND_LABELS: Record<WaterNoticeKind, string> = {
  planned: 'Planned shutdown',
  burst: 'Burst or leak',
  restriction: 'Restrictions',
  restored: 'Restored',
  update: 'Daily update',
  other: 'Notice',
};

export function noticeKindLabel(kind: WaterNoticeKind): string {
  return KIND_LABELS[kind];
}

const RELEVANCE_LABELS: Record<WaterRelevance, string> = {
  local: 'Names our area',
  'city-wide': 'Whole city',
  elsewhere: 'Another area',
  unknown: 'Area not listed',
};

export function relevanceLabel(relevance: WaterRelevance): string {
  return RELEVANCE_LABELS[relevance];
}

/**
 * The one notice worth putting on a cramped home card.
 *
 * Prefers a notice that actually names this area or the whole city, and only
 * falls back to the newest of anything else. A daily bulletin whose contents
 * we cannot read is better than nothing on the City screen and worse than
 * nothing on the home screen, where it would occupy the slot a real notice
 * needs — so this returns null rather than promote one.
 */
export function pickWaterNotice(notices: WaterNotice[]): WaterNotice | null {
  return (
    notices.find((n) => n.relevance === 'local') ??
    notices.find((n) => n.relevance === 'city-wide') ??
    null
  );
}

/** "Newest notice: 18 days ago" — said out loud, so silence is not read as calm. */
export function noticeAgeWords(newestAt: number | null, now: number): string {
  if (newestAt === null) return 'No notices published.';
  const days = Math.floor((now - newestAt) / 86_400_000);
  if (days <= 0) return 'Last published today.';
  if (days === 1) return 'Last published yesterday.';
  if (days < 14) return `Last published ${days} days ago.`;
  const weeks = Math.floor(days / 7);
  return `Last published ${weeks} weeks ago.`;
}
