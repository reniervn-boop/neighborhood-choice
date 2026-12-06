/**
 * The one line each collapsed block shows, and its colour.
 *
 * This file is the whole reason folding /city up is safe. If these sentences
 * are wrong or vague the screen becomes worse than the scrolling version it
 * replaced, because a resident will trust a green row and stop reading.
 *
 * Three rules, applied everywhere below:
 *
 *   1. Never green on an unknown. A failed fetch, a missing key and a
 *      not-configured block are all grey, and they say so. Colouring "we could
 *      not check" the same as "we checked and it is fine" is the one mistake
 *      that would actually put somebody in the dark.
 *   2. Never state more than the data supports. "No reports of water off" is
 *      true; "water on" is not, and only one of them is safe to act on.
 *   3. The summary carries the number or the time wherever there is one. "Off
 *      now, back at 18:00" is the answer; "Problem" is a colour with a label.
 */

import type {
  CityNotice,
  CommunityReportsView,
  LoadSheddingView,
  NetworkStatusView,
  RoadClosuresView,
  WaterNoticesView,
} from '@/lib/types/city';
import type { BlockTone } from './CityBlock';
import { dayTimeOf, timeOf } from './cityFormat';

export interface BlockState {
  summary: string;
  tone: BlockTone;
}

const UNKNOWN: BlockState = { summary: 'Could not check just now', tone: 'unknown' };

// ─── Power ───────────────────────────────────────────────────────────────────

export function powerSummary(
  view: LoadSheddingView | null,
  loading: boolean,
  failed: boolean,
): BlockState {
  if (loading && !view) return { summary: 'Checking…', tone: 'unknown' };
  if (!view || failed || view.status === 'problem') {
    switch (view?.problem) {
      case 'no-api-key':
      case 'no-area-configured':
        return { summary: 'Not set up yet', tone: 'unknown' };
      // Worth naming rather than hiding behind "could not check". The licence
      // is 50 calls a day and it resets; a resident who knows that will try
      // again tomorrow instead of concluding the app is broken, and a
      // committee member who sees it knows to look at the budget.
      case 'quota-exhausted':
        return { summary: 'Daily limit on the schedule feed reached', tone: 'unknown' };
      default:
        return UNKNOWN;
    }
  }

  if (view.offNow) {
    return {
      summary: `Off now — back at ${timeOf(view.offNow.end)}`,
      tone: 'problem',
    };
  }

  if (view.nextSlot) {
    // Tonight is a different kind of news from Thursday, and the difference is
    // whether somebody needs to cook early. But it is never *good* news:
    // this branch used to return 'good' for anything over 12 hours out, which
    // painted a green rail directly above the word "Off". Green is the only
    // colour a resident reads without reading the sentence, so it has to mean
    // "nothing is scheduled" and nothing else. A slot three days away is mild
    // news, not no news, so it is amber too — over-warning by a few days is a
    // far smaller error than a green light over a planned outage.
    const sameDay = new Date(view.nextSlot.start).toDateString() === new Date().toDateString();
    // Time alone ("Off 14:00–16:30") reads as today whether or not it is.
    const start = sameDay ? timeOf(view.nextSlot.start) : dayTimeOf(view.nextSlot.start);
    return {
      summary: `Off ${start}–${timeOf(view.nextSlot.end)}`,
      tone: 'caution',
    };
  }

  return { summary: 'No load-shedding scheduled', tone: 'good' };
}

// ─── What the committee has posted ───────────────────────────────────────────

