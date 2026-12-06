'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchCommunityReports,
  fetchLoadShedding,
  fetchNetworkStatus,
  fetchRoadClosures,
  fetchWaterNotices,
  pickHeadlineNotice,
  sortNotices,
} from '@/lib/services/cityService';
import { subscribeCityNotices } from '@/lib/repositories/cityRepository';
import type {
  CityNotice,
  CommunityReportsView,
  LoadSheddingView,
  NetworkStatusView,
  RoadClosuresView,
  WaterNoticesView,
} from '@/lib/types/city';
import { loadingDeadline } from '@/lib/utils/async';

/** How often to re-check load-shedding while the tab is open. */
const POLL_MS = 5 * 60 * 1000;

// ═══════════════════════════════════════════════════════════════════════════
// Load-shedding
// ═══════════════════════════════════════════════════════════════════════════

export interface LoadSheddingState {
  view: LoadSheddingView | null;
  loading: boolean;
  /** True when the fetch gave up — the UI says so rather than spinning. */
  failed: boolean;
  refresh: () => Promise<void>;
}

/**
 * Load-shedding for this block.
 *
 * Three things matter here:
 *  - `loading` is always resolved. The deadline guarantees it even if the
 *    request never settles, because a hanging spinner on the one screen people
 *    check at 06:00 is the whole problem this build is trying to fix.
 *  - It re-checks when the tab becomes visible again. Somebody who left the app
 *    open overnight must not see yesterday's stage.
 *  - A failed refresh keeps the last good view rather than blanking the card.
 */
export function useLoadShedding(): LoadSheddingState {
  const [view, setView] = useState<LoadSheddingView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // Avoids a setState after unmount, and avoids two in-flight fetches racing.
  const mounted = useRef(true);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const next = await fetchLoadShedding();
      if (!mounted.current) return;
      if (next) {
        setView(next);
        setFailed(false);
      } else {
        // Keep whatever we already had; only report failure if we have nothing.
        setFailed((prev) => (view === null ? true : prev));
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    mounted.current = true;
    const cancelDeadline = loadingDeadline(() => {
      if (mounted.current) {
        setLoading(false);
        setFailed(true);
      }
    });

    void fetchLoadShedding().then((next) => {
      cancelDeadline();
      if (!mounted.current) return;
      if (next) setView(next);
      else setFailed(true);
      setLoading(false);
    });

    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, POLL_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      mounted.current = false;
      cancelDeadline();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // `load` closes over `view` so it changes on every update; depending on it
    // would tear the interval down and rebuild it each poll. The effect only
    // needs to run once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { view, loading, failed, refresh: load };
}

// ═══════════════════════════════════════════════════════════════════════════
// ISP network status
// ═══════════════════════════════════════════════════════════════════════════

export interface NetworkStatusState {
  view: NetworkStatusView | null;
  loading: boolean;
  failed: boolean;
  refresh: () => Promise<void>;
}

/**
 * ISP status for the City screen.
 *
 * Deliberately simpler than `useLoadShedding`: no visibility-change refetch
 * and no polling. The route is CDN-cached for five minutes, so a poll would
 * mostly re-read the same cached answer, and somebody whose internet is down
 * is not watching this card update — they are following the steps under it.
 * The refresh button covers the case where they want to look again.
 */
export function useNetworkStatus(): NetworkStatusState {
  const [view, setView] = useState<NetworkStatusView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const next = await fetchNetworkStatus();
      if (!mounted.current) return;
      if (next) {
        setView(next);
        setFailed(false);
      } else {
        // Keep the last good view; only call it failed if we have nothing.
        setFailed((prev) => (view === null ? true : prev));
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [view]);

  useEffect(() => {
    mounted.current = true;
    const cancelDeadline = loadingDeadline(() => {
      if (mounted.current) {
        setLoading(false);
        setFailed(true);
      }
    });

    void fetchNetworkStatus().then((next) => {
      cancelDeadline();
      if (!mounted.current) return;
      if (next) setView(next);
      else setFailed(true);
      setLoading(false);
    });

    return () => {
      mounted.current = false;
      cancelDeadline();
    };
    // Runs once on mount. It deliberately does not call `load`, which closes
    // over `view`; only the refresh button does.
  }, []);

  return { view, loading, failed, refresh: load };
}

// ═══════════════════════════════════════════════════════════════════════════
// Water
// ═══════════════════════════════════════════════════════════════════════════

export interface WaterStatusState {
  /** What the neighbours are reporting right now. */
  reports: CommunityReportsView | null;
  /** What Johannesburg Water has published. */
  notices: WaterNoticesView | null;
  loading: boolean;
  /** True only when *both* sources came back with nothing. */
  failed: boolean;
  refresh: () => Promise<void>;
}

/**
 * The two halves of the water answer, fetched together.
 *
 * One hook rather than two because they answer one question between them and a
 * card with two independent spinners reads as broken. They are kept as
 * separate fields, though, and the card labels each: ESP's reports are
 * neighbours pressing a button, Johannesburg Water's notices are the utility
 * speaking, and conflating the two would be the kind of invented certainty the
 * build contract forbids.
 *
 * `Promise.all` over two calls that each resolve to null on failure, so one
 * dead source never hides the other. No polling: the reports route is cached
 * for two hours to stay inside the ESP credit budget, and the notices feed is
 * a bulletin board.
 */
export function useWaterStatus(): WaterStatusState {
  const [reports, setReports] = useState<CommunityReportsView | null>(null);
  const [notices, setNotices] = useState<WaterNoticesView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const [nextReports, nextNotices] = await Promise.all([
        fetchCommunityReports('water'),
        fetchWaterNotices(),
      ]);
      if (!mounted.current) return;
      if (nextReports) setReports(nextReports);
      if (nextNotices) setNotices(nextNotices);
      setFailed(!nextReports && !nextNotices);
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const cancelDeadline = loadingDeadline(() => {
      if (mounted.current) {
        setLoading(false);
        setFailed(true);
      }
    });

    void load().then(cancelDeadline);

    return () => {
      mounted.current = false;
      cancelDeadline();
    };
  }, [load]);

  return { reports, notices, loading, failed, refresh: load };
}

