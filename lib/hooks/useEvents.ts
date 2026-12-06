'use client';

/**
 * Events state.
 *
 * `nextEvent` is what the home screen renders. It is the first of the upcoming
 * events and it is honestly null when there is nothing on, which is the thing
 * the old hardcoded home screen could not do: it advertised a Halloween event
 * thirteen months after it finished because there was nothing for it to check
 * against.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  fetchUpcomingEvents,
  fetchPastEvents,
  fetchProposedEvents,
  fetchEvent,
  fetchMyRsvp,
  fetchRsvps,
} from '@/lib/services/eventService';
import { CommunityEvent, EventRsvp } from '@/lib/types/community';

export interface EventsState {
  upcoming: CommunityEvent[];
  past: CommunityEvent[];
  /** Resident proposals waiting for the committee. Empty unless `withProposals`. */
  proposed: CommunityEvent[];
  /** The soonest upcoming event, or null when the calendar is genuinely empty. */
  nextEvent: CommunityEvent | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * @param withProposals pass true for a committee member, who also sees the
 *   proposals queue. A resident never loads it.
 */
export function useEvents(withProposals = false): EventsState {
  const [upcoming, setUpcoming] = useState<CommunityEvent[]>([]);
  const [past, setPast] = useState<CommunityEvent[]>([]);
  const [proposed, setProposed] = useState<CommunityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [next, previous] = await Promise.all([
        fetchUpcomingEvents(),
        fetchPastEvents(6).catch(() => [] as CommunityEvent[]),
      ]);
      setUpcoming(next);
      setPast(previous);

      if (withProposals) {
        setProposed(await fetchProposedEvents().catch(() => []));
      } else {
        setProposed([]);
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'timeout'
          ? 'Events are taking too long to load. Check your signal and try again.'
          : 'Could not load events.',
      );
    } finally {
      setLoading(false);
    }
  }, [withProposals]);

  useEffect(() => {
    load();
  }, [load]);

  return {
    upcoming,
    past,
    proposed,
    nextEvent: upcoming[0] ?? null,
    loading,
    error,
    refresh: load,
  };
}

// ─── one event ───────────────────────────────────────────────────────────────

export interface EventDetailState {
  event: CommunityEvent | null;
  myRsvp: EventRsvp | null;
  /** The guest list. Only loaded for a committee member. */
  rsvps: EventRsvp[];
  loading: boolean;
  refresh: () => Promise<void>;
}

export function useEventDetail(
  eventId: string | null,
  uid: string | undefined,
  isCommittee = false,
): EventDetailState {
  const [event, setEvent] = useState<CommunityEvent | null>(null);
  const [myRsvp, setMyRsvp] = useState<EventRsvp | null>(null);
  const [rsvps, setRsvps] = useState<EventRsvp[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!eventId) {
      setEvent(null);
      setMyRsvp(null);
      setRsvps([]);
      return;
    }
    setLoading(true);
    try {
      const found = await fetchEvent(eventId);
      setEvent(found);
      setMyRsvp(uid ? await fetchMyRsvp(eventId, uid) : null);
      setRsvps(isCommittee ? await fetchRsvps(eventId).catch(() => []) : []);
    } catch {
      setEvent(null);
    } finally {
      setLoading(false);
    }
  }, [eventId, uid, isCommittee]);

  useEffect(() => {
    load();
  }, [load]);

  return { event, myRsvp, rsvps, loading, refresh: load };
}
