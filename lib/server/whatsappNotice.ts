/**
 * Turning a forwarded WhatsApp message into a draft outage notice.
 *
 * Pure functions, no Firebase, no network — so the parsing can be reasoned
 * about and tested on its own, and so nothing here can accidentally publish.
 *
 * ── Why this exists at all ──────────────────────────────────────────────────
 * The real-time outage information in Johannesburg lives in WhatsApp groups —
 * the City Power group, the Joburg Water group, the neighbourhood watch group
 * — and there is no supported way to read one. Meta's Groups API caps a group
 * at 8 participants and only sees groups your own business number created, and
 * it serves no history at all. The unofficial clients that can read a real
 * group do it by impersonating a WhatsApp user, which breaks WhatsApp's terms
 * and risks a committee member's personal number.
 *
 * So the app does not read the group. Somebody who is already in the group
 * forwards a message to the app's own number, and that forward is the consent
 * and the editorial decision in one action.
 *
 * ── What this must never do ─────────────────────────────────────────────────
 * Publish. Everything produced here is a DRAFT with `status: 'pending'` that a
 * committee member reads, edits and approves. Three reasons, and any one of
 * them would be enough:
 *
 *   1. Anyone who learns the number can send it anything. An auto-publishing
 *      pipe from an open phone number to a neighbourhood's home screen is a
 *      defacement waiting to happen.
 *   2. This app blocks a resident from describing a person by race before the
 *      post is written. Text arriving from outside has had no such check.
 *   3. POPIA. A message in a closed group was written for that group. A human
 *      deciding "yes, this belongs on the noticeboard" is the lawful basis;
 *      a regular expression is not.
 */

import { WATER_NOTICES } from '@/lib/data/cityConfig';
import type { CityNoticeKind, CityNoticeSeverity } from '@/lib/types/city';

export interface ParsedNotice {
  kind: CityNoticeKind;
  severity: CityNoticeSeverity;
  /** Short enough for a card; always derived from the sender's own words. */
  title: string;
  body: string;
  /** The utility's reference number, if the message carries one. */
  reference: string | null;
  /** Area names from our own list that appear in the text. */
  areas: string[];
  /** Expected-restoration time as epoch ms, when the message states one. */
  endsAt: number | null;
  /** Everything the parser was unsure about, shown to the approver. */
  warnings: string[];
}

/** Longest message we will look at. Anything beyond this is not a notice. */
const MAX_LENGTH = 4000;

/**
 * Strip WhatsApp's forwarding furniture and invisible characters.
 *
 * Forwarded messages pick up zero-width joiners and left-to-right marks that
 * break every regex that follows if they are left in.
 */
function clean(raw: string): string {
  return raw
    .replace(/[​-‏⁠﻿]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_LENGTH);
}

/**
 * Which utility is this about?
 *
 * Scored rather than first-match, because a City Power message about a cable
 * fault often mentions water ("no water at the pump station") and the losing
 * keyword should not decide. Ties go to `power`, which is the commonest.
 */
function classifyKind(text: string): { kind: CityNoticeKind; confident: boolean } {
  const s = text.toLowerCase();
  const score = (terms: string[]) =>
    terms.reduce((n, t) => n + (s.includes(t) ? 1 : 0), 0);

  const scores: { kind: CityNoticeKind; n: number }[] = [
    {
      kind: 'loadshedding',
      n: score(['load shedding', 'load-shedding', 'loadshedding', 'stage ', 'load reduction']),
    },
    {
      kind: 'power',
      n: score(['city power', 'electricity', 'power outage', 'cable', 'transformer', 'substation', 'no power', 'mini-sub']),
    },
    {
      kind: 'water',
      n: score(['johannesburg water', 'joburg water', 'water supply', 'burst', 'reservoir', 'no water', 'tanker', 'rand water']),
    },
    {
      kind: 'roads',
      n: score(['road closed', 'road closure', 'pothole', 'traffic light', 'robot', 'detour', 'lane closed', 'jra']),
    },
  ];

  scores.sort((a, b) => b.n - a.n);
  if (scores[0].n === 0) return { kind: 'power', confident: false };
  return { kind: scores[0].kind, confident: scores[0].n > scores[1].n };
}

/**
 * How loudly to shout.
 *
 * Biased downwards on purpose. A draft that arrives as `warning` and should
 * have been `critical` costs the approver one tap; a draft that arrives as
 * `critical` and gets published in a hurry has pushed a false alarm to every
 * phone in the suburb.
 */
function classifySeverity(text: string): CityNoticeSeverity {
  const s = text.toLowerCase();
  if (/\b(emergency|burst main|no water|complete outage|total outage|evacuat)/.test(s)) {
    return 'critical';
  }
  // Only phrases that actually mean "announced in advance". An earlier version
  // had `will be` and `notice of` in here, and filed a live burst main as
  // planned information because the message said "tankers will be deployed" —
  // the softest possible wording attached to the most urgent case.
  if (/\b(planned|scheduled|maintenance|upcoming)\b/.test(s)) return 'info';
  return 'warning';
}

/**
 * The utility's reference number.
 *
 * This is the single most valuable thing in the message: it is what turns "the
 * water is off" into something the committee can chase, and it is exactly what
 * gets lost when somebody retypes a message by hand.
 */