// ═══════════════════════════════════════════════════════════════════════════
// Road closures
// ═══════════════════════════════════════════════════════════════════════════

export interface RoadClosuresState {
  view: RoadClosuresView | null;
  loading: boolean;
  failed: boolean;
  refresh: () => Promise<void>;
}

/**
 * Road closures near the suburb.
 *
 * No polling — the route is cached for ten minutes to stay inside TomTom's
 * metered tier, and a barricade does not move while you are looking at it.
 */
export function useRoadClosures(): RoadClosuresState {
  const [view, setView] = useState<RoadClosuresView | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const mounted = useRef(true);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const next = await fetchRoadClosures();
      if (!mounted.current) return;
      if (next) {
        setView(next);
        setFailed(false);
      } else {
        setFailed(true);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const cancelDeadline = loadingDeadline(() => {
      if (mounted.current) {
        setLoading(false);
        setFailed(true);
      }
    });

    void load().then(cancelDeadline);

    return () => {
      mounted.current = false;
      cancelDeadline();
    };
  }, [load]);

  return { view, loading, failed, refresh: load };
}

// ═══════════════════════════════════════════════════════════════════════════
// Committee notices
// ═══════════════════════════════════════════════════════════════════════════

export interface CityNoticesState {
  notices: CityNotice[];
  /** The one to show on a cramped home screen, if any. */
  headline: CityNotice | null;
  loading: boolean;
  error: string | null;
}

/**
 * Live listener on `cityNotices`.
 *
 * Real-time on purpose: a committee member posting "water off in Hornbill
 * Road" should land on every open phone without a refresh. That immediacy is
 * the difference between a noticeboard and something people trust.
 */
export function useCityNotices(
  options: { limitCount?: number; includeExpired?: boolean } = {},
): CityNoticesState {
  const { limitCount = 20, includeExpired = false } = options;
  const [notices, setNotices] = useState<CityNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cancelDeadline = loadingDeadline(() => setLoading(false));

    const unsubscribe = subscribeCityNotices(
      (next) => {
        cancelDeadline();
        setNotices(sortNotices(next));
        setLoading(false);
      },
      (message) => {
        cancelDeadline();
        setError(message);
        setLoading(false);
      },
      { limitCount, includeExpired },
    );

    return () => {
      cancelDeadline();
      unsubscribe();
    };
  }, [limitCount, includeExpired]);

  const headline = useMemo(() => pickHeadlineNotice(notices), [notices]);

  return { notices, headline, loading, error };
}

// ═══════════════════════════════════════════════════════════════════════════
// Clock
// ═══════════════════════════════════════════════════════════════════════════

/**
 * A timestamp that ticks, for components that need to compare against "now".
 *
 * Calling `Date.now()` during render makes the render non-idempotent — React's
 * purity rule rejects it, and with good reason: two renders of the same props
 * would disagree about whether a slot has passed. Holding the clock in state
 * means a component re-renders when time moves, which is what is actually
 * wanted on a screen with a countdown on it.
 */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
}

/**
 * Milliseconds until `target`, ticking once a second.
 *
 * Returns null when there is no target, so a component can skip the countdown
 * without a magic number standing in for "nothing scheduled".
 *
 * It stops ticking once the target has passed — the poll above brings a fresh
 * schedule along shortly and there is nothing left to count down to.
 */
export function useCountdown(target: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (target === null) return;

    const timer = setInterval(() => {
      const next = Date.now();
      setNow(next);
      if (next >= target) clearInterval(timer);
    }, 1000);

    return () => clearInterval(timer);
  }, [target]);

  return target === null ? null : target - now;
}
