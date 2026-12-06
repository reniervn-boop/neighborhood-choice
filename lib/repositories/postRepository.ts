/**
 * Data access for the feed and for the moderation spine that sits under it:
 * `posts`, `postComments`, `postReactions`, `postReports`, `moderationEvents`
 * and `moderationAppeals`.
 *
 * Nothing here deletes a document. Removal is `status: 'removed'` plus a
 * reason and an actor, because the committee has to be able to show its work.
 */

import {
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  increment,
  serverTimestamp,
  deleteField,
  Timestamp,
  QueryDocumentSnapshot,
  DocumentData,
  QueryConstraint,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import {
  Post,
  PostComment,
  PostReaction,
  PostReport,
  PostKind,
  PostStatus,
  ModerationEvent,
  ModerationAppeal,
  AppealStatus,
  ReportReason,
  ModerationTargetType,
  ModerationOutcome,
  Page,
  FEED_PAGE_SIZE,
} from '@/lib/types/community';

const POSTS = 'posts';
const COMMENTS = 'postComments';
const REACTIONS = 'postReactions';
const REPORTS = 'postReports';
const EVENTS = 'moderationEvents';
const APPEALS = 'moderationAppeals';

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Firestore stores timestamps two ways in this codebase. Read both. */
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

/**
 * Drops every `undefined` so Firestore never sees one, and turns an explicit
 * `null` into a field delete — which is how a caller clears `pinnedUntil` or
 * `hiddenReason` rather than leaving a stale value behind.
 */
export function clean(payload: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (v === undefined) continue;
    out[k] = v === null ? deleteField() : v;
  }
  return out;
}

type Cursor = QueryDocumentSnapshot<DocumentData>;

/** Narrows the opaque cursor from `Page<T>` back to a usable snapshot. */
function asCursor(cursor: unknown): Cursor | null {
  return cursor instanceof QueryDocumentSnapshot ? (cursor as Cursor) : null;
}

/**
 * Runs a paged query and returns a real cursor.
 *
 * Asks for one more document than the page size so `hasMore` is a fact rather
 * than a guess, then drops the extra.
 */
async function paged<T>(
  col: string,
  constraints: QueryConstraint[],
  pageSize: number,
  cursor: unknown,
  map: (id: string, data: Record<string, unknown>) => T,
): Promise<Page<T>> {
  const after = asCursor(cursor);
  const q = query(
    collection(db, col),
    ...constraints,
    ...(after ? [startAfter(after)] : []),
    limit(pageSize + 1),
  );
  const snap = await getDocs(q);
  const docs = snap.docs.slice(0, pageSize);
  return {
    items: docs.map((d) => map(d.id, d.data() as Record<string, unknown>)),
    cursor: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore: snap.docs.length > pageSize,
  };
}

// ─── mappers ─────────────────────────────────────────────────────────────────

export function toPost(id: string, data: Record<string, unknown>): Post {
  return {
    id,
    authorId: (data.authorId as string) ?? '',
    authorName: (data.authorName as string) ?? 'A neighbour',
    kind: (data.kind as PostKind) ?? 'notice',
    title: (data.title as string) ?? '',
    body: (data.body as string) ?? '',
    street: str(data.street),
    photoUrl: str(data.photoUrl),
    status: (data.status as PostStatus) ?? 'live',
    createdAt: ms(data.createdAt, Date.now()),
    commentCount: (data.commentCount as number) ?? 0,
    reactionCount: (data.reactionCount as number) ?? 0,
    pinned: Boolean(data.pinned),
    pinnedUntil: msOrUndefined(data.pinnedUntil),
    reportCount: (data.reportCount as number) ?? 0,
    removedBy: str(data.removedBy),
    removedByName: str(data.removedByName),
    removedAt: msOrUndefined(data.removedAt),
    removedReason: str(data.removedReason) as ReportReason | undefined,
    removedNote: str(data.removedNote),
    updatedAt: msOrUndefined(data.updatedAt),
  };
}

export function toComment(id: string, data: Record<string, unknown>): PostComment {
  return {
    id,
    postId: (data.postId as string) ?? '',
    parentId: str(data.parentId),
    authorId: (data.authorId as string) ?? '',
    authorName: (data.authorName as string) ?? 'A neighbour',
    body: (data.body as string) ?? '',
    createdAt: ms(data.createdAt, Date.now()),
    status: (data.status as PostStatus) ?? 'live',
    removedBy: str(data.removedBy),
    removedAt: msOrUndefined(data.removedAt),
    removedReason: str(data.removedReason) as ReportReason | undefined,
  };
}