export function noticesSummary(
  notices: CityNotice[],
  loading: boolean,
  error: string | null,
): BlockState {
  if (loading) return { summary: 'Checking…', tone: 'unknown' };
  if (error) return UNKNOWN;
  if (notices.length === 0) {
    return { summary: 'Nothing reported by the committee', tone: 'good' };
  }

  const anyCritical = notices.some((n) => n.severity === 'critical');

  const count = `${notices.length} ${notices.length === 1 ? 'notice' : 'notices'}`;
  // The newest title is more use than a count on its own — it is what people
  // came to read.
  const newest = [...notices].sort((a, b) => b.startsAt - a.startsAt)[0];

  return {
    summary: notices.length === 1 ? newest.title : `${count} · ${newest.title}`,
    // An `info` notice used to come back green, which put the row's own word
    // "All clear" directly beside the title of a notice the committee had
    // gone to the trouble of posting — and green already means "nothing
    // reported" four lines up, so one colour was carrying two opposite
    // meanings. `info` reads as "Good to know" elsewhere in the app, and
    // "Heads up" is the closest honest row-level equivalent.
    tone: anyCritical ? 'problem' : 'caution',
  };
}

// ─── Water ───────────────────────────────────────────────────────────────────

export function waterSummary(
  reports: CommunityReportsView | null,
  notices: WaterNoticesView | null,
  loading: boolean,
  failed: boolean,
): BlockState {
  if (loading && !reports && !notices) {
    return { summary: 'Checking…', tone: 'unknown' };
  }
  if (failed || (!reports && !notices)) return UNKNOWN;

  const count = reports?.status === 'ok' ? reports.currentReports : null;
  if (count !== null && count > 0) {
    return {
      summary:
        count === 1
          ? '1 neighbour reports water off'
          : `${count} neighbours report water off`,
      tone: count >= 3 ? 'problem' : 'caution',
    };
  }

  // A live restriction or a notice naming this area is worth surfacing even
  // when nobody is reporting an outage — Level 2 restrictions change what you
  // may do with a hosepipe today.
  const local = notices?.notices.find(
    (n) => n.relevance === 'local' || n.relevance === 'city-wide',
  );
  if (local && local.kind === 'restriction') {
    return { summary: local.title, tone: 'caution' };
  }

  if (count === null) return UNKNOWN;
  return { summary: 'No reports of water off', tone: 'good' };
}

// ─── Fibre and internet ──────────────────────────────────────────────────────

export function networkSummary(
  view: NetworkStatusView | null,
  loading: boolean,
  failed: boolean,
): BlockState {
  if (loading && !view) return { summary: 'Checking…', tone: 'unknown' };
  const provider = view?.providers.find((p) => p.audience === 'line') ?? null;
  if (failed || !provider || provider.failed) return UNKNOWN;

  switch (provider.connectivity) {
    case 'operational':
      return { summary: 'No outage reported by your provider', tone: 'good' };
    case 'degraded':
      return { summary: 'Your provider reports it running slow', tone: 'caution' };
    case 'maintenance':
      return { summary: 'Planned maintenance on the line', tone: 'caution' };
    case 'partial-outage':
      return { summary: 'Partial outage reported', tone: 'problem' };
    case 'major-outage':
      return { summary: 'Outage reported by your provider', tone: 'problem' };
    default:
      return UNKNOWN;
  }
}

// ─── Roads ───────────────────────────────────────────────────────────────────

export function roadsSummary(
  view: RoadClosuresView | null,
  loading: boolean,
  failed: boolean,
): BlockState {
  if (loading && !view) return { summary: 'Checking…', tone: 'unknown' };
  if (view?.problem === 'no-api-key') {
    return { summary: 'Not connected yet', tone: 'unknown' };
  }
  if (!view || failed || view.status === 'problem') return UNKNOWN;

  if (view.current.length > 0) {
    const closed = view.current.filter((i) => i.impact === 'closed').length;
    if (closed > 0) {
      return {
        summary: `${closed} ${closed === 1 ? 'road' : 'roads'} closed within ${view.radiusKm} km`,
        tone: 'problem',
      };
    }
    return {
      summary: `${view.current.length} roadworks or delays nearby`,
      tone: 'caution',
    };
  }

  if (view.planned.length > 0) {
    return {
      summary: `${view.planned.length} planned, nothing right now`,
      tone: 'good',
    };
  }

  return { summary: 'No closures reported nearby', tone: 'good' };
}
