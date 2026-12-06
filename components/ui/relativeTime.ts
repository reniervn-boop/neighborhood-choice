/**
 * Relative time, in South African English, for a reader who wants to know
 * whether something is news or history.
 *
 * "15 Oct 2025" tells a resident nothing without arithmetic. "Two months ago"
 * tells them immediately that nobody has posted in two months — which is a fact
 * the app was hiding behind a neutral date format.
 *
 * All timestamps in this codebase are epoch milliseconds (number).
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** "4 Mar", or "4 Mar 2025" when it is not this year. */
export function shortDate(ts: number, now: number = Date.now()): string {
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return sameYear
    ? `${d.getDate()} ${MONTHS[d.getMonth()]}`
    : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Tuesday". Only meaningful inside about a week either side of now. */
export function dayName(ts: number): string {
  return DAYS[new Date(ts).getDay()];
}

/** "14:30" on a 24-hour clock, which is how SA reads times. */
export function clockTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * How long ago. "Just now", "20 minutes ago", "Yesterday", "3 days ago",
 * "2 weeks ago", "2 months ago", then an absolute date past a year.
 */
export function relativeTime(ts: number, now: number = Date.now()): string {
  const diff = now - ts;

  if (diff < 0) return timeUntil(ts, now);
  if (diff < 45_000) return 'Just now';
  if (diff < HOUR) return `${plural(Math.round(diff / MINUTE), 'minute')} ago`;
  if (diff < 22 * HOUR) return `${plural(Math.round(diff / HOUR), 'hour')} ago`;

  const days = Math.round(diff / DAY);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${plural(days, 'day')} ago`;
  if (diff < 5 * WEEK) return `${plural(Math.round(diff / WEEK), 'week')} ago`;

  const months = Math.round(diff / (30.44 * DAY));
  if (months < 12) return `${plural(months, 'month')} ago`;

  return `on ${shortDate(ts, now)}`;
}

/**
 * How long until. "in 20 minutes", "tomorrow", "on Friday", "in 3 weeks".
 * Used for deadlines: voting closes, an event starts, an SLA runs out.
 */
export function timeUntil(ts: number, now: number = Date.now()): string {
  const diff = ts - now;
  if (diff <= 0) return 'now';
  if (diff < HOUR) return `in ${plural(Math.max(1, Math.round(diff / MINUTE)), 'minute')}`;
  if (diff < 22 * HOUR) return `in ${plural(Math.round(diff / HOUR), 'hour')}`;

  const days = Math.round(diff / DAY);
  if (days === 1) return 'tomorrow';
  /* Inside a week a weekday name is the most useful thing you can say:
     "closes Friday" needs no arithmetic from the reader. */
  if (days < 7) return `on ${dayName(ts)}`;
  if (diff < 5 * WEEK) return `in ${plural(Math.round(diff / WEEK), 'week')}`;
  return `on ${shortDate(ts, now)}`;
}

/** True when `ts` is inside the last `hours`. Drives the "new" markers. */
export function isRecent(ts: number, hours = 72, now: number = Date.now()): boolean {
  return now - ts < hours * HOUR;
}

/**
 * The empty-vs-stale distinction.
 *
 * A section with nothing in it is empty. A section whose newest item is two
 * months old is stale, and saying so plainly is more honest — and more useful —
 * than presenting old content as current.
 */
export function stalenessNote(
  newest: number | undefined,
  { staleAfterDays = 30, now = Date.now() }: { staleAfterDays?: number; now?: number } = {},
): string | undefined {
  if (!newest) return undefined;
  const days = Math.floor((now - newest) / DAY);
  if (days < staleAfterDays) return undefined;
  return `Nothing new in ${relativeTime(newest, now).replace(/ ago$/, '')}`;
}

/**
 * "3 new since Tuesday" / "1 new today" — the line that tells a resident why
 * opening the app today was worth it. Returns undefined when there is nothing
 * new, so the caller can render nothing rather than "0 new".
 */
export function newSinceNote(
  timestamps: number[],
  { withinHours = 168, now = Date.now() }: { withinHours?: number; now?: number } = {},
): string | undefined {
  const cutoff = now - withinHours * HOUR;
  const fresh = timestamps.filter((t) => t > cutoff).sort((a, b) => a - b);
  if (fresh.length === 0) return undefined;

  const oldestFresh = fresh[0];
  const sinceDays = Math.floor((now - oldestFresh) / DAY);

  const since =
    sinceDays === 0 ? 'today' : sinceDays === 1 ? 'yesterday' : `${dayName(oldestFresh)}`;

  return `${fresh.length} new ${sinceDays <= 1 ? since : `since ${since}`}`;
}