export function toReport(id: string, data: Record<string, unknown>): PostReport {
  return {
    id,
    targetType: (data.targetType as ModerationTargetType) ?? 'post',
    targetId: (data.targetId as string) ?? '',
    postId: (data.postId as string) ?? '',
    reporterId: (data.reporterId as string) ?? '',
    reporterName: (data.reporterName as string) ?? 'A neighbour',
    reason: (data.reason as ReportReason) ?? 'other',
    note: str(data.note),
    createdAt: ms(data.createdAt, Date.now()),
    resolved: Boolean(data.resolved),
    resolvedBy: str(data.resolvedBy),
    resolvedByName: str(data.resolvedByName),
    resolvedAt: msOrUndefined(data.resolvedAt),
    outcome: str(data.outcome) as ModerationOutcome | undefined,
  };
}

export function toModerationEvent(id: string, data: Record<string, unknown>): ModerationEvent {
  return {
    id,
    targetType: (data.targetType as ModerationTargetType) ?? 'post',
    targetId: (data.targetId as string) ?? '',
    action: (data.action as ModerationEvent['action']) ?? 'reported',
    reason: str(data.reason) as ReportReason | undefined,
    note: str(data.note),
    actorId: (data.actorId as string) ?? '',
    actorName: (data.actorName as string) ?? 'Committee',
    actorRole: (data.actorRole as ModerationEvent['actorRole']) ?? 'committee',
    reportId: str(data.reportId),
    createdAt: ms(data.createdAt, Date.now()),
  };
}

export function toAppeal(id: string, data: Record<string, unknown>): ModerationAppeal {
  return {
    id,
    targetType: (data.targetType as ModerationTargetType) ?? 'post',
    targetId: (data.targetId as string) ?? '',
    authorId: (data.authorId as string) ?? '',
    authorName: (data.authorName as string) ?? 'A neighbour',
    body: (data.body as string) ?? '',
    removedBy: (data.removedBy as string) ?? '',
    status: (data.status as AppealStatus) ?? 'open',
    createdAt: ms(data.createdAt, Date.now()),
    decidedBy: str(data.decidedBy),
    decidedByName: str(data.decidedByName),
    decidedAt: msOrUndefined(data.decidedAt),
    decisionNote: str(data.decisionNote),
  };
}

// ─── posts ───────────────────────────────────────────────────────────────────

export async function createPost(
  data: Omit<Post, 'id' | 'createdAt' | 'commentCount' | 'reactionCount' | 'reportCount'>,
): Promise<string> {
  const ref = await addDoc(
    collection(db, POSTS),
    clean({
      ...data,
      commentCount: 0,
      reactionCount: 0,
      reportCount: 0,
      createdAt: serverTimestamp(),
    }),
  );
  return ref.id;
}

export async function getPost(id: string): Promise<Post | null> {
  const snap = await getDoc(doc(db, POSTS, id));
  if (!snap.exists()) return null;
  return toPost(snap.id, snap.data() as Record<string, unknown>);
}

/**
 * The chronological feed, newest first.
 *
 * No ranking. At 1 500 households a ranked board is noise, and a predictable
 * one is a board residents trust — you scroll until you reach what you read
 * last time and you are done.
 */
export async function getFeedPage(options: {
  kind?: PostKind;
  cursor?: unknown;
  pageSize?: number;
}): Promise<Page<Post>> {
  const constraints: QueryConstraint[] = [where('status', '==', 'live')];
  if (options.kind) constraints.push(where('kind', '==', options.kind));
  constraints.push(orderBy('createdAt', 'desc'));

  return paged(
    POSTS,
    constraints,
    options.pageSize ?? FEED_PAGE_SIZE,
    options.cursor,
    toPost,
  );
}

/**
 * The handful of posts that sit above the chronological feed.
 *
 * `pinnedUntil` is filtered here rather than in the query so a resident's
 * 12-hour urgent pin drops off by itself without a cron job; the committee's
 * own pins have no `pinnedUntil` and stay until they unpin them.
 */
export async function getPinnedPosts(now: number = Date.now()): Promise<Post[]> {
  const snap = await getDocs(
    query(
      collection(db, POSTS),
      where('status', '==', 'live'),
      where('pinned', '==', true),
      orderBy('createdAt', 'desc'),
      limit(10),
    ),
  );
  return snap.docs
    .map((d) => toPost(d.id, d.data() as Record<string, unknown>))
    .filter((p) => p.pinnedUntil === undefined || p.pinnedUntil > now)
    .slice(0, 5);
}