function findReference(text: string): string | null {
  const patterns = [
    /\bref(?:erence)?\s*(?:no\.?|number|#)?\s*[:\-#]?\s*([A-Z0-9][A-Z0-9/\-]{4,24})\b/i,
    /\b(?:sr|service request|call|fault|job)\s*(?:no\.?|number|#)?\s*[:\-#]?\s*([A-Z0-9][A-Z0-9/\-]{4,24})\b/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].toUpperCase();
  }
  return null;
}

/** Area names we already know about, matched case-insensitively. */
function findAreas(text: string): string[] {
  const s = text.toLowerCase();
  return WATER_NOTICES.localTerms
    .filter((term) => s.includes(term))
    .map((term) => term.replace(/\b\w/g, (c) => c.toUpperCase()));
}

/**
 * An expected-restoration time, resolved against the message's arrival.
 *
 * Only a clock time is read — "ETR 18:00", "restored by 14h30". A bare time is
 * taken as today unless that is already past, in which case it is tomorrow;
 * a message that arrives at 23:50 saying "back by 01:00" means tonight, not
 * seventeen hours ago. That roll-forward is suppressed when the message
 * says "today": "restored by 14:30 today", read at 17:00, means the utility
 * has already missed its own estimate, and quietly moving it to tomorrow
 * would manufacture a promise nobody made.
 *
 * Dates are deliberately NOT parsed. "12/01" is 12 January to a South African
 * and 1 December to half the libraries that would read it, and a notice that
 * expires on the wrong day is worse than one with no end time, which the UI
 * already handles as "nobody has said".
 */
function findEndsAt(
  text: string,
  receivedAt: number,
): { at: number; overdue: boolean } | null {
  const match = text.match(
    /\b(?:etr|restor\w*|back|up|complete\w*|finish\w*|until|by)\b[^0-9\n]{0,24}(\d{1,2})\s*(?:[:h.]\s*(\d{2}))?\s*(am|pm)?/i,
  );
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2]) : 0;
  const meridiem = match[3]?.toLowerCase();

  if (meridiem === 'pm' && hours < 12) hours += 12;
  if (meridiem === 'am' && hours === 12) hours = 0;
  // A bare "back by 6" with no am/pm and no minutes is ambiguous enough that
  // guessing 06:00 over 18:00 would be a coin toss. Leave it unset.
  if (!meridiem && !match[2] && hours <= 12) return null;
  if (hours > 23 || minutes > 59) return null;

  const when = new Date(receivedAt);
  when.setHours(hours, minutes, 0, 0);

  if (when.getTime() <= receivedAt) {
    if (/\btoday\b/i.test(text)) return { at: when.getTime(), overdue: true };
    when.setDate(when.getDate() + 1);
  }
  return { at: when.getTime(), overdue: false };
}

/** First line that reads like a heading, trimmed to fit a card. */
const EVENT_WORDS =
  /\b(outage|interrupt|closed|closure|burst|leak|maintenance|fault|no water|no power|shedding|reduction|restor|sinkhole|flood|detour)/i;

function makeTitle(text: string, kind: CityNoticeKind): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    // Skip decorations and bare timestamps that lead many forwards.
    .filter((l) => l.length >= 12 && /[a-z]{4}/i.test(l));

  // Prefer the line that describes the event over the one at the top. Utility
  // forwards lead with a letterhead — "⚡ CITY POWER RANDBURG SDC",
  // "Johannesburg Water" — so taking the first usable line made every draft's
  // headline the name of the sender instead of what had happened.
  const line = lines.find((l) => EVENT_WORDS.test(l)) ?? lines[0];

  const fallback: Record<CityNoticeKind, string> = {
    loadshedding: 'Load-shedding update',
    power: 'Power interruption',
    water: 'Water interruption',
    roads: 'Road notice',
  };

  if (!line) return fallback[kind];
  return line.length <= 90 ? line : `${line.slice(0, 87).trimEnd()}…`;
}

/**
 * Parse a forwarded message. Never throws; an unparseable message still comes
 * back as a draft with warnings, because a committee member reading a messy
 * forward is still faster than a committee member retyping it.
 */
export function parseForwardedNotice(
  raw: string,
  receivedAt: number = Date.now(),
): ParsedNotice {
  const body = clean(raw);
  const warnings: string[] = [];

  const { kind, confident } = classifyKind(body);
  if (!confident) {
    warnings.push('Could not tell which service this is about — check the type.');
  }

  const reference = findReference(body);
  if (!reference) {
    warnings.push('No reference number found. Ask for one before publishing.');
  }

  const areas = findAreas(body);
  if (areas.length === 0) {
    warnings.push('No area from our list is named — this may be about somewhere else.');
  }

  const ends = findEndsAt(body, receivedAt);
  if (ends === null) {
    warnings.push('No expected restoration time found.');
  } else if (ends.overdue) {
    warnings.push('The time it gives has already passed — check before publishing.');
  }

  return {
    kind,
    severity: classifySeverity(body),
    title: makeTitle(body, kind),
    body,
    reference,
    areas,
    endsAt: ends?.at ?? null,
    warnings,
  };
}
