/**
 * Turn ESP's raw responses into the one shape the screens consume.
 *
 * Pure functions, no I/O — the route handler does the fetching. Kept server
 * side with the ESP client because these functions know ESP's field names and
 * nothing in the browser should need to.
 *
 * ── The rule this file exists to enforce ────────────────────────────────────
 * "Off now" and "next slot" come ONLY from ESP's `events` list, which ESP
 * documents as the sorted list of upcoming events with the current stage
 * already applied. The raw `schedule.days` pattern is passed through untouched
 * as a reference table and is never used to decide whether the power is off.
 *
 * Deriving "off now" from the raw pattern would mean deciding which stages are
 * cumulative — at stage 4, do you get stage 4's slots, or stages 1 to 4
 * combined? ESP does not document that, so working it out would be a guess,
 * and a guess here tells somebody their power is on when it is not.
 */

import type {
  LoadSheddingProblem,
  LoadSheddingSlot,
  LoadSheddingView,
  SchedulePatternDay,
  StageReading,
} from '@/lib/types/city';
import type { EspScheduleResponse, EspStatusResponse } from './espClient';

const SAST = 'Africa/Johannesburg';

/** "2026-12-06" for the given instant, in South African calendar terms. */
export function sastDateKey(ms: number): string {
  // en-CA formats as YYYY-MM-DD, which sorts and compares as a string.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAST,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));
}

/** Epoch ms, or null when the timestamp is missing or unparseable. */
function toMillis(iso: string | undefined): number | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Read one authority's stage out of the `/status` response. */
export function readStage(
  status: EspStatusResponse,
  key: string,
): StageReading | null {
  const entry = status.status?.[key];
  if (!entry) return null;

  const stage = Number.parseInt(entry.stage ?? '', 10);
  if (!Number.isFinite(stage)) return null;

  return {
    name: entry.name ?? key,
    stage,
    updatedAt: toMillis(entry.stage_updated),
  };
}

/** Every municipality key ESP returned, so the committee can find Joburg's. */
export function municipalityKeys(status: EspStatusResponse): string[] {
  return Object.keys(status.status ?? {}).sort();
}

/** ESP's upcoming `events`, as slots, dropping anything unparseable. */
export function eventsToSlots(schedule: EspScheduleResponse): LoadSheddingSlot[] {
  const events = schedule.events ?? [];
  const slots: LoadSheddingSlot[] = [];

  for (const event of events) {
    const start = toMillis(event.start);
    const end = toMillis(event.end);
    // A slot without both ends cannot be shown as a time range, and showing
    // half of one is worse than leaving it out.
    if (start === null || end === null || end <= start) continue;
    slots.push({ start, end, note: event.note?.trim() || 'Power off' });
  }

  return slots.sort((a, b) => a.start - b.start);
}

/** The raw standing pattern, passed straight through. */
export function readPattern(schedule: EspScheduleResponse): SchedulePatternDay[] {
  const days = schedule.schedule?.days ?? [];
  const out: SchedulePatternDay[] = [];

  for (const day of days) {
    if (!day.date) continue;

    const byStage = (day.schedule ?? [])
      .map((entry) => {
        const slots: LoadSheddingSlot[] = [];
        for (const slot of entry.slots ?? []) {
          const start = toMillis(slot.start);
          const end = toMillis(slot.end);
          if (start === null || end === null || end <= start) continue;
          slots.push({ start, end, note: entry.name?.trim() || '' });
        }
        return {
          stageName: entry.name?.trim() || 'Unnamed',
          slots: slots.sort((a, b) => a.start - b.start),
        };
      })
      .filter((entry) => entry.slots.length > 0);

    if (byStage.length === 0) continue;
    out.push({ date: day.date, dayName: day.name?.trim() || '', byStage });
  }

  return out;
}

/** An honest "nothing to show, and here is why" view. */
export function problemView(
  problem: LoadSheddingProblem,
  quotaRemaining: number | null = null,
): LoadSheddingView {
  return {
    status: 'problem',
    problem,
    national: null,
    municipal: null,
    effectiveStage: null,
    scheduleName: null,
    offNow: null,
    nextSlot: null,
    today: [],
    tomorrow: [],
    pattern: [],
    fetchedAt: Date.now(),
    cached: false,
    quotaRemaining,
    availableMunicipalityKeys: [],
  };
}

export interface BuildViewArgs {
  status: EspStatusResponse;
  /** Null when the stage is 0 and the schedule call was skipped. */
  schedule: EspScheduleResponse | null;
  /** Optional municipal key from cityConfig. */
  municipalityKey: string;
  /** Committee's own label for the block, if they set one. */
  blockLabel: string;
  fetchedAt: number;
  cached: boolean;
  quotaRemaining: number | null;
  now?: number;
}

/** Assemble the view the screens render. */
export function buildView({
  status,
  schedule,
  municipalityKey,
  blockLabel,
  fetchedAt,
  cached,
  quotaRemaining,
  now = Date.now(),
}: BuildViewArgs): LoadSheddingView {
  const national = readStage(status, 'eskom');
  const municipal = municipalityKey ? readStage(status, municipalityKey) : null;

  // A municipality that has declared its own stage overrides the national one —
  // that is the whole point of the municipal keys on `/status`.
  const effective = municipal ?? national;

  const slots = schedule ? eventsToSlots(schedule) : [];
  const offNow = slots.find((s) => s.start <= now && s.end > now) ?? null;
  const nextSlot = slots.find((s) => s.start > now) ?? null;

  const todayKey = sastDateKey(now);
  // South Africa has no daylight saving, so a flat 24 hours is exact.
  const tomorrowKey = sastDateKey(now + 86_400_000);

  return {
    status: 'ok',
    problem: null,
    national,
    municipal,
    effectiveStage: effective ? effective.stage : null,
    scheduleName: blockLabel || schedule?.name?.trim() || null,
    offNow,
    nextSlot,
    today: slots.filter((s) => sastDateKey(s.start) === todayKey),
    tomorrow: slots.filter((s) => sastDateKey(s.start) === tomorrowKey),
    pattern: schedule ? readPattern(schedule) : [],
    fetchedAt,
    cached,
    quotaRemaining,
    availableMunicipalityKeys: municipalityKeys(status),
  };
}
