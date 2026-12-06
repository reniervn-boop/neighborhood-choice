/**
 * Firestore access for `whatsappInbox`.
 *
 * Documents in this collection are written **only** by the server, through the
 * Admin SDK, from app/api/whatsapp/webhook/route.ts. There is no client create
 * path and the rules forbid one: the whole point of the collection is that
 * everything in it arrived from outside and has not been approved yet.
 *
 * What the client may do is read it (staff only), mark an item handled, and
 * delete it. Nothing here publishes; publishing goes through the ordinary
 * `createCityNotice` path so an approved forward is indistinguishable from a
 * notice the committee typed, and carries the same expiry.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { CityNoticeKind, CityNoticeSeverity, InboxItem, InboxStatus } from '@/lib/types/city';

const COL = 'whatsappInbox';

const KINDS: CityNoticeKind[] = ['loadshedding', 'power', 'water', 'roads'];
const SEVERITIES: CityNoticeSeverity[] = ['info', 'warning', 'critical'];
const STATUSES: InboxStatus[] = ['pending', 'published', 'discarded'];

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/**
 * Read a document defensively.
 *
 * Everything in `suggested` came from a parser running over a stranger's text,
 * so nothing is trusted to be the right type on the way back out — a document
 * written by an older version of the webhook must not crash the panel that is
 * meant to clear it.
 */
function toItem(id: string, raw: Record<string, unknown>): InboxItem {
  const s = (raw.suggested ?? {}) as Record<string, unknown>;
  const kind = str(s.kind) as CityNoticeKind;
  const severity = str(s.severity) as CityNoticeSeverity;
  const status = str(raw.status) as InboxStatus;

  return {
    id,
    status: STATUSES.includes(status) ? status : 'pending',
    text: str(raw.text),
    fromLabel: str(raw.fromLabel, 'Someone'),
    fromHash: str(raw.fromHash),
    receivedAt: num(raw.receivedAt) ?? 0,
    suggested: {
      kind: KINDS.includes(kind) ? kind : 'power',
      severity: SEVERITIES.includes(severity) ? severity : 'warning',
      title: str(s.title, 'Forwarded message'),
      reference: typeof s.reference === 'string' ? s.reference : null,
      areas: Array.isArray(s.areas) ? s.areas.filter((a): a is string => typeof a === 'string') : [],
      endsAt: num(s.endsAt),
      warnings: Array.isArray(s.warnings)
        ? s.warnings.filter((w): w is string => typeof w === 'string')
        : [],
    },
    handledBy: typeof raw.handledBy === 'string' ? raw.handledBy : null,
    handledAt: num(raw.handledAt),
    noticeId: typeof raw.noticeId === 'string' ? raw.noticeId : null,
    expiresAt: num(raw.expiresAt) ?? 0,
  };
}

/**
 * Everything waiting for a committee member, newest first.
 *
 * Expired items are dropped in memory rather than filtered in the query, which
 * is the convention the rest of this codebase already settled on (see the note
 * at the top of cityRepository.ts) — a range filter plus an ordering on a
 * different field needs a composite index, and this needs none.
 */
export async function getPendingInbox(limitCount = 25): Promise<InboxItem[]> {
  const snap = await getDocs(
    query(
      collection(db, COL),
      where('status', '==', 'pending'),
      orderBy('receivedAt', 'desc'),
      limit(limitCount),
    ),
  );
  const now = Date.now();
  return snap.docs
    .map((d) => toItem(d.id, d.data() as Record<string, unknown>))
    .filter((item) => item.expiresAt === 0 || item.expiresAt > now);
}

/** Mark an item published, and record which notice it became. */
export async function markInboxPublished(
  id: string,
  uid: string,
  noticeId: string,
): Promise<void> {
  await updateDoc(doc(db, COL, id), {
    status: 'published',
    handledBy: uid,
    handledAt: Date.now(),
    noticeId,
  });
}

/**
 * Discard an item.
 *
 * A hard delete, not a status change. A forward the committee decided not to
 * publish is somebody else's message that this project has no reason to keep,
 * and "discarded" rows sitting in Firestore forever would be exactly the
 * quiet accumulation of other people's text that the design is trying to
 * avoid.
 */
export async function discardInboxItem(id: string): Promise<void> {
  await deleteDoc(doc(db, COL, id));
}
