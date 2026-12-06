/**
 * Data access for the trusted trades and help directory: `directory` and
 * `directoryEndorsements`.
 *
 * The people in this collection are mostly not app users. A plumber, a
 * gardener, a domestic worker and a babysitter end up here because a resident
 * put them here, and the only thing standing between them and 1 500
 * households having their mobile number is this code. So:
 *
 *   • no address field exists, at all, so none can be published by accident;
 *   • a listing can be hidden by anyone, immediately, with no committee step;
 *   • hiding is a status change, so the committee can still see what happened.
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
  arrayUnion,
  arrayRemove,
  deleteDoc,
  deleteField,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  DirectoryListing,
  DirectoryEndorsement,
  DirectoryStatus,
  EndorsementSummary,
  Trade,
} from '@/lib/types/community';

const COL = 'directory';
const ENDORSEMENTS = 'directoryEndorsements';

/**
 * How many listings one screen will hold.
 *
 * A suburb this size will have tens of trades, not thousands, so the whole
 * live directory fits in one bounded read and search can run in the browser —
 * which is how this app gets its first search box without a search service.
 */
export const DIRECTORY_MAX = 300;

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

export function toListing(id: string, data: Record<string, unknown>): DirectoryListing {
  return {
    id,
    trade: (data.trade as Trade) ?? 'other',
    name: (data.name as string) ?? '',
    phone: (data.phone as string) ?? '',
    whatsapp: str(data.whatsapp),
    description: (data.description as string) ?? '',
    areas: Array.isArray(data.areas) ? (data.areas as string[]) : [],
    endorsedBy: Array.isArray(data.endorsedBy) ? (data.endorsedBy as string[]) : [],
    endorsementCount: (data.endorsementCount as number) ?? 0,
    verified: Boolean(data.verified),
    verifiedBy: str(data.verifiedBy),
    verifiedByName: str(data.verifiedByName),
    verifiedAt: msOrUndefined(data.verifiedAt),
    addedBy: (data.addedBy as string) ?? '',
    addedByName: (data.addedByName as string) ?? 'A neighbour',
    consentConfirmed: Boolean(data.consentConfirmed),
    status: (data.status as DirectoryStatus) ?? 'live',
    createdAt: ms(data.createdAt, Date.now()),
    updatedAt: msOrUndefined(data.updatedAt),
    hiddenAt: msOrUndefined(data.hiddenAt),
    hiddenReason: str(data.hiddenReason) as DirectoryListing['hiddenReason'],
    hiddenNote: str(data.hiddenNote),
    removedBy: str(data.removedBy),
    removedAt: msOrUndefined(data.removedAt),
  };
}

export function toEndorsement(id: string, data: Record<string, unknown>): DirectoryEndorsement {
  return {
    id,
    listingId: (data.listingId as string) ?? '',
    uid: (data.uid as string) ?? '',
    area: (data.area as string) ?? 'the suburb',
    createdAt: ms(data.createdAt, Date.now()),
  };
}

// ─── listings ────────────────────────────────────────────────────────────────

export async function createListing(
  data: Omit<DirectoryListing, 'id' | 'createdAt' | 'endorsedBy' | 'endorsementCount' | 'verified'>,
): Promise<string> {
  const ref = await addDoc(
    collection(db, COL),
    clean({
      ...data,
      endorsedBy: [],
      endorsementCount: 0,
      verified: false,
      createdAt: serverTimestamp(),
    }),
  );
  return ref.id;
}

export async function getListing(id: string): Promise<DirectoryListing | null> {
  const snap = await getDoc(doc(db, COL, id));
  if (!snap.exists()) return null;
  return toListing(snap.id, snap.data() as Record<string, unknown>);
}

/**
 * Every live listing, most-endorsed first.
 *
 * Bounded by `DIRECTORY_MAX` — this app has no unbounded read left in it if
 * this one stays bounded. Trade filtering and search happen on the result.
 */
export async function getLiveListings(): Promise<DirectoryListing[]> {
  const snap = await getDocs(
    query(
      collection(db, COL),
      where('status', '==', 'live'),
      orderBy('endorsementCount', 'desc'),
      limit(DIRECTORY_MAX),
    ),
  );
  return snap.docs.map((d) => toListing(d.id, d.data() as Record<string, unknown>));
}

/** Listings that need the committee: hidden on request, or reported. */
export async function getListingsNeedingAttention(): Promise<DirectoryListing[]> {
  const snap = await getDocs(
    query(
      collection(db, COL),
      where('status', '==', 'hidden'),
      orderBy('hiddenAt', 'desc'),
      limit(50),
    ),
  );
  return snap.docs.map((d) => toListing(d.id, d.data() as Record<string, unknown>));
}

export async function updateListing(id: string, data: Record<string, unknown>): Promise<void> {
  await updateDoc(doc(db, COL, id), clean({ ...data, updatedAt: serverTimestamp() }));
}

// ─── endorsements ────────────────────────────────────────────────────────────

function endorsementId(listingId: string, uid: string): string {
  return `${listingId}_${uid}`;
}

export async function addEndorsement(
  listingId: string,
  uid: string,
  area: string,
): Promise<void> {
  const payload: Omit<DirectoryEndorsement, 'id'> = {
    listingId,
    uid,
    area,
    createdAt: Date.now(),
  };
  await setDoc(doc(db, ENDORSEMENTS, endorsementId(listingId, uid)), payload);
  await updateDoc(doc(db, COL, listingId), {
    endorsedBy: arrayUnion(uid),
    endorsementCount: increment(1),
  });
}

export async function removeEndorsement(listingId: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, ENDORSEMENTS, endorsementId(listingId, uid)));
  await updateDoc(doc(db, COL, listingId), {
    endorsedBy: arrayRemove(uid),
    endorsementCount: increment(-1),
  });
}

/**
 * "Recommended by 6 people in Ext 7."
 *
 * Aggregated by area and never shown per person: a neighbour needs to know
 * that people near them have used this plumber, not which of them did.
 */
export async function getEndorsementSummary(listingId: string): Promise<EndorsementSummary> {
  const snap = await getDocs(
    query(collection(db, ENDORSEMENTS), where('listingId', '==', listingId), limit(200)),
  );
  const counts = new Map<string, number>();
  snap.docs.forEach((d) => {
    const e = toEndorsement(d.id, d.data() as Record<string, unknown>);
    counts.set(e.area, (counts.get(e.area) ?? 0) + 1);
  });
  return {
    total: snap.size,
    byArea: [...counts.entries()]
      .map(([area, count]) => ({ area, count }))
      .sort((a, b) => b.count - a.count),
  };
}
