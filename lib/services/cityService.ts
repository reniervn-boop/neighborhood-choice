/**
 * City layer service: load-shedding, outage notices, and the seam a real
 * outage feed will one day plug into.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * WHY THERE IS NO CITY POWER / JOBURG WATER API HERE
 * ═══════════════════════════════════════════════════════════════════════════
 * There is no public, documented, stable feed for City Power or Johannesburg
 * Water outages. There are pages that render some of it, and scraping them
 * would work for a while and then quietly start lying — which, for "is the
 * water coming back tonight", is worse than saying nothing.
 *
 * So the only outage source shipped here is the committee: a member who has the
 * Joburg Water reference number types it in once and every resident has it
 * instantly. It is slower than a feed and it is *correct*, which is the trade
 * this app needs to make while it earns trust.
 *
 * `OutageFeedAdapter` below is the seam. When a real feed appears — a City
 * Power API, a municipal webhook, a committee member's WhatsApp bot — it
 * implements that one interface, registers itself, and every screen picks it up
 * without a rewrite. Nothing above this layer knows where a notice came from.
 */

import { auth } from '@/lib/firebase/config';
import {
  NOTICE_KEEP_FOR_HOURS,
  NOTICE_MAX_HOURS,
} from '@/lib/data/cityConfig';
import {
  createCityNotice,
  deleteCityNotice,
  expireCityNotice,
  getAllCityNotices,
  getCityNotices,
  updateCityNotice,
} from '@/lib/repositories/cityRepository';
import { notifyTopic } from '@/lib/services/notificationService';
import type {
  AreaLookupResult,
  CityNotice,
  CityNoticeDraft,
  CityNoticeInput,
  CityNoticeKind,
  CommunityReportsView,
  LoadSheddingProblem,
  LoadSheddingView,
  NetworkStatusView,
  RoadClosuresView,
  WaterNoticesView,
} from '@/lib/types/city';
import { DATA_TIMEOUT_MS, withTimeout } from '@/lib/utils/async';

// ═══════════════════════════════════════════════════════════════════════════
// The integration seam
// ═══════════════════════════════════════════════════════════════════════════

/**
 * A source of outage information.
 *
 * To add a real feed later:
 *
 *   1. Write an adapter. `pull()` returns drafts; it must never throw — return
 *      an empty array on failure and log. A feed that is down must not take the
 *      home screen down with it.
 *   2. Put the network call behind a route under `app/api/city/` if it needs a
 *      key. Keys do not go in the browser.
 *   3. `registerOutageFeed(myAdapter)` once, at module load.
 *   4. Nothing else changes. `fetchCityNotices()` merges every registered feed
 *      and the screens stay as they are.
 *
 * A notice a feed produces still carries an `expiresAt`, because a feed that
 * stops updating must not leave a six-month-old outage on the home screen —
 * that is precisely the failure this whole round is trying to undo.
 */
export interface OutageFeedAdapter {
  /** Stable id, stored on each notice as `feedId`. */
  readonly id: string;
  /** Shown to the committee, e.g. "Committee notices". */
  readonly label: string;
  /** Whether this feed is usable right now (key present, configured, …). */
  isAvailable(): boolean;
  /** Current notices from this feed. Never throws. */
  pull(limitCount: number): Promise<CityNotice[]>;
}

const feeds = new Map<string, OutageFeedAdapter>();

export function registerOutageFeed(adapter: OutageFeedAdapter): void {
  feeds.set(adapter.id, adapter);
}

export function registeredOutageFeeds(): OutageFeedAdapter[] {
  return [...feeds.values()];
}

/** The committee's own notices, read from Firestore. The only feed today. */
export const committeeFeed: OutageFeedAdapter = {
  id: 'committee',
  label: 'Committee notices',
  isAvailable: () => true,
  async pull(limitCount: number): Promise<CityNotice[]> {
    try {
      return await withTimeout(getCityNotices(limitCount), DATA_TIMEOUT_MS);
    } catch (err) {
      console.warn('[city] committee feed unavailable', err);
      return [];
    }
  },
};

