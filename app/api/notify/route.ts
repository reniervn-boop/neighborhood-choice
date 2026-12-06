/**
 * Fan-out: drain `notificationQueue` and send each message through Firebase
 * Cloud Messaging.
 *
 * This is the only place in the codebase that holds a service-account
 * credential, which is why residents queue documents instead of sending
 * directly: the credential can send to anyone, so it never leaves the server.
 *
 * ── Who may call this ───────────────────────────────────────────────────────
 * Either:
 *   • `Authorization: Bearer <NOTIFY_SECRET>` — the cron job, or an operator.
 *   • `Authorization: Bearer <firebase id token>` — a signed-in resident.
 *
 * The second one looks surprising but is deliberate. Draining the queue only
 * sends messages that are already in it, and queueing is already something a
 * signed-in resident may do. Letting the app kick the drain straight after
 * writing means a security alert goes out in seconds rather than waiting for
 * the next cron tick — which, for the one notification that actually matters,
 * is the difference between useful and decorative.
 *
 * With neither credential present the route refuses. It fails closed: an
 * unauthenticated request never drains anything.
 */

import { NextResponse } from 'next/server';
import { verifyIdToken } from '@/lib/server/verifyIdToken';
import { NOTIFY_TOPICS, type NotifyTopic } from '@/lib/types/notifications';
import { getFirebaseAdmin, type AdminHandles } from '@/lib/server/firebaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** How many queue documents one invocation will work through. */
const BATCH_SIZE = 50;
/** FCM accepts at most 500 tokens in one multicast. */
const FCM_CHUNK = 500;

/**
 * Firestore, Messaging and FieldValue under the service account.
 *
 * The bootstrap lives in `lib/server/firebaseAdmin.ts` — it was duplicated
 * here and in the escalation sweep, each decoding the same base64 blob
 * slightly differently. Returns null when no service account is configured,
 * which on a fresh checkout is the expected state: this route then reports
 * honestly that push is not set up rather than crashing.
 */
const getAdmin = getFirebaseAdmin;

function bearer(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token.trim() || null;
}

type Caller = { kind: 'cron' } | { kind: 'resident'; uid: string } | null;

async function authorise(request: Request): Promise<Caller> {
  const token = bearer(request);
  if (!token) return null;

  const secret = process.env.NOTIFY_SECRET || process.env.CRON_SECRET;
  // Length check first so a wrong-length guess cannot be timed.
  if (secret && token.length === secret.length && timingSafeEqual(token, secret)) {
    return { kind: 'cron' };
  }

  const user = await verifyIdToken(token);
  if (user) return { kind: 'resident', uid: user.uid };
  return null;
}

