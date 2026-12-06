/**
 * Six months of the ward's WhatsApp history, read back out of Firestore.
 *
 * The data was produced offline from exports of the Ward 134 councillor group
 * and the Sundowner X7 community chat, then seeded by
 * scripts/seed-outage-history.mjs. Nothing here writes.
 *
 * ── The one thing to understand about this data ─────────────────────────────
 * An "incident" is not a message. Five neighbours posting "no power" on the
 * same evening is one outage, and counting the messages would have reported
 * five — which is how a chat log flatters itself into looking like a crisis.
 * Messages inside a 12-hour window, in the same category, were clustered into
 * a single incident, and `voices` records how many distinct people spoke.
 *
 * ── And the one thing not to claim about it ─────────────────────────────────
 * `start` is when the FIRST MESSAGE was posted, not when the fault began.
 * Only 27 of 1,613 records stated an actual onset time, so onset is not
 * knowable from this source. Anything built on `start` must say "reported",
 * never "occurred". See REPORTING_CAVEAT below, which the UI renders verbatim.
 */

import {
  collection,
  getDocs,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';

export const REPORTING_CAVEAT =
  'These times are when somebody posted in the group, not when the fault started. ' +
  'Almost nobody records when their power actually went off, so this shows when ' +
  'the suburb complains — which is useful for knowing when to watch the groups, ' +
  'and is not the same thing as when outages happen.';

export type IncidentStatus = 'resolved' | 'ongoing' | 'unknown';

export interface OutageIncident {
  id: string;
  category: string;
  /** ISO timestamp of the first message, NOT of the fault starting. */
  start: string;
  end: string;
  hours: number;
  /** Distinct people who spoke about it. */
  voices: number;
  messages: number;
  streets: string[];
  refs: string[];
  status: IncidentStatus;
  sources: string[];
  lat: number | null;
  lng: number | null;
  located: boolean;
}

export interface OutageEscalation {
  id: string;
  ts: string;
  source: string;
  name: string | null;
  address: string | null;
  issue: string | null;
  refs: string[];
  categories: string[];
  reportedBy: string;
}

/** Cell numbers. The rules allow only a super_admin to read this collection. */
export interface OutageContact {
  id: string;
  phones: string[];
  name: string | null;
}

export async function fetchIncidents(): Promise<OutageIncident[]> {
  const snap = await getDocs(query(collection(db, 'outageIncidents'), orderBy('start', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as OutageIncident);
}

export async function fetchEscalations(): Promise<OutageEscalation[]> {
  const snap = await getDocs(query(collection(db, 'outageEscalations'), orderBy('ts', 'desc')));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as OutageEscalation);
}

/**
 * Cell numbers, for a super_admin.
 *
 * Returns an empty map rather than throwing when the rules refuse, because a
 * committee member opening this screen is not an error — they simply do not
 * get the numbers. The caller renders the rest of the page either way.
 */
export async function fetchContacts(): Promise<Record<string, OutageContact>> {
  try {
    const snap = await getDocs(collection(db, 'outageContacts'));
    const out: Record<string, OutageContact> = {};
    for (const d of snap.docs) out[d.id] = { id: d.id, ...d.data() } as OutageContact;
    return out;
  } catch {
    return {};
  }
}

// ── Derived views ───────────────────────────────────────────────────────────

export interface CategoryStat {
  category: string;
  incidents: number;
  resolved: number;
  ongoing: number;
  unknown: number;
  voices: number;
}

export function byCategory(incidents: OutageIncident[]): CategoryStat[] {
  const map = new Map<string, CategoryStat>();
  for (const i of incidents) {
    const s = map.get(i.category) ?? {
      category: i.category, incidents: 0, resolved: 0, ongoing: 0, unknown: 0, voices: 0,
    };
    s.incidents += 1;
    s.voices += i.voices;
    s[i.status] += 1;
    map.set(i.category, s);
  }
  return [...map.values()].sort((a, b) => b.incidents - a.incidents);
}

/** Month key → count, for the categories asked for. */
export function byMonth(
  incidents: OutageIncident[],
  categories: string[],
): { month: string; counts: Record<string, number> }[] {
  const months = new Map<string, Record<string, number>>();
  for (const i of incidents) {
    const key = i.start.slice(0, 7);
    const row = months.get(key) ?? Object.fromEntries(categories.map((c) => [c, 0]));
    if (categories.includes(i.category)) row[i.category] += 1;
    months.set(key, row);
  }
  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, counts]) => ({ month, counts }));
}

/**
 * Day-of-week × hour grid of when things get REPORTED. See REPORTING_CAVEAT.
 * Returns grid[day][hour], day 0 = Monday.
 */
export function reportingHeatmap(
  incidents: OutageIncident[],
  categories?: string[],
): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const i of incidents) {
    if (categories && !categories.includes(i.category)) continue;
    const d = new Date(i.start);
    const day = (d.getDay() + 6) % 7; // Monday-first
    grid[day][d.getHours()] += 1;
  }
  return grid;
}

export function worstStreets(
  incidents: OutageIncident[],
  limit = 10,
): { street: string; incidents: number }[] {
  const c = new Map<string, number>();
  for (const i of incidents) for (const s of i.streets) c.set(s, (c.get(s) ?? 0) + 1);
  return [...c.entries()]
    .map(([street, n]) => ({ street, incidents: n }))
    .sort((a, b) => b.incidents - a.incidents)
    .slice(0, limit);
}
