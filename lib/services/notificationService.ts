/**
 * The notification spine.
 *
 * Everything that wants to reach a resident goes through here. The two
 * functions other agents call — `notifyTopic` and `notifyUser` — do not talk to
 * Firebase Cloud Messaging. They append a document to `notificationQueue`, and
 * the server route at `/api/notify` drains that queue and does the sending.
 *
 * Two reasons for the queue:
 *
 *  1. Sending to FCM needs a service-account credential. That credential must
 *     never be shipped to a browser, so a resident's phone cannot send — but it
 *     can write a document, which is a thing Firestore rules can police.
 *  2. The same documents are the in-app inbox. A resident who had notifications
 *     switched off, or who was offline, can still see what they missed.
 *
 * **These functions never throw.** A failed notification must never roll back
 * the write that triggered it: if the queue write fails because the resident
 * drove into a dead spot, the fault report they just submitted still stands.
 * Failures are logged and swallowed.
 *
 * Note on layering: the Firestore calls live in this file rather than a
 * `notificationRepository` because the build contract assigns this one file to
 * this agent. Splitting the data access out is a tidy-up for a later pass.
 */

import {
  Timestamp,
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  limit as fsLimit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase/config';
import {
  DEFAULT_TOPICS,
  NOTIFY_TOPICS,
  type NotifyPayload,
  type NotifyTopic,
  type PushTokenDoc,
  type QueuedNotification,
  isNotifyTopic,
} from '@/lib/types/notifications';

// Re-exported so callers can use the single import the build contract names.
export type { NotifyTopic };

const QUEUE_COL = 'notificationQueue';
const TOKENS_COL = 'pushTokens';
const READS_COL = 'notificationReads';

/** Push payloads are small by design — FCM caps the whole message at 4 KB. */
const MAX_TITLE = 80;
const MAX_BODY = 240;

function clean(value: string, max: number): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, max);
}

function toMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  return Date.now();
}

/**
 * Build the queue document, dropping every `undefined` — Firestore rejects
 * `undefined` values outright.
 */
function queueDoc(
  payload: NotifyPayload,
  target: { topic: NotifyTopic } | { uid: string },
): Record<string, unknown> {
  const data: Record<string, unknown> = {
    title: clean(payload.title, MAX_TITLE),
    body: clean(payload.body, MAX_BODY),
    status: 'queued',
    attempts: 0,
    createdAt: serverTimestamp(),
  };
  // Attribution. The rules refuse a forged author, so if a resident broadcasts
  // something on the neighbour feed the committee can see who sent it.
  const authorId = auth.currentUser?.uid;
  if (authorId) data.createdBy = authorId;
  if (payload.url) data.url = payload.url.trim();
  if ('topic' in target) data.topic = target.topic;
  else data.uid = target.uid;
  return data;
}

/**
 * Nudge the server to drain the queue now.
 *
 * Without this a notification waits for the next cron tick. For a break-in
 * alert that wait is the whole value of the feature, so the browser asks the
 * server to go immediately — using the resident's own ID token, which the route
 * accepts precisely because draining can only send what is already queued.
 *
 * Fire and forget: it is an optimisation, and the cron run is the guarantee.
 */
async function kickFanOut(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const current = auth.currentUser;
    if (!current) return;
    const token = await current.getIdToken();
    // `keepalive` so the request survives the resident navigating away the
    // instant after they tap Send.
    await fetch('/api/notify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true,
    });
  } catch (err) {
    console.warn('Could not trigger the notification fan-out; cron will pick it up:', err);
  }
}

// ─── The two functions other agents call ─────────────────────────────────────

/**
 * Queue a push/in-app notification to everyone subscribed to a topic.
 * Safe to call from client code. Never throws.
 */
export async function notifyTopic(topic: NotifyTopic, payload: NotifyPayload): Promise<void> {
  try {
    if (!isNotifyTopic(topic)) {
      console.warn(`notifyTopic: unknown topic "${topic}" — nothing queued`);
      return;
    }
    if (!payload?.title?.trim() || !payload?.body?.trim()) {
      console.warn('notifyTopic: title and body are both required — nothing queued');
      return;
    }
    await addDoc(collection(db, QUEUE_COL), queueDoc(payload, { topic }));
    void kickFanOut();
  } catch (err) {
    console.error('notifyTopic failed (swallowed):', err);
  }
}

/**
 * Notify a single resident (e.g. their report changed status).
 * Safe to call from client code. Never throws.
 */
export async function notifyUser(uid: string, payload: NotifyPayload): Promise<void> {
  try {
    if (!uid?.trim()) {
      console.warn('notifyUser: no uid — nothing queued');
      return;
    }
    if (!payload?.title?.trim() || !payload?.body?.trim()) {
      console.warn('notifyUser: title and body are both required — nothing queued');
      return;
    }
    await addDoc(collection(db, QUEUE_COL), queueDoc(payload, { uid: uid.trim() }));
    void kickFanOut();
  } catch (err) {
    console.error('notifyUser failed (swallowed):', err);
  }
}

// ─── Device tokens ───────────────────────────────────────────────────────────

function parseTokenDoc(uid: string, data: Record<string, unknown> | undefined): PushTokenDoc {
  const rawTokens = Array.isArray(data?.tokens) ? data.tokens : [];
  const rawTopics = Array.isArray(data?.topics) ? data.topics : [];
  return {
    uid,
    tokens: rawTokens.filter((t): t is string => typeof t === 'string' && t.length > 0),
    topics: rawTopics.filter(isNotifyTopic),
    updatedAt: toMillis(data?.updatedAt),
  };
}

