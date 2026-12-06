'use client';

/**
 * Directory state, including the app's first search.
 *
 * One bounded read of the live listings, then search and trade filtering in
 * the browser. At this suburb's size that is instant, works off the Firestore
 * cache when the signal drops, and needs no search service — which the stack
 * does not have and may not gain a dependency for.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchDirectory,
  fetchListing,
  fetchEndorsementSummary,
  searchListings,
  tradesPresent,
} from '@/lib/services/directoryService';
import { DirectoryListing, EndorsementSummary, Trade } from '@/lib/types/community';

export interface DirectoryState {
  /** Everything live, before filtering. */
  all: DirectoryListing[];
  /** What the current search and trade filter leave. */
  results: DirectoryListing[];
  /** Trades that actually have someone in them. */
  trades: Trade[];
  term: string;
  setTerm: (term: string) => void;
  trade: Trade | undefined;
  setTrade: (trade: Trade | undefined) => void;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useDirectory(): DirectoryState {
  const [all, setAll] = useState<DirectoryListing[]>([]);
  const [term, setTerm] = useState('');
  const [trade, setTrade] = useState<Trade | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setAll(await fetchDirectory());
    } catch (err) {
      setError(
        err instanceof Error && err.message === 'timeout'
          ? 'The directory is taking too long to load. Check your signal and try again.'
          : 'Could not load the directory.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const results = useMemo(() => searchListings(all, term, trade), [all, term, trade]);
  const trades = useMemo(() => tradesPresent(all), [all]);

  return {
    all,
    results,
    trades,
    term,
    setTerm,
    trade,
    setTrade,
    loading,
    error,
    refresh: load,
  };
}

// ─── one listing ─────────────────────────────────────────────────────────────

export interface ListingState {
  listing: DirectoryListing | null;
  endorsements: EndorsementSummary | null;
  loading: boolean;
  notFound: boolean;
  refresh: () => Promise<void>;
}

export function useListing(id: string): ListingState {
  const [listing, setListing] = useState<DirectoryListing | null>(null);
  const [endorsements, setEndorsements] = useState<EndorsementSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const found = await fetchListing(id);
      if (!found) {
        setNotFound(true);
        return;
      }
      setListing(found);
      // The area breakdown is a nice-to-have; the number and the phone are not.
      setEndorsements(await fetchEndorsementSummary(id).catch(() => null));
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  return { listing, endorsements, loading, notFound, refresh: load };
}
