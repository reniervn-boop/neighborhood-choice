/**
 * Data access for the events engine: `events` and `eventRsvps`.
 *
 * What this replaces: a hardcoded array in `app/events/page.tsx` holding one
 * event, `status: 'active'`, subtitle "Halloween 2025", still badged LIVE
 * thirteen months later. Nothing here stores "active" or "live" — an event has
 * a `startsAt` and an `endsAt` and the UI works the rest out, so an event that
 * is over reads as over without anybody remembering to change it.
 */

import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  increment,
  deleteField,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  CommunityEvent,
  EventKind,
  EventRsvp,
  EventStatus,
  RsvpStatus,
} from '@/lib/types/community';

const COL = 'events';
const RSVPS = 'eventRsvps';

function ms(value: unknown, fallback = 0): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return fallback;
}

function msOrUndefined(value: unknown): number | undefined {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Strips `undefined`; an explicit `null` clears the field. */
function clean(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (v === undefined) continue;
    out[k] = v === null ? deleteField() : v;
  }
  return out;
}

export function toEvent(id: string, data: Record<string, unknown>): CommunityEvent {
  return {
    id,
    title: (data.title as string) ?? '',
    summary: (data.summary as string) ?? '',
    description: (data.description as string) ?? '',
    kind: (data.kind as EventKind) ?? 'other',
    startsAt: ms(data.startsAt),
    endsAt: ms(data.endsAt),
    location: (data.location as string) ?? '',
    status: (data.status as EventStatus) ?? 'proposed',
    href: str(data.href),
    photoUrl: str(data.photoUrl),
    emoji: str(data.emoji),
    rsvpEnabled: Boolean(data.rsvpEnabled),
    rsvpCount: (data.rsvpCount as number) ?? 0,
    rsvpGuestCount: (data.rsvpGuestCount as number) ?? 0,
    rsvpClosesAt: msOrUndefined(data.rsvpClosesAt),
    proposedBy: (data.proposedBy as string) ?? '',
    proposedByName: (data.proposedByName as string) ?? 'A neighbour',
    createdAt: ms(data.createdAt, Date.now()),
    approvedBy: str(data.approvedBy),
    approvedByName: str(data.approvedByName),
    approvedAt: msOrUndefined(data.approvedAt),
    declinedReason: str(data.declinedReason),
    cancelledReason: str(data.cancelledReason),
    decidedBy: str(data.decidedBy),
    decidedByName: str(data.decidedByName),
    updatedAt: msOrUndefined(data.updatedAt),
  };
}

export function toRsvp(id: string, data: Record<string, unknown>): EventRsvp {
  return {
    id,
    eventId: (data.eventId as string) ?? '',
    uid: (data.uid as string) ?? '',
    name: (data.name as string) ?? 'A neighbour',
    status: (data.status as RsvpStatus) ?? 'going',
    adults: (data.adults as number) ?? 1,
    kids: (data.kids as number) ?? 0,
    note: str(data.note),
    createdAt: ms(data.createdAt, Date.now()),
    updatedAt: msOrUndefined(data.updatedAt),
  };
}

// ─── events ──────────────────────────────────────────────────────────────────

export async function createEvent(
  data: Omit<CommunityEvent, 'id' | 'createdAt' | 'rsvpCount' | 'rsvpGuestCount'>,
): Promise<string> {
  const ref = await addDoc(
    collection(db, COL),
    clean({ ...data, rsvpCount: 0, rsvpGuestCount: 0, createdAt: serverTimestamp() }),
  );
  return ref.id;
}

export async function getEvent(id: string): Promise<CommunityEvent | null> {
  const snap = await getDoc(doc(db, COL, id));
  if (!snap.exists()) return null;
  return toEvent(snap.id, snap.data() as Record<string, unknown>);
}

/**
 * Approved events that have not finished yet, soonest first.
 *
 * Ranged on `endsAt` rather than `startsAt` so an event that is halfway
 * through — the braai that started an hour ago — is still an upcoming event
 * and still on the home screen, which is exactly when it matters most.
 */
export async function getUpcomingEvents(
  max = 10,
  now: number = Date.now(),
): Promise<CommunityEvent[]> {
  const snap = await getDocs(
    query(
      collection(db, COL),
      where('status', '==', 'approved'),
      where('endsAt', '>=', now),
      orderBy('endsAt', 'asc'),
      limit(max),
    ),
  );
  return snap.docs
    .map((d) => toEvent(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => a.startsAt - b.startsAt);
}

/** Events that are over, most recent first. They render as past, not as LIVE. */
export async function getPastEvents(
  max = 10,
  now: number = Date.now(),
): Promise<CommunityEvent[]> {
  const snap = await getDocs(
    query(
      collection(db, COL),
      where('status', '==', 'approved'),
      where('endsAt', '<', now),
      orderBy('endsAt', 'desc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toEvent(d.id, d.data() as Record<string, unknown>));
}

/** Resident proposals waiting for a committee member to look at them. */
export async function getProposedEvents(max = 20): Promise<CommunityEvent[]> {
  const snap = await getDocs(
    query(
      collection(db, COL),
      where('status', '==', 'proposed'),
      orderBy('createdAt', 'desc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toEvent(d.id, d.data() as Record<string, unknown>));
}

export async function updateEvent(id: string, data: Record<string, unknown>): Promise<void> {
  await updateDoc(doc(db, COL, id), clean({ ...data, updatedAt: serverTimestamp() }));
}

// ─── RSVPs ───────────────────────────────────────────────────────────────────

function rsvpId(eventId: string, uid: string): string {
  return `${eventId}_${uid}`;
}

export async function getMyRsvp(eventId: string, uid: string): Promise<EventRsvp | null> {
  const snap = await getDoc(doc(db, RSVPS, rsvpId(eventId, uid)));
  if (!snap.exists()) return null;
  return toRsvp(snap.id, snap.data() as Record<string, unknown>);
}

/**
 * Writes the RSVP and keeps the two counters on the event in step.
 *
 * The counters exist so a card can say "23 households, 61 people" without
 * reading every RSVP, and `previous` is passed in so changing an RSVP adjusts
 * the counters by the difference instead of double-counting.
 */
export async function setRsvp(
  data: Omit<EventRsvp, 'id' | 'createdAt'> & { createdAt?: number },
  previous: EventRsvp | null,
): Promise<void> {
  const ref = doc(db, RSVPS, rsvpId(data.eventId, data.uid));
  await setDoc(
    ref,
    clean({
      ...data,
      createdAt: previous?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    }),
  );

  const wasGoing = previous?.status === 'going';
  const isGoing = data.status === 'going';
  const headsBefore = wasGoing ? (previous?.adults ?? 0) + (previous?.kids ?? 0) : 0;
  const headsAfter = isGoing ? data.adults + data.kids : 0;

  const countDelta = (isGoing ? 1 : 0) - (wasGoing ? 1 : 0);
  const headDelta = headsAfter - headsBefore;

  if (countDelta !== 0 || headDelta !== 0) {
    await updateDoc(doc(db, COL, data.eventId), {
      rsvpCount: increment(countDelta),
      rsvpGuestCount: increment(headDelta),
    });
  }
}

/** The guest list, for the committee. Oldest first. */
export async function getRsvps(eventId: string, max = 300): Promise<EventRsvp[]> {
  const snap = await getDocs(
    query(
      collection(db, RSVPS),
      where('eventId', '==', eventId),
      orderBy('createdAt', 'asc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toRsvp(d.id, d.data() as Record<string, unknown>));
}