/** Read a resident's devices and topic choices. Returns null if never set up. */
export async function getPushSettings(uid: string): Promise<PushTokenDoc | null> {
  try {
    const snap = await getDoc(doc(db, TOKENS_COL, uid));
    if (!snap.exists()) return null;
    return parseTokenDoc(uid, snap.data() as Record<string, unknown>);
  } catch (err) {
    console.error('getPushSettings failed:', err);
    return null;
  }
}

/**
 * Store an FCM registration token for this device.
 *
 * `arrayUnion` because one resident legitimately has several devices — phone,
 * tablet, the PC in the study — and each gets its own token. Registering on the
 * tablet must not silently unsubscribe the phone.
 *
 * On first registration the resident's topics default to `alerts` only.
 */
export async function registerPushToken(uid: string, token: string): Promise<void> {
  if (!uid || !token) return;
  try {
    const existing = await getPushSettings(uid);
    const topics = existing?.topics?.length ? existing.topics : [...DEFAULT_TOPICS];
    await setDoc(
      doc(db, TOKENS_COL, uid),
      {
        uid,
        tokens: arrayUnion(token),
        topics,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err) {
    console.error('registerPushToken failed:', err);
  }
}

/**
 * Drop a token — the resident switched notifications off on this device, or the
 * fan-out route found it dead.
 */
export async function removePushToken(uid: string, token: string): Promise<void> {
  if (!uid || !token) return;
  try {
    await setDoc(
      doc(db, TOKENS_COL, uid),
      { uid, tokens: arrayRemove(token), updatedAt: serverTimestamp() },
      { merge: true },
    );
  } catch (err) {
    console.error('removePushToken failed:', err);
  }
}

// ─── Topic subscriptions ─────────────────────────────────────────────────────

/** What this resident has chosen to hear about. Defaults to `alerts` only. */
export async function getTopics(uid: string): Promise<NotifyTopic[]> {
  const settings = await getPushSettings(uid);
  if (!settings) return [...DEFAULT_TOPICS];
  return settings.topics;
}

/** Replace the whole topic list. Throws on failure so the UI can say so. */
export async function saveTopics(uid: string, topics: NotifyTopic[]): Promise<void> {
  const unique = NOTIFY_TOPICS.filter((t) => topics.includes(t));
  await setDoc(
    doc(db, TOKENS_COL, uid),
    { uid, topics: unique, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

// ─── The in-app inbox ────────────────────────────────────────────────────────

function parseQueued(id: string, data: Record<string, unknown>): QueuedNotification {
  const item: QueuedNotification = {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    body: typeof data.body === 'string' ? data.body : '',
    createdAt: toMillis(data.createdAt),
    status: (data.status as QueuedNotification['status']) ?? 'queued',
  };
  if (isNotifyTopic(data.topic)) item.topic = data.topic;
  if (typeof data.uid === 'string') item.uid = data.uid;
  if (typeof data.url === 'string') item.url = data.url;
  if (typeof data.deliveredCount === 'number') item.deliveredCount = data.deliveredCount;
  return item;
}

/**
 * Everything this resident was meant to see: messages addressed to them, plus
 * broadcasts on the topics they subscribe to.
 *
 * Two queries rather than one, because Firestore rules cannot filter a
 * collection query — a single unfiltered read would be rejected the moment it
 * touched another resident's message.
 */
export async function getInbox(
  uid: string,
  topics: NotifyTopic[],
  limitCount = 30,
): Promise<QueuedNotification[]> {
  const items = new Map<string, QueuedNotification>();

  const queries = [
    query(
      collection(db, QUEUE_COL),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      fsLimit(limitCount),
    ),
  ];

  // `in` takes at most 30 values; we have five topics, so one query is enough.
  if (topics.length > 0) {
    queries.push(
      query(
        collection(db, QUEUE_COL),
        where('topic', 'in', topics),
        orderBy('createdAt', 'desc'),
        fsLimit(limitCount),
      ),
    );
  }

  const results = await Promise.allSettled(queries.map((q) => getDocs(q)));
  for (const result of results) {
    if (result.status === 'rejected') {
      console.error('getInbox: one query failed, showing the rest:', result.reason);
      continue;
    }
    for (const d of result.value.docs) {
      items.set(d.id, parseQueued(d.id, d.data() as Record<string, unknown>));
    }
  }

  return [...items.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, limitCount);
}

/** When this resident last opened the inbox. 0 if never. */
export async function getLastSeenAt(uid: string): Promise<number> {
  try {
    const snap = await getDoc(doc(db, READS_COL, uid));
    if (!snap.exists()) return 0;
    return toMillis((snap.data() as Record<string, unknown>).lastSeenAt);
  } catch (err) {
    console.error('getLastSeenAt failed:', err);
    return 0;
  }
}

/**
 * Mark everything up to now as read. One watermark per resident instead of a
 * read flag per message — one small write instead of twenty.
 */
export async function markInboxSeen(uid: string): Promise<void> {
  if (!uid) return;
  try {
    await setDoc(
      doc(db, READS_COL, uid),
      { uid, lastSeenAt: Date.now(), updatedAt: serverTimestamp() },
      { merge: true },
    );
  } catch (err) {
    console.error('markInboxSeen failed:', err);
  }
}
