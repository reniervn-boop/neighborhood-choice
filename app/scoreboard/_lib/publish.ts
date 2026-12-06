/**
 * Reading and publishing the public Scoreboard figures.
 *
 * The Scoreboard is readable by anyone with the link, and nobody who reads it
 * is signed in. Fault reports themselves must stay private — they carry a
 * resident's street address — so the page cannot simply query `reports`.
 *
 * Instead, one document, `publicStats/scoreboard`, holds counts and medians and
 * nothing else: no names, no addresses, no report ids. It is written by code
 * running as a signed-in committee member (the committee panel, and the daily
 * sweep signing in as the scoreboard user), and the security rules let anybody
 * read it.
 *
 * If nobody has ever published it, the page says so. It never guesses.
 */

import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { LifecycleReport, ScoreboardStats } from '@/lib/types/reports';
import { buildScoreboardStats } from './aggregate';

export const PUBLIC_STATS_COLLECTION = 'publicStats';
export const PUBLIC_STATS_DOC = 'scoreboard';
export const PUBLIC_STATS_PATH = `${PUBLIC_STATS_COLLECTION}/${PUBLIC_STATS_DOC}`;

/** Figures older than this are shown with a "these numbers are stale" note. */
export const STALE_AFTER_MS = 36 * 3_600_000;

/**
 * Work out the figures from the reports given and publish them.
 *
 * The caller must be signed in as committee or admin — the rules enforce it.
 * Returns what was published so the caller can show it without re-reading.
 */
export async function publishScoreboardStats(
  reports: LifecycleReport[],
  now = Date.now(),
): Promise<ScoreboardStats> {
  const stats = buildScoreboardStats(reports, now);
  await setDoc(doc(db, PUBLIC_STATS_COLLECTION, PUBLIC_STATS_DOC), stats);
  return stats;
}

/**
 * Read the published figures with the client SDK (used by the Ward page, where
 * a resident is already signed in). Returns null if they were never published.
 */
export async function fetchPublishedStats(): Promise<ScoreboardStats | null> {
  const snap = await getDoc(doc(db, PUBLIC_STATS_COLLECTION, PUBLIC_STATS_DOC));
  if (!snap.exists()) return null;
  return snap.data() as ScoreboardStats;
}

export function isStale(stats: ScoreboardStats, now = Date.now()): boolean {
  return now - stats.generatedAt > STALE_AFTER_MS;
}
