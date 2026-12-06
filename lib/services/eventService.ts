/**
 * The events engine.
 *
 * What it replaces: a hardcoded array holding one event — "Halloween Monster
 * Walk", `status: 'active'`, subtitle "Halloween 2025" — still badged LIVE
 * thirteen months after it happened, and repeated on the home screen. There
 * was no event data model at all, and the Events page told residents that
 * "Committee members can create events from the Committee Panel", which they
 * could not, because there was nothing to create them with.
 *
 * So: `startsAt` and `endsAt`, and no stored "active" flag anywhere. An event
 * that is over reads as over because the clock says so. RSVPs, so the
 * committee knows how many chops to buy. And residents propose events, which
 * is the difference between a calendar and a notice.
 *
 * The one part of the app with life in it is `app/events/halloween/` — every
 * persona noticed, and the young family said it was the only thing that would
 * get them out of the house. The point of this engine is that the next Monster
 * Walk, braai, market day or kids' morning takes ten minutes to set up instead
 * of a hardcoded page. An event with its own built pages sets `href` and the
 * card links there; everything else renders from the fields.
 */

import { withTimeout } from '@/lib/utils/async';
import { notifyTopic, notifyUser } from '@/lib/services/notificationService';
import * as repo from '@/lib/repositories/eventRepository';
import { checkContent, ModeratorIdentity, ServiceResult } from '@/lib/services/postService';
import {
  CommunityEvent,
  EventKind,
  EventRsvp,
  RsvpStatus,
  eventPhase,
  rsvpOpen,
} from '@/lib/types/community';

// ─── creating and proposing ──────────────────────────────────────────────────

export interface EventDraft {
  title: string;
  summary: string;
  description: string;
  kind: EventKind;
  /** ms since epoch, from a datetime-local input. */
  startsAt: number;
  endsAt: number;
  location: string;
  rsvpEnabled: boolean;
  rsvpClosesAt?: number;
  emoji?: string;
  href?: string;
  photoUrl?: string;
}

export interface SubmitEventInput extends EventDraft {
  authorId: string;
  authorName: string;
  /**
   * A committee member's event goes straight on the calendar. A resident's
   * becomes a proposal that a committee member has to approve.
   */
  isCommittee: boolean;
}

function validateDraft(draft: EventDraft): string | null {
  const title = draft.title.trim();
  if (title.length < 3) return 'Give the event a name.';
  if (title.length > 80) return 'Keep the name under 80 characters.';
  if (draft.summary.trim().length < 5) return 'Add a one-line summary for the card.';
  if (draft.summary.trim().length > 140) return 'Keep the summary under 140 characters.';
  if (draft.description.trim().length < 10) return 'Say a bit more about what is happening.';
  if (draft.description.trim().length > 3000) return 'Keep the description under 3 000 characters.';
  if (draft.location.trim().length < 3) return 'Where is it? Plain words are fine.';
  if (!draft.startsAt || !draft.endsAt) return 'Pick a start and an end time.';
  if (draft.endsAt <= draft.startsAt) return 'The end time has to be after the start time.';
  if (draft.endsAt - draft.startsAt > 14 * 24 * 3600_000) {
    return 'That is longer than two weeks. Is the end date right?';
  }
  if (draft.rsvpClosesAt && draft.rsvpClosesAt > draft.startsAt) {
    return 'RSVPs have to close by the time the event starts.';
  }
  return null;
}

