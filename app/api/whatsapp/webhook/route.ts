/**
 * The WhatsApp inbox — Meta Cloud API webhook.
 *
 * ── What this is for ────────────────────────────────────────────────────────
 * The fastest outage information in Johannesburg is on WhatsApp: the City
 * Power Randburg SDC channel, the Joburg Water groups, the neighbourhood watch.
 * None of it can be read programmatically — Meta's Groups API caps a group at
 * 8 participants and sees only groups your own number created, and the public
 * channel page serves no posts at all. Both checked, not assumed.
 *
 * So a human forwards. A committee member reading the City Power channel
 * forwards the post worth keeping to this number, and it lands here as a
 * draft. The forward IS the editorial decision; this route just does the
 * typing.
 *
 * ── What this route will not do ─────────────────────────────────────────────
 * Publish anything. Every message becomes `status: 'pending'` in the inbox and
 * waits for a committee member. Three independent reasons, documented at
 * length in lib/server/whatsappNotice.ts: an open phone number is an open door,
 * this app moderates its own posts and cannot moderate someone else's, and a
 * human approving is the POPIA basis that a regular expression is not.
 *
 * ── Three gates before a message is even stored ─────────────────────────────
 *   1. The X-Hub-Signature-256 HMAC must verify against WHATSAPP_APP_SECRET,
 *      compared in constant time. Without this the endpoint is a public write
 *      to the committee's panel for anyone who finds the URL.
 *   2. The sender must be on WHATSAPP_ALLOWED_SENDERS. Signature verification
 *      proves the message came from Meta; it says nothing about who sent it.
 *   3. The body must be text under a sane length. Images, audio and documents
 *      are acknowledged and dropped — a photograph of an outage notice is not
 *      something this can read, and storing media from an open number is a
 *      liability with no upside.
 *
 * Every path returns 200. Meta retries a non-200 with growing backoff for days,
 * so a message this route deliberately ignores must still be acknowledged, or
 * one junk forward becomes a permanent retry storm.
 */

import { createHmac, timingSafeEqual, createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getFirebaseAdmin } from '@/lib/server/firebaseAdmin';
import { parseForwardedNotice } from '@/lib/server/whatsappNotice';

/** Un-actioned forwards are deleted after this. Nothing accumulates forever. */
const INBOX_TTL_DAYS = 14;
const MAX_TEXT = 4000;

// ─── Meta's webhook payload, as far as we read it ────────────────────────────

interface WhatsAppContact {
  wa_id?: string;
  profile?: { name?: string };
}

interface WhatsAppMessage {
  id?: string;
  from?: string;
  type?: string;
  timestamp?: string;
  text?: { body?: string };
}

interface WebhookBody {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        messages?: WhatsAppMessage[];
        contacts?: WhatsAppContact[];
      };
    }[];
  }[];
}

/** Always 200. The body is for a human reading Meta's delivery log. */
function ok(note: string): NextResponse {
  return NextResponse.json({ ok: true, note });
}

/**
 * Meta's subscription handshake.
 *
 * Called once when the webhook URL is saved in the Meta dashboard. The
 * challenge must come back as plain text — JSON fails the check silently and
 * the dashboard just says "could not validate".
 */
export function GET(request: Request): Response {
  const params = new URL(request.url).searchParams;
  const expected = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

  if (!expected) {
    console.error('[whatsapp] WHATSAPP_VERIFY_TOKEN is not set — cannot verify.');
    return new Response('not configured', { status: 500 });
  }

  if (
    params.get('hub.mode') === 'subscribe' &&
    params.get('hub.verify_token') === expected
  ) {
    return new Response(params.get('hub.challenge') ?? '', {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    });
  }

  return new Response('forbidden', { status: 403 });
}

/**
 * Constant-time HMAC check.
 *
 * `timingSafeEqual` throws on a length mismatch rather than returning false,
 * which is why the lengths are compared first — an exception here would be a
 * 500, and a 500 is a retry.
 */
