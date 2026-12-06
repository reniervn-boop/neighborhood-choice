/**
 * Firestore access for `cityNotices`.
 *
 * Shape is fixed by BUILD-CONTRACT.md:
 *   { kind, title, body, severity, startsAt, endsAt, source, createdBy, createdAt }
 * plus `expiresAt` and `feedId`, which this layer adds — see lib/types/city.ts
 * for why every notice must carry a hard expiry.
 *
 * Reads deliberately do not filter on `expiresAt` in the query. A range filter
 * plus an ordering on a different field needs a composite index, and the rest of
 * this codebase (alertRepository) already settled on "order by createdAt, drop
 * the expired ones in memory". Matching it means no new index and no deploy
 * step between writing this and it working.
 */

import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type {
  CityNotice,
  CityNoticeDraft,
  CityNoticeKind,
  CityNoticeSeverity,
} from '@/lib/types/city';

const COL = 'cityNotices';

const KINDS: CityNoticeKind[] = ['loadshedding', 'power', 'water', 'roads'];
const SEVERITIES: CityNoticeSeverity[] = ['info', 'warning', 'critical'];

/** Epoch ms from whatever Firestore handed back. */
function millis(value: unknown): number | null {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

/**
 * Map a document to a notice.
 *
 * Exported so the hook can map snapshots without going through a second read,
 * the same way `toAnnouncementDoc` is used by useNoticeboard.
 */
export function toCityNotice(
  id: string,
  data: Record<string, unknown>,
): CityNotice {
  const kind = data.kind as CityNoticeKind;
  const severity = data.severity as CityNoticeSeverity;
  const createdAt = millis(data.createdAt) ?? Date.now();
  const startsAt = millis(data.startsAt) ?? createdAt;

  return {
    id,
    // Unknown values from an older or hand-edited document would otherwise
    // reach the UI and look up a missing icon.
    kind: KINDS.includes(kind) ? kind : 'power',
    title: typeof data.title === 'string' ? data.title : '',
    body: typeof data.body === 'string' ? data.body : '',
    severity: SEVERITIES.includes(severity) ? severity : 'info',
    startsAt,
    endsAt: millis(data.endsAt),
    source: typeof data.source === 'string' ? data.source : '',
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt,
    // A legacy document with no expiry is treated as already expired rather
    // than as immortal. Staleness is the thing this app is trying to cure.
    expiresAt: millis(data.expiresAt) ?? 0,
    feedId: typeof data.feedId === 'string' ? data.feedId : 'committee',
  };
}

/** Still worth showing to a resident. */
export function isLive(notice: CityNotice, now = Date.now()): boolean {
  return notice.expiresAt > now;
}

/**
 * Write a notice.
 *
 * Firestore rejects `undefined`, so every field is given a concrete value here
 * and `endsAt` is stored as `null` when nobody has said when it is coming back.
 */
export async function createCityNotice(draft: CityNoticeDraft): Promise<string> {
  const ref = await addDoc(collection(db, COL), {
    kind: draft.kind,
    title: draft.title,
    body: draft.body,
    severity: draft.severity,
    startsAt: draft.startsAt,
    endsAt: draft.endsAt ?? null,
    source: draft.source,
    createdBy: draft.createdBy,
    expiresAt: draft.expiresAt,
    feedId: draft.feedId ?? 'committee',
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Most recent notices, newest first, expired ones removed. */
export async function getCityNotices(limitCount = 20): Promise<CityNotice[]> {
  const snap = await getDocs(
    query(collection(db, COL), orderBy('createdAt', 'desc'), limit(limitCount)),
  );
  const now = Date.now();
  return snap.docs
    .map((d) => toCityNotice(d.id, d.data() as Record<string, unknown>))
    .filter((n) => isLive(n, now));
}

/** Including expired ones — the committee needs to see what has lapsed. */
export async function getAllCityNotices(limitCount = 50): Promise<CityNotice[]> {
  const snap = await getDocs(
    query(collection(db, COL), orderBy('createdAt', 'desc'), limit(limitCount)),
  );
  return snap.docs.map((d) => toCityNotice(d.id, d.data() as Record<string, unknown>));
}

/**
 * Live listener. Returns the unsubscribe function.
 *
 * `includeExpired` is for the committee view; resident screens leave it off.
 */
export function subscribeCityNotices(
  onChange: (notices: CityNotice[]) => void,
  onError: (message: string) => void,
  options: { limitCount?: number; includeExpired?: boolean } = {},
): () => void {
  const { limitCount = 20, includeExpired = false } = options;

  return onSnapshot(
    query(collection(db, COL), orderBy('createdAt', 'desc'), limit(limitCount)),
    (snap) => {
      const now = Date.now();
      const all = snap.docs.map((d) =>
        toCityNotice(d.id, d.data() as Record<string, unknown>),
      );
      onChange(includeExpired ? all : all.filter((n) => isLive(n, now)));
    },
    (err) => onError(err.message),
  );
}

/** Pull a notice down early — the water came back sooner than they said. */
export async function expireCityNotice(id: string): Promise<void> {
  await updateDoc(doc(db, COL, id), { expiresAt: Date.now() });
}

/** Correct a notice already up. Only the fields the committee can edit. */
export async function updateCityNotice(
  id: string,
  patch: Partial<
    Pick<CityNotice, 'title' | 'body' | 'severity' | 'endsAt' | 'source' | 'expiresAt'>
  >,
): Promise<void> {
  // Strip undefined before it reaches Firestore.
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) clean[key] = value;
  }
  if (Object.keys(clean).length === 0) return;
  await updateDoc(doc(db, COL, id), clean);
}

export async function deleteCityNotice(id: string): Promise<void> {
  await deleteDoc(doc(db, COL, id));
}