/** A resident's own posts, removed ones included — they are entitled to see those. */
export async function getPostsByAuthor(authorId: string, max = 30): Promise<Post[]> {
  const snap = await getDocs(
    query(
      collection(db, POSTS),
      where('authorId', '==', authorId),
      orderBy('createdAt', 'desc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toPost(d.id, d.data() as Record<string, unknown>));
}

export async function updatePost(id: string, data: Record<string, unknown>): Promise<void> {
  await updateDoc(doc(db, POSTS, id), clean({ ...data, updatedAt: serverTimestamp() }));
}

/** Bumps the counter a resident is allowed to touch on someone else's post. */
export async function bumpPostCounter(
  id: string,
  field: 'commentCount' | 'reactionCount' | 'reportCount',
  by: number,
): Promise<void> {
  await updateDoc(doc(db, POSTS, id), { [field]: increment(by) });
}

// ─── comments ────────────────────────────────────────────────────────────────

export async function createComment(
  data: Omit<PostComment, 'id' | 'createdAt'>,
): Promise<string> {
  const ref = await addDoc(
    collection(db, COMMENTS),
    clean({ ...data, createdAt: serverTimestamp() }),
  );
  return ref.id;
}

/**
 * Every comment on a post, oldest first, removed ones included.
 *
 * Removed comments come back on purpose: the thread renders a tombstone where
 * they were. A gap with no explanation looks like censorship; "removed by the
 * committee" is the opposite.
 */
export async function getComments(postId: string, max = 100): Promise<PostComment[]> {
  const snap = await getDocs(
    query(
      collection(db, COMMENTS),
      where('postId', '==', postId),
      orderBy('createdAt', 'asc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toComment(d.id, d.data() as Record<string, unknown>));
}

export async function getComment(id: string): Promise<PostComment | null> {
  const snap = await getDoc(doc(db, COMMENTS, id));
  if (!snap.exists()) return null;
  return toComment(snap.id, snap.data() as Record<string, unknown>);
}

export async function updateComment(id: string, data: Record<string, unknown>): Promise<void> {
  await updateDoc(doc(db, COMMENTS, id), clean(data));
}

// ─── reactions ───────────────────────────────────────────────────────────────

function reactionId(postId: string, uid: string): string {
  return `${postId}_${uid}`;
}

export async function getMyReaction(postId: string, uid: string): Promise<boolean> {
  const snap = await getDoc(doc(db, REACTIONS, reactionId(postId, uid)));
  return snap.exists();
}

/** Which of these posts the resident has already reacted to. One read per post, cached. */
export async function getMyReactions(postIds: string[], uid: string): Promise<Set<string>> {
  const results = await Promise.all(
    postIds.map(async (postId) => {
      try {
        const snap = await getDoc(doc(db, REACTIONS, reactionId(postId, uid)));
        return snap.exists() ? postId : null;
      } catch {
        return null;
      }
    }),
  );
  return new Set(results.filter((r): r is string => r !== null));
}

export async function addReaction(postId: string, uid: string): Promise<void> {
  const payload: Omit<PostReaction, 'id'> = { postId, uid, createdAt: Date.now() };
  await setDoc(doc(db, REACTIONS, reactionId(postId, uid)), payload);
}

/**
 * The one place this file deletes anything.
 *
 * Un-reacting is not moderation — there is nothing to keep a record of, and
 * leaving a tombstone for a tap on a thumb would be absurd.
 */
export async function removeReaction(postId: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, REACTIONS, reactionId(postId, uid)));
}

// ─── reports ─────────────────────────────────────────────────────────────────

export async function createReport(
  data: Omit<PostReport, 'id' | 'createdAt' | 'resolved'>,
): Promise<string> {
  const ref = await addDoc(
    collection(db, REPORTS),
    clean({ ...data, resolved: false, createdAt: serverTimestamp() }),
  );
  return ref.id;
}

/** Has this resident already reported this thing? Stops double-reporting. */
export async function hasReported(targetId: string, reporterId: string): Promise<boolean> {
  const snap = await getDocs(
    query(
      collection(db, REPORTS),
      where('targetId', '==', targetId),
      where('reporterId', '==', reporterId),
      limit(1),
    ),
  );
  return !snap.empty;
}

export async function getOpenReports(max = 50): Promise<PostReport[]> {
  const snap = await getDocs(
    query(
      collection(db, REPORTS),
      where('resolved', '==', false),
      orderBy('createdAt', 'asc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toReport(d.id, d.data() as Record<string, unknown>));
}

export async function getResolvedReports(max = 30): Promise<PostReport[]> {
  const snap = await getDocs(
    query(
      collection(db, REPORTS),
      where('resolved', '==', true),
      orderBy('createdAt', 'desc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toReport(d.id, d.data() as Record<string, unknown>));
}

/** Every open report against one piece of content — the queue groups by target. */
export async function getReportsForTarget(targetId: string): Promise<PostReport[]> {
  const snap = await getDocs(
    query(collection(db, REPORTS), where('targetId', '==', targetId), limit(50)),
  );
  return snap.docs.map((d) => toReport(d.id, d.data() as Record<string, unknown>));
}

export async function resolveReport(
  id: string,
  data: { resolvedBy: string; resolvedByName: string; outcome: ModerationOutcome },
): Promise<void> {
  await updateDoc(
    doc(db, REPORTS, id),
    clean({ ...data, resolved: true, resolvedAt: serverTimestamp() }),
  );
}

// ─── moderation audit trail ──────────────────────────────────────────────────

export async function logModerationEvent(
  data: Omit<ModerationEvent, 'id' | 'createdAt'>,
): Promise<string> {
  const ref = await addDoc(
    collection(db, EVENTS),
    clean({ ...data, createdAt: serverTimestamp() }),
  );
  return ref.id;
}

/** The trail for one piece of content, oldest first. */
export async function getModerationTrail(targetId: string): Promise<ModerationEvent[]> {
  const snap = await getDocs(
    query(
      collection(db, EVENTS),
      where('targetId', '==', targetId),
      orderBy('createdAt', 'asc'),
      limit(50),
    ),
  );
  return snap.docs.map((d) => toModerationEvent(d.id, d.data() as Record<string, unknown>));
}

/** The whole log, newest first — what the committee answers to. */
export async function getModerationLog(max = 50): Promise<ModerationEvent[]> {
  const snap = await getDocs(
    query(collection(db, EVENTS), orderBy('createdAt', 'desc'), limit(max)),
  );
  return snap.docs.map((d) => toModerationEvent(d.id, d.data() as Record<string, unknown>));
}

// ─── appeals ─────────────────────────────────────────────────────────────────

export async function createAppeal(
  data: Omit<ModerationAppeal, 'id' | 'createdAt' | 'status'>,
): Promise<string> {
  const ref = await addDoc(
    collection(db, APPEALS),
    clean({ ...data, status: 'open', createdAt: serverTimestamp() }),
  );
  return ref.id;
}

export async function getOpenAppeals(max = 30): Promise<ModerationAppeal[]> {
  const snap = await getDocs(
    query(
      collection(db, APPEALS),
      where('status', '==', 'open'),
      orderBy('createdAt', 'asc'),
      limit(max),
    ),
  );
  return snap.docs.map((d) => toAppeal(d.id, d.data() as Record<string, unknown>));
}

export async function getAppealsForTarget(targetId: string): Promise<ModerationAppeal[]> {
  const snap = await getDocs(
    query(collection(db, APPEALS), where('targetId', '==', targetId), limit(10)),
  );
  return snap.docs.map((d) => toAppeal(d.id, d.data() as Record<string, unknown>));
}

export async function decideAppeal(
  id: string,
  data: {
    status: Exclude<AppealStatus, 'open'>;
    decidedBy: string;
    decidedByName: string;
    decisionNote?: string;
  },
): Promise<void> {
  await updateDoc(doc(db, APPEALS, id), clean({ ...data, decidedAt: serverTimestamp() }));
}

// ─── author display names ────────────────────────────────────────────────────

/**
 * The display name for a post, read from `publicProfiles/{uid}`.
 *
 * Never from `users/{uid}`: that document holds home addresses, ERF numbers,
 * cell numbers and membership status. A feed that reads it would be one
 * misplaced security rule away from publishing where everyone lives.
 */
export async function getPublicName(uid: string, fallback = 'A neighbour'): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    if (!snap.exists()) return fallback;
    const data = snap.data() as Record<string, unknown>;
    return (str(data.name) ?? str(data.firstName)) ?? fallback;
  } catch {
    return fallback;
  }
}