registerOutageFeed(committeeFeed);

// ═══════════════════════════════════════════════════════════════════════════
// Reading notices
// ═══════════════════════════════════════════════════════════════════════════

/** Most severe first, then soonest. What a half-awake reader needs on top. */
const SEVERITY_WEIGHT: Record<CityNotice['severity'], number> = {
  critical: 0,
  warning: 1,
  info: 2,
};

export function sortNotices(notices: CityNotice[]): CityNotice[] {
  return [...notices].sort((a, b) => {
    const bySeverity = SEVERITY_WEIGHT[a.severity] - SEVERITY_WEIGHT[b.severity];
    if (bySeverity !== 0) return bySeverity;
    return b.startsAt - a.startsAt;
  });
}

/** Every live notice from every registered feed, merged and sorted. */
export async function fetchCityNotices(limitCount = 20): Promise<CityNotice[]> {
  const available = registeredOutageFeeds().filter((feed) => feed.isAvailable());
  const results = await Promise.all(available.map((feed) => feed.pull(limitCount)));
  const seen = new Set<string>();
  const merged: CityNotice[] = [];

  for (const notice of results.flat()) {
    if (seen.has(notice.id)) continue;
    seen.add(notice.id);
    merged.push(notice);
  }

  return sortNotices(merged).slice(0, limitCount);
}

/** Committee view — includes notices that have already lapsed. */
export async function fetchAllCityNotices(limitCount = 50): Promise<CityNotice[]> {
  return getAllCityNotices(limitCount);
}

