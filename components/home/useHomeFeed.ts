'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AGMWindow, Announcement, LocalAlert, Report } from '@/lib/types';
import type { CommunityEvent } from '@/lib/types/community';
import { fetchActiveAlerts, fetchAnnouncements } from '@/lib/services/noticeboardService';
import { fetchLatestAGM } from '@/lib/services/agmService';
import { getUserReports } from '@/lib/services/reportService';
import { fetchNextEvent } from '@/lib/services/eventService';
import { withTimeout } from '@/lib/utils/async';

/**
 * Everything the home screen renders, fetched once.
 *
 * ── The over-fetch this replaces ───────────────────────────────────────────────
 * The old home screen called `useNoticeboard()`, which opens two permanent
 * `onSnapshot` listeners and pulls 25 announcement documents — and then used
 * exactly one field off it, `alerts`, throwing the announcements away. So the
 * screen paid for 25 documents and two live sockets to render nothing from
 * them, on every visit, on mobile data.
 *
 * This hook takes only what the screen renders: up to six announcements (of
 * which three are shown), the active alerts, the resident's own reports, the
 * current AGM window, and the next event. One-shot reads, not listeners: a
 * home screen is read on arrival, and a resident who wants fresher data pulls
 * to refresh. Every read is bounded by `withTimeout` because the Firestore SDK
 * retries forever on a degraded connection rather than rejecting.
 *
 * Failures are per-section on purpose. If the AGM read fails the rest of the
 * screen must still render — a home screen that goes blank because one query
 * was denied is worse than a home screen with one section missing.
 */

/* ── Events ───────────────────────────────────────────────────────────────── */
/*
 * Agent A6's model, now that it exists. `fetchNextEvent()` never throws and
 * never hangs, returns `null` when the calendar is genuinely empty, and ranges
 * on `endsAt` — so an event that started an hour ago is still "next", which is
 * precisely when a home screen should be showing it. Phase comes from
 * `eventPhase()`, derived from the dates on every render and never stored.
 *
 * What this replaced: "Halloween Monster Walk is LIVE →" written into the JSX
 * with no date check, which advertised a 2025 event as live for thirteen
 * months. Nothing here is evergreen: no event means an honest empty state.
 */

/* ── The hook ─────────────────────────────────────────────────────────────── */

const LAST_SEEN_KEY = 'sx7ra:home:last-seen';

export interface HomeFeed {
  loading: boolean;
  /**
   * The clock reading this feed was built against.
   *
   * Every "2 days ago" and "closes Friday" on the home screen is measured from
   * here rather than from a Date.now() call inside a component body: reading
   * the clock during render is impure, the React Compiler rejects it, and two
   * sections rendering in the same pass could otherwise disagree about what
   * "now" is.
   */
  now: number;
  /** Set when every section failed — i.e. no connection at all. */
  offline: boolean;
  alerts: LocalAlert[];
  announcements: Announcement[];
  /** Newest announcement timestamp, including ones not shown. For staleness. */
  announcementTimestamps: number[];
  myReports: Report[];
  openReportCount: number;
  agm: AGMWindow | null;
  /**
   * The next event that has not finished yet — which includes one happening
   * right now. `null` means the calendar is genuinely empty, and the home
   * screen says so rather than showing anything evergreen.
   */
  nextEvent: CommunityEvent | null;
  /** When this resident last opened the home screen. Drives the "new" markers. */
  lastSeen: number | null;
  refresh: () => Promise<void>;
  refreshing: boolean;
}

export function useHomeFeed(userId: string | undefined): HomeFeed {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [offline, setOffline] = useState(false);
  const [alerts, setAlerts] = useState<LocalAlert[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [myReports, setMyReports] = useState<Report[]>([]);
  const [agm, setAgm] = useState<AGMWindow | null>(null);
  const [nextEvent, setNextEvent] = useState<CommunityEvent | null>(null);
  /* Zero until the first load lands. Callers render a skeleton while
     `loading` is true, so no section is ever handed the zero. */
  const [now, setNow] = useState<number>(0);

  /* Read the previous visit once, on mount, before anything overwrites it. */
  const lastSeenRef = useRef<number | null>(null);
  const [lastSeen, setLastSeen] = useState<number | null>(null);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LAST_SEEN_KEY);
      const parsed = raw ? Number(raw) : NaN;
      const value = Number.isFinite(parsed) ? parsed : null;
      lastSeenRef.current = value;
      setLastSeen(value);
    } catch {
      /* Private mode or a blocked store. The markers simply do not show. */
    }
  }, []);

  /* Stamp the visit only once the screen has had a moment to be read, so a
     resident who glances at the app and comes back in a minute still sees what
     was new. */
  useEffect(() => {
    if (loading) return;
    const t = setTimeout(() => {
      try {
        window.localStorage.setItem(LAST_SEEN_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
    }, 4000);
    return () => clearTimeout(t);
  }, [loading]);

  const load = useCallback(async () => {
    const now = Date.now();

    /*
     * allSettled, not all: five independent sections, and one denied read must
     * not blank the other four. The Firestore rules for `events` may not exist
     * yet, which would reject that one read and nothing else.
     */
    const [alertsRes, annRes, reportsRes, agmRes, eventsRes] = await Promise.allSettled([
      withTimeout(fetchActiveAlerts()),
      /* Six, not twenty-five: three are rendered, and the repository filters
         expired ones client-side so a little headroom avoids showing two when
         three exist. */
      withTimeout(fetchAnnouncements(6)),
      userId ? withTimeout(getUserReports(userId)) : Promise.resolve<Report[]>([]),
      withTimeout(fetchLatestAGM()),
      /* Already timeout-wrapped inside the service, but a second bound costs
         nothing and keeps every branch of this array behaving the same way. */
      withTimeout(fetchNextEvent()),
    ]);

    if (alertsRes.status === 'fulfilled') setAlerts(alertsRes.value.filter((a) => a.isActive));
    if (annRes.status === 'fulfilled') setAnnouncements(annRes.value);
    if (reportsRes.status === 'fulfilled') setMyReports(reportsRes.value);
    if (agmRes.status === 'fulfilled') setAgm(agmRes.value);
    if (eventsRes.status === 'fulfilled') setNextEvent(eventsRes.value);
    setNow(now);

    /* Only call it offline when both of the reads that always exist failed.
       One section failing is a rule or an index, not a lost connection. */
    setOffline(alertsRes.status === 'rejected' && annRes.status === 'rejected');
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  /* The resident's own open faults, newest first. "Open" means the association
     or the City still owes them an answer. */
  const openReports = myReports.filter(
    (r) => r.status === 'submitted' || r.status === 'approved' || r.status === 'submitted_to_jra',
  );

  return {
    loading,
    now,
    offline,
    alerts,
    announcements,
    announcementTimestamps: announcements.map((a) => a.publishedAt).filter(Boolean),
    myReports,
    openReportCount: openReports.length,
    agm,
    nextEvent,
    lastSeen,
    refresh,
    refreshing,
  };
}