export async function submitEvent(
  input: SubmitEventInput,
): Promise<ServiceResult<{ id: string; status: 'approved' | 'proposed' }>> {
  const problem = validateDraft(input);
  if (problem) return { error: problem };

  const check = checkContent(`${input.title} ${input.summary} ${input.description}`);
  if (!check.ok) return { error: check.message, contentCheck: check };

  const status = input.isCommittee ? 'approved' : 'proposed';

  const id = await repo.createEvent({
    title: input.title.trim(),
    summary: input.summary.trim(),
    description: input.description.trim(),
    kind: input.kind,
    startsAt: input.startsAt,
    endsAt: input.endsAt,
    location: input.location.trim(),
    status,
    href: input.href?.trim() || undefined,
    photoUrl: input.photoUrl?.trim() || undefined,
    emoji: input.emoji?.trim() || undefined,
    rsvpEnabled: input.rsvpEnabled,
    rsvpClosesAt: input.rsvpClosesAt,
    proposedBy: input.authorId,
    proposedByName: input.authorName,
    approvedBy: input.isCommittee ? input.authorId : undefined,
    approvedByName: input.isCommittee ? input.authorName : undefined,
    approvedAt: input.isCommittee ? Date.now() : undefined,
  });

  if (status === 'approved') {
    await notifyTopic('events', {
      title: input.title.trim(),
      body: `${formatWhen(input.startsAt)} · ${input.location.trim()}`,
      url: '/events',
    });
  }

  return { id, status };
}

// ─── committee decisions ─────────────────────────────────────────────────────

export async function approveEvent(
  event: CommunityEvent,
  moderator: ModeratorIdentity,
): Promise<void> {
  await repo.updateEvent(event.id, {
    status: 'approved',
    approvedBy: moderator.uid,
    approvedByName: moderator.name,
    approvedAt: Date.now(),
    declinedReason: null,
  });

  await notifyUser(event.proposedBy, {
    title: 'Your event is on the calendar',
    body: `${event.title} — ${formatWhen(event.startsAt)}`,
    url: '/events',
  });

  await notifyTopic('events', {
    title: event.title,
    body: `${formatWhen(event.startsAt)} · ${event.location}`,
    url: '/events',
  });
}

export async function declineEvent(
  event: CommunityEvent,
  moderator: ModeratorIdentity,
  reason: string,
): Promise<ServiceResult<{ ok: true }>> {
  if (reason.trim().length < 5) {
    return { error: 'Give the resident a reason — one line is enough.' };
  }
  await repo.updateEvent(event.id, {
    status: 'removed',
    declinedReason: reason.trim(),
    decidedBy: moderator.uid,
    decidedByName: moderator.name,
  });
  await notifyUser(event.proposedBy, {
    title: 'Your event idea was not taken up',
    body: reason.trim(),
    url: '/events',
  });
  return { ok: true };
}

export async function cancelEvent(
  event: CommunityEvent,
  moderator: ModeratorIdentity,
  reason: string,
): Promise<ServiceResult<{ ok: true }>> {
  if (reason.trim().length < 5) {
    return { error: 'Say why it is cancelled — people have made plans.' };
  }
  await repo.updateEvent(event.id, {
    status: 'cancelled',
    cancelledReason: reason.trim(),
    decidedBy: moderator.uid,
    decidedByName: moderator.name,
  });

  await notifyTopic('events', {
    title: `Cancelled: ${event.title}`,
    body: reason.trim(),
    url: '/events',
  });
  return { ok: true };
}

export async function editEvent(
  id: string,
  draft: EventDraft,
): Promise<ServiceResult<{ ok: true }>> {
  const problem = validateDraft(draft);
  if (problem) return { error: problem };

  const check = checkContent(`${draft.title} ${draft.summary} ${draft.description}`);
  if (!check.ok) return { error: check.message, contentCheck: check };

  await repo.updateEvent(id, {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    description: draft.description.trim(),
    kind: draft.kind,
    startsAt: draft.startsAt,
    endsAt: draft.endsAt,
    location: draft.location.trim(),
    rsvpEnabled: draft.rsvpEnabled,
    rsvpClosesAt: draft.rsvpClosesAt ?? null,
    emoji: draft.emoji?.trim() || null,
    href: draft.href?.trim() || null,
  });
  return { ok: true };
}

// ─── reading ─────────────────────────────────────────────────────────────────

export async function fetchUpcomingEvents(max = 10): Promise<CommunityEvent[]> {
  return withTimeout(repo.getUpcomingEvents(max));
}

export async function fetchPastEvents(max = 10): Promise<CommunityEvent[]> {
  return withTimeout(repo.getPastEvents(max));
}