function signatureValid(raw: string, header: string | null, secret: string): boolean {
  if (!header?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', secret).update(raw, 'utf8').digest('hex');
  const given = header.slice(7);
  if (given.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(given, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

/** Salted hash of a phone number, so the inbox is not a list of numbers. */
function hashNumber(number: string, secret: string): string {
  return createHash('sha256').update(`${secret}:${number}`).digest('hex').slice(0, 32);
}

/** Digits only, so +27 82 555 1234 and 27825551234 are the same person. */
function normalise(number: string): string {
  return number.replace(/\D/g, '');
}

function allowedSenders(): Set<string> {
  return new Set(
    (process.env.WHATSAPP_ALLOWED_SENDERS ?? '')
      .split(',')
      .map((n) => normalise(n))
      .filter((n) => n.length >= 9),
  );
}

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!secret) {
    console.error('[whatsapp] WHATSAPP_APP_SECRET is not set — rejecting.');
    return ok('not configured');
  }

  // The raw body, byte for byte: re-serialising parsed JSON changes whitespace
  // and key order, and the signature is over what Meta actually sent.
  const raw = await request.text();
  if (!signatureValid(raw, request.headers.get('x-hub-signature-256'), secret)) {
    console.warn('[whatsapp] rejected a payload with a bad or missing signature');
    // 403 here rather than 200: this is not a message to acknowledge, it is
    // someone who is not Meta, and there is nothing for Meta to retry.
    return new Response('forbidden', { status: 403 });
  }

  let body: WebhookBody;
  try {
    body = JSON.parse(raw) as WebhookBody;
  } catch {
    return ok('unparseable body ignored');
  }

  const allowed = allowedSenders();
  if (allowed.size === 0) {
    console.warn('[whatsapp] WHATSAPP_ALLOWED_SENDERS is empty — nothing can be accepted.');
    return ok('no allowed senders configured');
  }

  const admin = await getFirebaseAdmin();
  if (!admin) {
    // Honest failure. Meta will not retry a 200, so the forward is lost — but
    // a retry storm against a server that cannot write is worse, and the
    // committee member can simply forward it again.
    console.error('[whatsapp] no service account — cannot store the forward.');
    return ok('storage not configured');
  }

  const now = Date.now();
  let stored = 0;
  let ignored = 0;

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value;
      for (const message of value?.messages ?? []) {
        const from = normalise(message.from ?? '');
        if (!from || !allowed.has(from)) {
          // Not logged with the number attached: an unknown sender is usually
          // a wrong number, not an attacker, and their number does not belong
          // in this project's logs.
          ignored += 1;
          continue;
        }

        if (message.type !== 'text') {
          ignored += 1;
          continue;
        }

        const text = (message.text?.body ?? '').trim();
        if (text.length < 20 || text.length > MAX_TEXT) {
          ignored += 1;
          continue;
        }

        const receivedAt = message.timestamp
          ? Number(message.timestamp) * 1000
          : now;
        const parsed = parseForwardedNotice(text, receivedAt);

        const contact = value?.contacts?.find((c) => normalise(c.wa_id ?? '') === from);

        // The message id is the document id, so Meta's retries — which are
        // guaranteed, not hypothetical — cannot create the same draft twice.
        const docId = message.id ?? `${from}-${receivedAt}`;

        await admin.db
          .collection('whatsappInbox')
          .doc(docId)
          .set(
            {
              status: 'pending',
              text: parsed.body,
              fromLabel: contact?.profile?.name?.trim() || 'A committee member',
              fromHash: hashNumber(from, secret),
              receivedAt,
              suggested: {
                kind: parsed.kind,
                severity: parsed.severity,
                title: parsed.title,
                reference: parsed.reference,
                areas: parsed.areas,
                endsAt: parsed.endsAt,
                warnings: parsed.warnings,
              },
              handledBy: null,
              handledAt: null,
              noticeId: null,
              expiresAt: now + INBOX_TTL_DAYS * 86_400_000,
            },
            { merge: false },
          );

        stored += 1;
      }
    }
  }

  return ok(`stored ${stored}, ignored ${ignored}`);
}