/** The single notice worth putting on the home screen, if there is one. */
export function pickHeadlineNotice(notices: CityNotice[]): CityNotice | null {
  const sorted = sortNotices(notices);
  return sorted[0] ?? null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Posting a notice
// ═══════════════════════════════════════════════════════════════════════════

export interface NoticeValidation {
  valid: boolean;
  errors: Record<string, string>;
}

export function validateNotice(input: CityNoticeInput): NoticeValidation {
  const errors: Record<string, string> = {};

  if (!input.title.trim()) {
    errors.title = 'Give it a short heading, e.g. "Water off in Hornbill Road".';
  } else if (input.title.trim().length > 90) {
    errors.title = 'Keep the heading under 90 characters so it fits on a phone.';
  }

  if (!input.body.trim()) {
    errors.body = 'Say what is happening and when it is expected back.';
  } else if (input.body.trim().length > 600) {
    errors.body = 'Keep it under 600 characters — residents read this at a glance.';
  }

  if (!Number.isFinite(input.startsAt)) {
    errors.startsAt = 'Choose when it starts.';
  }

  if (
    input.endsAt !== null &&
    Number.isFinite(input.endsAt) &&
    input.endsAt <= input.startsAt
  ) {
    errors.endsAt = 'The time it is expected back must be after it starts.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

/** When the notice should stop being shown. */
export function computeExpiry(input: CityNoticeInput, now = Date.now()): number {
  const keepFor = (input.keepForHours ?? NOTICE_KEEP_FOR_HOURS) * 3_600_000;
  const anchor = input.endsAt ?? Math.max(input.startsAt, now);
  // Never let a notice outlive the ceiling, even if somebody types 9999 hours
  // or sets an end date in the next decade.
  const ceiling = now + NOTICE_MAX_HOURS * 3_600_000;
  return Math.min(anchor + keepFor, ceiling);
}

const KIND_WORDS: Record<CityNoticeKind, string> = {
  loadshedding: 'Load-shedding',
  power: 'Power',
  water: 'Water',
  roads: 'Roads',
};

/**
 * Post a notice and push it to everyone subscribed to the `city` topic.
 *
 * The notification is best-effort: `notifyTopic` is contracted never to throw,
 * but it is wrapped anyway. A push that fails must not make the committee think
 * the notice did not go up — it did, it is in Firestore, and every open app
 * sees it through the live listener.
 */
export async function postCityNotice(
  input: CityNoticeInput,
): Promise<{ id: string } | { error: string }> {
  const validation = validateNotice(input);
  if (!validation.valid) {
    return { error: Object.values(validation.errors)[0] };
  }

  const draft: CityNoticeDraft = {
    kind: input.kind,
    title: input.title.trim(),
    body: input.body.trim(),
    severity: input.severity,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    source: input.source.trim(),
    createdBy: input.createdBy,
    expiresAt: computeExpiry(input),
    feedId: 'committee',
  };

  let id: string;
  try {
    id = await createCityNotice(draft);
  } catch (err) {
    console.error('[city] could not save notice', err);
    return {
      error:
        'That did not save. Check your connection and try again — nothing was posted.',
    };
  }

  try {
    await notifyTopic('city', {
      title: `${KIND_WORDS[draft.kind]}: ${draft.title}`,
      body: draft.body.slice(0, 160),
      url: '/city',
    });
  } catch (err) {
    console.warn('[city] notice saved but the push failed', err);
  }

  return { id };
}

/** Take a notice down early — the water came back sooner than they said. */
export async function endCityNotice(id: string): Promise<void> {
  await expireCityNotice(id);
}

/** Correct a notice that is already up. */
export async function correctCityNotice(
  id: string,
  patch: Parameters<typeof updateCityNotice>[1],
): Promise<void> {
  await updateCityNotice(id, patch);
}

/** Remove a notice entirely — for one posted in error. */
export async function removeCityNotice(id: string): Promise<void> {
  await deleteCityNotice(id);
}

// ═══════════════════════════════════════════════════════════════════════════
// Load-shedding
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Plain-language explanation for each reason there is no schedule.
 *
 * One function, used by the home-screen card and the City page, so the two can
 * never drift into saying different things about the same state. A diesel
 * mechanic at 06:00 should get a sentence, not a status code.
 */
export function loadSheddingProblemText(problem: LoadSheddingProblem): {
  heading: string;
  detail: string;
} {
  switch (problem) {
    case 'no-api-key':
      return {
        heading: 'Load-shedding is not set up yet',
        detail:
          'The committee still needs to connect the EskomSePush schedule. Until then this app will not guess your times.',
      };
    case 'no-area-configured':
      return {
        heading: 'Your block has not been chosen yet',
        detail:
          'The committee needs to pick which City Power block Sundowner Ext 7 is on. A wrong block is worse than none, so nothing is shown until it is confirmed.',
      };
    case 'key-rejected':
      return {
        heading: 'The load-shedding licence has stopped working',
        detail:
          'EskomSePush turned the key down. The committee has been told — until it is sorted, check the EskomSePush app.',
      };
    case 'quota-exhausted':
      return {
        heading: "Today's load-shedding checks are used up",
        detail:
          'The suburb has hit its daily limit with EskomSePush. It resets overnight. Check the EskomSePush app in the meantime.',
      };
    case 'unreachable':
    default:
      return {
        heading: 'Could not reach the load-shedding schedule',
        detail:
          'EskomSePush is not answering. Rather than guess, nothing is shown — try again in a few minutes.',
      };
  }
}

/**
 * Fetch load-shedding through our own route, bounded by a timeout.
 *
 * Returns null on timeout or a mangled response. Callers render the honest
 * unknown state — never a spinner that hangs, which is the failure
 * `lib/utils/async.ts` exists to prevent.
 */
export async function fetchLoadShedding(): Promise<LoadSheddingView | null> {
  try {
    const response = await withTimeout(
      fetch('/api/city/loadshedding', { cache: 'no-store' }),
      DATA_TIMEOUT_MS,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as LoadSheddingView;
    // Trust nothing: a payload without a status is not a view.
    if (data.status !== 'ok' && data.status !== 'problem') return null;
    return data;
  } catch (err) {
    console.warn('[city] load-shedding fetch failed', err);
    return null;
  }
}

/**
 * Fetch ISP network status through our own route, bounded by a timeout.
 *
 * Same contract as `fetchLoadShedding`: null means "we do not know", and the
 * caller renders the honest unknown rather than a spinner.
 */
export async function fetchNetworkStatus(): Promise<NetworkStatusView | null> {
  try {
    const response = await withTimeout(
      fetch('/api/city/network', { cache: 'no-store' }),
      DATA_TIMEOUT_MS,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as NetworkStatusView;
    if (data.status !== 'ok' && data.status !== 'problem') return null;
    return data;
  } catch (err) {
    console.warn('[city] network status fetch failed', err);
    return null;
  }
}

/**
 * Community water (or power, or internet) reports through our own route.
 *
 * Answers the question a committee notice cannot answer fast enough: "is it
 * off for everyone, or just my house?" Same null-means-unknown contract as the
 * two above.
 */
export async function fetchCommunityReports(
  category: 'water' | 'electricity' | 'internet' = 'water',
): Promise<CommunityReportsView | null> {
  try {
    const response = await withTimeout(
      fetch(`/api/city/reports?category=${category}`, { cache: 'no-store' }),
      DATA_TIMEOUT_MS,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as CommunityReportsView;
    if (data.status !== 'ok' && data.status !== 'problem') return null;
    return data;
  } catch (err) {
    console.warn('[city] community reports fetch failed', err);
    return null;
  }
}

/**
 * Johannesburg Water's official notices through our own route.
 *
 * Deliberately separate from `fetchCommunityReports`: one is what the utility
 * published, the other is what the neighbours are seeing. Merging them would
 * let a six-day-old bulletin look like live news.
 */
export async function fetchWaterNotices(): Promise<WaterNoticesView | null> {
  try {
    const response = await withTimeout(
      fetch('/api/city/water', { cache: 'no-store' }),
      DATA_TIMEOUT_MS,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as WaterNoticesView;
    if (data.status !== 'ok' && data.status !== 'problem') return null;
    return data;
  } catch (err) {
    console.warn('[city] water notices fetch failed', err);
    return null;
  }
}

/**
 * Road closures near the suburb, through our own route.
 *
 * Same null-means-unknown contract. Note that a `no-api-key` payload is a
 * successful fetch of an honest problem — it comes back as a view, not null,
 * so the UI can say "not connected yet" rather than "could not reach".
 */
export async function fetchRoadClosures(): Promise<RoadClosuresView | null> {
  try {
    const response = await withTimeout(
      fetch('/api/city/roads', { cache: 'no-store' }),
      DATA_TIMEOUT_MS,
    );
    if (!response.ok) return null;
    const data = (await response.json()) as RoadClosuresView;
    if (data.status !== 'ok' && data.status !== 'problem') return null;
    return data;
  } catch (err) {
    console.warn('[city] road closures fetch failed', err);
    return null;
  }
}

/**
 * Look an ESP area up. Committee tool, used once to configure the block.
 *
 * Sends the caller's Firebase ID token because the route spends API credits and
 * is not open to anonymous traffic.
 */
export async function lookupAreas(
  params: { text: string } | { lat: number; lon: number } | { id: string },
): Promise<AreaLookupResult | { error: string }> {
  const current = auth.currentUser;
  if (!current) return { error: 'Please sign in first.' };

  let search: URLSearchParams;
  if ('text' in params) search = new URLSearchParams({ text: params.text });
  else if ('id' in params) search = new URLSearchParams({ id: params.id });
  else {
    search = new URLSearchParams({
      lat: String(params.lat),
      lon: String(params.lon),
    });
  }

  try {
    const token = await current.getIdToken();
    const response = await withTimeout(
      fetch(`/api/city/areas?${search.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }),
      DATA_TIMEOUT_MS,
    );

    const body = (await response.json()) as AreaLookupResult & { error?: string };
    if (!response.ok) {
      return { error: body.error ?? 'That lookup did not work.' };
    }
    return { areas: body.areas ?? [], schedules: body.schedules ?? [] };
  } catch (err) {
    console.warn('[city] area lookup failed', err);
    return { error: 'That lookup did not work. Check your connection.' };
  }
}