function timingSafeEqual(a: string, b: string): boolean {
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

interface QueueRow {
  id: string;
  topic?: NotifyTopic;
  uid?: string;
  title: string;
  body: string;
  url?: string;
}

/**
 * Collect every device token that should receive a message, keeping the owner
 * of each token so a dead one can be removed from the right resident.
 */
async function resolveTargets(
  db: FirebaseFirestore.Firestore,
  row: QueueRow,
): Promise<Map<string, string>> {
  const tokenOwners = new Map<string, string>();

  const absorb = (uid: string, tokens: unknown) => {
    if (!Array.isArray(tokens)) return;
    for (const token of tokens) {
      if (typeof token === 'string' && token.length > 0) tokenOwners.set(token, uid);
    }
  };

  if (row.uid) {
    const snap = await db.collection('pushTokens').doc(row.uid).get();
    if (snap.exists) {
      const data = snap.data() ?? {};
      // A resident always gets messages addressed to them personally; the topic
      // switches govern broadcasts, not "your report was fixed".
      absorb(row.uid, data.tokens);
    }
    return tokenOwners;
  }

  if (row.topic) {
    const snap = await db
      .collection('pushTokens')
      .where('topics', 'array-contains', row.topic)
      .get();
    for (const doc of snap.docs) {
      absorb(doc.id, doc.data()?.tokens);
    }
  }

  return tokenOwners;
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** FCM error codes that mean "this token is gone, stop using it". */
const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

async function sendRow(
  admin: AdminHandles,
  row: QueueRow,
): Promise<{ delivered: number; pruned: number; note?: string }> {
  const tokenOwners = await resolveTargets(admin.db, row);
  const tokens = [...tokenOwners.keys()];
  if (tokens.length === 0) {
    return { delivered: 0, pruned: 0, note: 'nobody is subscribed on a registered device' };
  }

  // Data-only. The service worker draws the notification itself; if we also
  // sent a `notification` block, Chrome would show its own and the resident
  // would get two buzzes for one break-in.
  const data: Record<string, string> = {
    title: row.title,
    body: row.body,
    url: row.url ?? '/',
    topic: row.topic ?? 'reports',
  };

  const urgent = row.topic === 'alerts';
  let delivered = 0;
  const dead: string[] = [];

  for (const batch of chunk(tokens, FCM_CHUNK)) {
    const response = await admin.messaging.sendEachForMulticast({
      tokens: batch,
      data,
      webpush: {
        headers: {
          Urgency: urgent ? 'high' : 'normal',
          // A load-shedding notice that arrives two days late is noise.
          TTL: urgent ? '86400' : '43200',
        },
        fcmOptions: { link: row.url ?? '/' },
      },
      android: { priority: urgent ? 'high' : 'normal' },
    });

    delivered += response.successCount;
    response.responses.forEach((result, index) => {
      if (result.success) return;
      const code = (result.error as { code?: string } | undefined)?.code ?? '';
      if (DEAD_TOKEN_CODES.has(code)) dead.push(batch[index]);
      else console.warn('[notify] send failed for one device:', code, result.error?.message);
    });
  }

  // Sweep dead tokens so the next broadcast is not 40% wasted calls.
  if (dead.length > 0) {
    const byUser = new Map<string, string[]>();
    for (const token of dead) {
      const owner = tokenOwners.get(token);
      if (!owner) continue;
      byUser.set(owner, [...(byUser.get(owner) ?? []), token]);
    }
    await Promise.allSettled(
      [...byUser.entries()].map(([uid, list]) =>
        admin.db
          .collection('pushTokens')
          .doc(uid)
          .set(
            { tokens: admin.fieldValue.arrayRemove(...list) },
            { merge: true },
          ),
      ),
    );
  }

  return { delivered, pruned: dead.length };
}

async function drain(): Promise<NextResponse> {
  const admin = await getAdmin();

  if (!admin) {
    // Honest degradation. The queue is still written, the in-app inbox still
    // works, and residents still see their notifications when they open the
    // app — but nothing reaches a closed phone, and we say so rather than
    // marking the queue as sent.
    const message =
      'Push is not configured: FIREBASE_ADMIN_SDK_JSON_BASE64 is not set (or is invalid), so no notification was sent to any device. Queued messages still appear in the in-app inbox.';
    console.warn(`[notify] ${message}`);
    return NextResponse.json({ ok: false, configured: false, sent: 0, message }, { status: 503 });
  }

  const snap = await admin.db
    .collection('notificationQueue')
    .where('status', '==', 'queued')
    .orderBy('createdAt', 'asc')
    .limit(BATCH_SIZE)
    .get();

  if (snap.empty) {
    return NextResponse.json({ ok: true, configured: true, processed: 0, sent: 0 });
  }

  let processed = 0;
  let sent = 0;
  let failed = 0;

  for (const doc of snap.docs) {
    const raw = doc.data() ?? {};
    const topic =
      typeof raw.topic === 'string' && (NOTIFY_TOPICS as readonly string[]).includes(raw.topic)
        ? (raw.topic as NotifyTopic)
        : undefined;

    const row: QueueRow = {
      id: doc.id,
      topic,
      uid: typeof raw.uid === 'string' ? raw.uid : undefined,
      title: typeof raw.title === 'string' ? raw.title : '',
      body: typeof raw.body === 'string' ? raw.body : '',
      url: typeof raw.url === 'string' ? raw.url : undefined,
    };
    processed += 1;

    if (!row.title || (!row.topic && !row.uid)) {
      await doc.ref.set(
        { status: 'skipped', error: 'malformed queue document', sentAt: Date.now() },
        { merge: true },
      );
      continue;
    }

    try {
      const result = await sendRow(admin, row);
      sent += result.delivered;
      await doc.ref.set(
        {
          // 'sent' even when nobody was subscribed: the message was handled and
          // must not be retried forever. `deliveredCount` tells the real story.
          status: 'sent',
          sentAt: Date.now(),
          deliveredCount: result.delivered,
          attempts: (typeof raw.attempts === 'number' ? raw.attempts : 0) + 1,
          ...(result.note ? { error: result.note } : {}),
        },
        { merge: true },
      );
    } catch (err) {
      failed += 1;
      const attempts = (typeof raw.attempts === 'number' ? raw.attempts : 0) + 1;
      console.error(`[notify] queue item ${doc.id} failed (attempt ${attempts}):`, err);
      await doc.ref.set(
        {
          // Three goes, then stop — a permanently broken message must not block
          // the queue behind it on every single cron tick.
          status: attempts >= 3 ? 'failed' : 'queued',
          attempts,
          error: err instanceof Error ? err.message : String(err),
        },
        { merge: true },
      );
    }
  }

  return NextResponse.json({ ok: true, configured: true, processed, sent, failed });
}

async function handle(request: Request): Promise<NextResponse> {
  const caller = await authorise(request);
  if (!caller) {
    return NextResponse.json(
      { ok: false, error: 'Not authorised.' },
      { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } },
    );
  }
  try {
    return await drain();
  } catch (err) {
    console.error('[notify] drain failed:', err);
    return NextResponse.json(
      { ok: false, error: 'The fan-out failed. Check the server logs.' },
      { status: 500 },
    );
  }
}

/** Vercel Cron issues GET requests. */
export async function GET(request: Request) {
  return handle(request);
}

/** The app calls POST right after queueing, so alerts do not wait for cron. */
export async function POST(request: Request) {
  return handle(request);
}
