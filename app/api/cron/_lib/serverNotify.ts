/**
 * Telling a resident something from the server.
 *
 * `lib/services/notificationService.ts` (A2) is the single front door for
 * notifications, but it uses the Firestore **client** SDK: called from a route
 * handler it logs a permission error and swallows it, so a resident would never
 * hear that their pothole had been chased. A2's handoff says as much and tells
 * server callers to write the queue document themselves.
 *
 * So this writes the same `notificationQueue` document A2's `notifyUser` writes
 * — same field names, same `status: 'queued'` — and A2's `/api/notify` fan-out
 * picks it up and sends the push. Two ways in, one queue, one sender.
 *
 * Two routes to the write, in order of preference:
 *
 *  1. **firebase-admin**, when `FIREBASE_ADMIN_SDK_JSON_BASE64` is set (the same
 *     credential A2's fan-out uses). Bypasses security rules, so it works no
 *     matter how `notificationQueue` is gated.
 *  2. **The signed-in client SDK**, as a fallback. The sweep signs in as a
 *     committee account before it does anything, so this write carries a staff
 *     identity — which is what the rules need for a `reports`-flavoured message.
 *
 * Never throws. A notification that fails must not undo the escalation that
 * earned it.
 */

import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { getFirebaseAdmin } from '@/lib/server/firebaseAdmin';

export interface ServerNotifyPayload {
  title: string;
  body: string;
  url?: string;
}

const QUEUE_COL = 'notificationQueue';
const MAX_TITLE = 80;
const MAX_BODY = 240;

function trim(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Queue one message with the Admin SDK. Returns false when it is not available.
 *
 * The credential bootstrap itself lives in `lib/server/firebaseAdmin.ts` — this
 * file used to carry its own copy, as did `/api/notify`, and three slightly
 * different decoders of the same base64 blob is two too many.
 */
async function queueWithAdmin(uid: string, payload: ServerNotifyPayload): Promise<boolean> {
  const admin = await getFirebaseAdmin();
  if (!admin) return false;

  try {
    await admin.db.collection(QUEUE_COL).add({
      uid,
      title: trim(payload.title, MAX_TITLE),
      body: trim(payload.body, MAX_BODY),
      ...(payload.url ? { url: payload.url } : {}),
      status: 'queued',
      attempts: 0,
      createdAt: admin.fieldValue.serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.error('serverNotify: Admin SDK write failed, falling back', err);
    return false;
  }
}

/**
 * Queue a notification for one resident from server code.
 *
 * Pass this to `setReportNotifier` before running anything that changes a
 * report's status on the server.
 */
export async function serverNotifyUser(uid: string, payload: ServerNotifyPayload): Promise<void> {
  if (!uid?.trim() || !payload?.title?.trim() || !payload?.body?.trim()) return;

  if (await queueWithAdmin(uid.trim(), payload)) return;

  // Fallback: the sweep is signed in as a committee account, so the client SDK
  // write carries a staff identity.
  try {
    await addDoc(collection(db, QUEUE_COL), {
      uid: uid.trim(),
      title: trim(payload.title, MAX_TITLE),
      body: trim(payload.body, MAX_BODY),
      ...(payload.url ? { url: payload.url } : {}),
      status: 'queued',
      attempts: 0,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('serverNotify: could not queue the notification (swallowed):', err);
  }
}