export async function fetchProposedEvents(): Promise<CommunityEvent[]> {
  return withTimeout(repo.getProposedEvents());
}

export async function fetchEvent(id: string): Promise<CommunityEvent | null> {
  return withTimeout(repo.getEvent(id));
}

/**
 * The next real event, or null.
 *
 * This is the function the home screen uses (agent A4). It returns null when
 * there is nothing on — which is the honest answer, and the whole reason the
 * old home screen was still advertising a Halloween event from last year.
 */
export async function fetchNextEvent(): Promise<CommunityEvent | null> {
  try {
    const events = await withTimeout(repo.getUpcomingEvents(1));
    return events[0] ?? null;
  } catch {
    return null;
  }
}

// ─── RSVPs ───────────────────────────────────────────────────────────────────

export async function fetchMyRsvp(eventId: string, uid: string): Promise<EventRsvp | null> {
  try {
    return await withTimeout(repo.getMyRsvp(eventId, uid));
  } catch {
    return null;
  }
}

export async function fetchRsvps(eventId: string): Promise<EventRsvp[]> {
  return withTimeout(repo.getRsvps(eventId));
}

export interface RsvpInput {
  event: CommunityEvent;
  uid: string;
  name: string;
  status: RsvpStatus;
  adults: number;
  kids: number;
  note?: string;
  /** The resident's existing RSVP, so the counters move by the difference. */
  previous: EventRsvp | null;
}

export async function saveRsvp(input: RsvpInput): Promise<ServiceResult<{ ok: true }>> {
  if (!rsvpOpen(input.event)) {
    return { error: 'RSVPs for this one have closed.' };
  }
  if (input.status === 'going' && input.adults + input.kids < 1) {
    return { error: 'How many of you are coming?' };
  }
  if (input.adults + input.kids > 30) {
    return { error: 'That is a lot of people. Please let the committee know directly.' };
  }

  await repo.setRsvp(
    {
      eventId: input.event.id,
      uid: input.uid,
      name: input.name,
      status: input.status,
      adults: Math.max(0, Math.floor(input.adults)),
      kids: Math.max(0, Math.floor(input.kids)),
      note: input.note?.trim() || undefined,
    },
    input.previous,
  );
  return { ok: true };
}

// ─── formatting ──────────────────────────────────────────────────────────────

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function time(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "Saturday 14 February, 10:00" — South African order, no American dates. */
export function formatWhen(startsAt: number): string {
  const d = new Date(startsAt);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}, ${time(d)}`;
}

/** The full span, collapsing a same-day event to one date. */
export function formatSpan(startsAt: number, endsAt: number): string {
  const a = new Date(startsAt);
  const b = new Date(endsAt);
  const sameDay =
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  if (sameDay) {
    return `${DAYS[a.getDay()]} ${a.getDate()} ${MONTHS[a.getMonth()]}, ${time(a)}–${time(b)}`;
  }
  return `${a.getDate()} ${MONTHS[a.getMonth()]} ${time(a)} — ${b.getDate()} ${MONTHS[b.getMonth()]} ${time(b)}`;
}

/** "Tomorrow", "In 3 days", "On now", "2 weeks ago". Plain language, no jargon. */
export function formatRelative(event: CommunityEvent, now: number = Date.now()): string {
  const phase = eventPhase(event, now);
  if (phase === 'on_now') return 'Happening now';

  const target = phase === 'past' ? event.endsAt : event.startsAt;
  const days = Math.round(Math.abs(target - now) / 86_400_000);
  const hours = Math.round(Math.abs(target - now) / 3_600_000);

  if (phase === 'upcoming') {
    if (hours < 1) return 'Starting shortly';
    if (hours < 24) return `In ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
    if (days === 1) return 'Tomorrow';
    if (days < 14) return `In ${days} days`;
    return `In ${Math.round(days / 7)} weeks`;
  }

  if (hours < 24) return 'Earlier today';
  if (days === 1) return 'Yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  return `${Math.round(days / 30)} months ago`;
}
