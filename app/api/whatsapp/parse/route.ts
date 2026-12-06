/**
 * POST /api/whatsapp/parse — turn a pasted message into a draft, without
 * storing anything.
 *
 * Two jobs:
 *
 *  1. iPhone has no share target. An Android committee member can share a
 *     City Power post straight into the app; on iOS the only route is copy and
 *     paste, and this is what the paste box calls.
 *  2. It is the fallback for the whole WhatsApp idea. The forward-to-our-number
 *     inbox needs a Meta Business account and a spare phone number; this needs
 *     nothing, works today, and uses the identical parser, so a committee
 *     member gets the same draft either way.
 *
 * Signed-in rather than staff-only, deliberately: this route reads nothing,
 * writes nothing and spends no quota — it is a pure function over text the
 * caller already has in their clipboard. The staff gate belongs on publishing,
 * which is where it is.
 */

import { NextResponse } from 'next/server';
import { verifyRequest } from '@/lib/server/verifyIdToken';
import { parseForwardedNotice } from '@/lib/server/whatsappNotice';

const MAX_TEXT = 4000;

export async function POST(request: Request) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
  }

  let text: string;
  try {
    const body = (await request.json()) as { text?: unknown };
    text = typeof body.text === 'string' ? body.text : '';
  } catch {
    return NextResponse.json({ error: 'Could not read that.' }, { status: 400 });
  }

  if (text.trim().length < 20) {
    return NextResponse.json(
      { error: 'That is too short to be an outage message — paste the whole thing.' },
      { status: 400 },
    );
  }

  if (text.length > MAX_TEXT) {
    return NextResponse.json(
      { error: 'That is longer than any notice needs to be. Paste just the message.' },
      { status: 400 },
    );
  }

  return NextResponse.json(parseForwardedNotice(text));
}
