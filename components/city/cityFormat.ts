/**
 * Formatting for the city screens.
 *
 * Every time is formatted in `Africa/Johannesburg` explicitly rather than in
 * the device's zone. A resident whose phone is on the wrong timezone — or who
 * has just landed — must not be shown 16:00 for a slot that starts at 18:00,
 * and server-rendered markup must match what the browser renders or React
 * complains about a hydration mismatch.
 *
 * 24-hour clock throughout: that is how South Africans read a load-shedding
 * schedule, and "18:00" is unambiguous at arm's length in a way that "6:00 PM"
 * is not.
 */

import type { CityNoticeSeverity } from '@/lib/types/city';

const SAST = 'Africa/Johannesburg';

const TIME = new Intl.DateTimeFormat('en-ZA', {
  timeZone: SAST,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const DAY_TIME = new Intl.DateTimeFormat('en-ZA', {
  timeZone: SAST,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const DATE = new Intl.DateTimeFormat('en-ZA', {
  timeZone: SAST,
  weekday: 'long',
  day: 'numeric',
  month: 'short',
});

/** "18:00" */
export function timeOf(ms: number): string {
  return TIME.format(new Date(ms));
}

/** "Mon 18:00" */
export function dayTimeOf(ms: number): string {
  return DAY_TIME.format(new Date(ms));
}

/** "Monday, 8 Dec" */
export function dateOf(ms: number): string {
  return DATE.format(new Date(ms));
}

/** "18:00 – 20:30" */
export function slotRange(start: number, end: number): string {
  return `${timeOf(start)} – ${timeOf(end)}`;
}

/** "2h 30m" — how long a slot lasts. */
export function slotLength(start: number, end: number): string {
  return shortDuration(end - start);
}

/** "2h 30m", "45m", "30s". Compact enough for a glance. */
export function shortDuration(ms: number): string {
  if (ms <= 0) return '0m';
  const totalMinutes = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0 && totalMinutes === 0) return `${Math.floor(ms / 1000)}s`;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

/**
 * The countdown line, in words a half-awake reader does not have to decode.
 *
 * `null` remaining means there is nothing scheduled, which is a different
 * sentence from "0m" and must not collapse into it.
 */
export function countdownText(remainingMs: number | null): string {
  if (remainingMs === null) return '';
  if (remainingMs <= 0) return 'Any moment now';
  if (remainingMs < 60_000) return 'Less than a minute';
  return `in ${shortDuration(remainingMs)}`;
}

/** "10 minutes ago", "3 hours ago", "yesterday". */
export function agoText(ms: number, now = Date.now()): string {
  const diff = now - ms;
  if (diff < 60_000) return 'just now';
  if (diff < 3_600_000) {
    const minutes = Math.floor(diff / 60_000);
    return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  }
  if (diff < 86_400_000) {
    const hours = Math.floor(diff / 3_600_000);
    return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  }
  const days = Math.floor(diff / 86_400_000);
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

/** Severity colours, from the tokens already in app/globals.css. */
export function severityColours(severity: CityNoticeSeverity): {
  fg: string;
  bg: string;
} {
  switch (severity) {
    case 'critical':
      return { fg: 'var(--sx-alert-critical)', bg: 'var(--sx-alert-critical-bg)' };
    case 'warning':
      return { fg: 'var(--sx-alert-warning)', bg: 'var(--sx-alert-warning-bg)' };
    case 'info':
    default:
      return { fg: 'var(--sx-alert-info)', bg: 'var(--sx-alert-info-bg)' };
  }
}

/** Plain-language severity word. No "severity level 3". */
export function severityWord(severity: CityNoticeSeverity): string {
  switch (severity) {
    case 'critical':
      return 'Act now';
    case 'warning':
      return 'Affects you today';
    case 'info':
    default:
      return 'Good to know';
  }
}

/**
 * How a stage should read on the card.
 *
 * Stage 0 is the normal state in South Africa now — national load-shedding has
 * been suspended since May 2025 — so it gets the reassuring words rather than a
 * bare "0", which looks like a loading error.
 */
export function stageWords(stage: number | null): { big: string; small: string } {
  if (stage === null) return { big: '—', small: 'Stage unknown' };
  if (stage <= 0) return { big: 'No', small: 'load-shedding right now' };
  return { big: `Stage ${stage}`, small: 'load-shedding nationally' };
}

/** Build a wa.me link, or null when we have no verified WhatsApp number. */
export function whatsappLink(number: string | null, message?: string): string | null {
  if (!number) return null;
  const digits = number.replace(/\D/g, '');
  if (digits.length < 9) return null;
  const query = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${query}`;
}

/** `tel:` link with the spaces taken out, matching app/contacts/page.tsx. */
export function telLink(number: string | null): string | null {
  if (!number) return null;
  const cleaned = number.replace(/\s/g, '');
  return cleaned ? `tel:${cleaned}` : null;
}
