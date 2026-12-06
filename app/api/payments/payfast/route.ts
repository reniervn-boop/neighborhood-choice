import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { getFirebaseAdmin } from '@/lib/server/firebaseAdmin';

/**
 * PayFast ITN (Instant Transaction Notification) webhook.
 *
 * `getPaymentConfig()` in `lib/services/financeService.ts` has always told
 * PayFast to notify `/api/payments/payfast`, and this route did not exist. A
 * donation was therefore created as `pending` and nothing ever confirmed it:
 * the money arrived in the Association's PayFast wallet and the project total
 * on the screen never moved. That is the kind of bug that quietly ends a
 * fundraiser, because it looks like nobody donated.
 *
 * Built against the current PayFast documentation (developers.payfast.co.za,
 * read December 2026), which specifies four checks and says not to continue if
 * any of them fails:
 *
 *   1. Verify the MD5 signature over the posted fields, in the order received.
 *   2. Check the notification came from a PayFast IP range.
 *   3. Compare `amount_gross` against the amount we expected.
 *   4. Post the payload back to PayFast's validate endpoint and require VALID.
 *
 * All four are implemented. Check 2 degrades to a logged warning rather than a
 * rejection when the source IP cannot be determined (some proxy layouts), on
 * the grounds that check 4 is the one an attacker genuinely cannot forge — a
 * fake ITN that survives signature, amount AND a round-trip to PayFast's own
 * server is not a realistic threat, whereas silently dropping real payments is
 * a realistic failure.
 *
 * Returns 200 in almost every case, including on rejection. PayFast retries a
 * non-200 immediately, then after ten minutes, then at exponentially longer
 * intervals — so a 500 on a payload we will never accept means being retried
 * for hours. The exception is a genuinely transient server-side failure, where
 * a retry is exactly what we want.
 */

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SANDBOX_HOST = 'sandbox.payfast.co.za';
const LIVE_HOST = 'www.payfast.co.za';

/**
 * PayFast's published server ranges. These are the ones to whitelist per the
 * "Ports and IP addresses" section of the documentation.
 */
const PAYFAST_CIDRS: readonly string[] = [
  '197.97.145.144/28',
  '41.74.179.192/27',
  '102.216.36.0/28',
  '102.216.36.128/28',
  '144.126.193.139/32',
];

function isLive(): boolean {
  return process.env.NEXT_PUBLIC_PAYFAST_MODE === 'live';
}

function payfastHost(): string {
  return isLive() ? LIVE_HOST : SANDBOX_HOST;
}

/**
 * PHP's `urlencode`, which is what PayFast's reference implementation uses and
 * therefore what the signature is computed over.
 *
 * `encodeURIComponent` is close but not the same: it encodes a space as `%20`
 * rather than `+`, and it leaves `! ' ( ) * ~` alone. Those differences are
 * invisible until a donor's name contains an apostrophe and every signature
 * for that payment fails.
 */
function phpUrlEncode(value: string): string {
  return encodeURIComponent(value)
    .replace(/%20/g, '+')
    .replace(/[!'()*~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * The parameter string the signature is taken over: every posted field in the
 * order received, stopping at `signature` itself.
 *
 * Order matters and is NOT alphabetical — PayFast's docs call this out
 * explicitly, because their API signatures use a different rule.
 */
function parameterString(entries: [string, string][]): string {
  const parts: string[] = [];
  for (const [key, value] of entries) {
    if (key === 'signature') break;
    parts.push(`${key}=${phpUrlEncode(value.trim())}`);
  }
  return parts.join('&');
}

function md5(input: string): string {
  return createHash('md5').update(input).digest('hex');
}

/** Check 1 — the signature over the posted fields. */
function signatureValid(entries: [string, string][], supplied: string): boolean {
  if (!supplied) return false;
  const passphrase = process.env.PAYFAST_PASSPHRASE?.trim();
  const base = parameterString(entries);
  const withSalt = passphrase ? `${base}&passphrase=${phpUrlEncode(passphrase)}` : base;
  return md5(withSalt) === supplied.toLowerCase();
}

function ipToLong(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let total = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    total = total * 256 + n;
  }
  return total;
}

/** Check 2 — the notification came from a PayFast range. IPv4 only, as published. */
function fromPayfast(ip: string | null): boolean {
  if (!ip) return false;
  const addr = ipToLong(ip);
  if (addr === null) return false;

  for (const cidr of PAYFAST_CIDRS) {
    const [base, bitsRaw] = cidr.split('/');
    const baseLong = ipToLong(base);
    const bits = Number(bitsRaw);
    if (baseLong === null || !Number.isInteger(bits)) continue;
    // Build the mask with arithmetic, not `<<`: JS bitwise operators are
    // signed 32-bit, and a /0 or a high address would wrap to a negative.
    const size = 2 ** (32 - bits);
    const start = Math.floor(baseLong / size) * size;
    if (addr >= start && addr < start + size) return true;
  }
  return false;
}

/** The caller's IP, as far as the platform will tell us. */
function callerIp(request: NextRequest): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    // The left-most entry is the original client; the rest are proxies.
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.replace(/^::ffff:/, '');
  }
  const real = request.headers.get('x-real-ip');
  return real ? real.trim().replace(/^::ffff:/, '') : null;
}

/** Check 4 — ask PayFast whether it really sent this. */
async function confirmedByPayfast(paramString: string): Promise<boolean> {
  try {
    const response = await fetch(`https://${payfastHost()}/eng/query/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: paramString,
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.error('[payfast] validate endpoint returned', response.status);
      return false;
    }
    return (await response.text()).trim().toUpperCase().startsWith('VALID');
  } catch (err) {
    console.error('[payfast] could not reach the validate endpoint:', err);
    return false;
  }
}

/** 200, because this payload will never be acceptable and retries will not help. */
function rejected(reason: string, detail?: unknown): NextResponse {
  console.error(`[payfast] ITN rejected: ${reason}`, detail ?? '');
  return new NextResponse('OK', { status: 200 });
}

export async function POST(request: NextRequest) {
  let entries: [string, string][];
  try {
    const form = await request.formData();
    entries = [...form.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : ''] as [
      string,
      string,
    ]);
  } catch (err) {
    return rejected('body was not form-encoded', err);
  }

  const data = Object.fromEntries(entries) as Record<string, string>;
  const donationId = (data.m_payment_id ?? '').trim();
  const status = (data.payment_status ?? '').trim().toUpperCase();
  const pfPaymentId = (data.pf_payment_id ?? '').trim();

  if (!donationId) return rejected('no m_payment_id, so no donation to match');

  // ── Check 1: signature ──────────────────────────────────────────────────
  if (!signatureValid(entries, data.signature ?? '')) {
    return rejected(`signature mismatch for donation ${donationId}`);
  }

  // ── Check 2: source ─────────────────────────────────────────────────────
  const ip = callerIp(request);
  if (ip && !fromPayfast(ip)) {
    return rejected(`notification came from ${ip}, which is not a PayFast range`);
  }
  if (!ip) {
    console.warn(
      '[payfast] could not determine the source IP; relying on the signature, the amount check and the server confirmation.',
    );
  }

  // ── Check 4 (before touching the database) ──────────────────────────────
  if (!(await confirmedByPayfast(parameterString(entries)))) {
    return rejected(`PayFast did not confirm donation ${donationId}`);
  }

  const admin = await getFirebaseAdmin();
  if (!admin) {
    // The only case worth a retry: our side is not configured, but the
    // notification is genuine and we would like it again once it is.
    console.error(
      '[payfast] a VERIFIED payment arrived but FIREBASE_ADMIN_SDK_JSON_BASE64 is not set, ' +
        `so donation ${donationId} (PayFast ref ${pfPaymentId}) could not be confirmed. ` +
        'Set the service account and this notification will be retried.',
    );
    return new NextResponse('Service account not configured', { status: 503 });
  }

  try {
    const donationRef = admin.db.collection('donations').doc(donationId);
    const snapshot = await donationRef.get();
    if (!snapshot.exists) {
      return rejected(`donation ${donationId} does not exist`);
    }

    const donation = snapshot.data() as {
      projectId?: string;
      amountCents?: number;
      status?: string;
    };

    // Idempotency. PayFast retries until it gets a 200, and the sandbox aside,
    // a duplicate here would add the donation to the project total twice.
    if (donation.status === 'confirmed') {
      console.info(`[payfast] donation ${donationId} was already confirmed; ignoring duplicate ITN.`);
      return new NextResponse('OK', { status: 200 });
    }

    if (status === 'CANCELLED') {
      await donationRef.update({ status: 'failed', updatedAt: Date.now() });
      return new NextResponse('OK', { status: 200 });
    }

    if (status !== 'COMPLETE') {
      return rejected(`unexpected payment_status "${status}" for donation ${donationId}`);
    }

    // ── Check 3: the amount is the amount we asked for ────────────────────
    const expectedRands = (donation.amountCents ?? 0) / 100;
    const paidRands = Number.parseFloat(data.amount_gross ?? '');
    if (!Number.isFinite(paidRands) || Math.abs(expectedRands - paidRands) > 0.01) {
      return rejected(
        `amount mismatch on donation ${donationId}: expected R${expectedRands.toFixed(2)}, ` +
          `PayFast reported "${data.amount_gross}". Nothing was credited — check this by hand.`,
      );
    }

    const projectId = donation.projectId;
    if (!projectId) {
      return rejected(`donation ${donationId} has no projectId`);
    }

    // One transaction so the donation and the project total can never disagree.
    await admin.db.runTransaction(async (tx) => {
      const projectRef = admin.db.collection('communityProjects').doc(projectId);
      const [freshDonation, project] = await Promise.all([
        tx.get(donationRef),
        tx.get(projectRef),
      ]);

      // Re-read inside the transaction: two ITNs can arrive at once.
      if ((freshDonation.data() as { status?: string } | undefined)?.status === 'confirmed') return;

      const amountCents = donation.amountCents ?? 0;
      tx.update(donationRef, {
        status: 'confirmed',
        gatewayRef: pfPaymentId,
        confirmedAt: Date.now(),
      });

      if (project.exists) {
        const current = project.data() as {
          raisedAmountCents?: number;
          targetAmountCents?: number;
          status?: string;
        };
        const raised = (current.raisedAmountCents ?? 0) + amountCents;
        const target = current.targetAmountCents ?? 0;
        tx.update(projectRef, {
          raisedAmountCents: admin.fieldValue.increment(amountCents),
          updatedAt: Date.now(),
          // Mirrors confirmProjectDonation()'s behaviour, but inside the
          // transaction so a race cannot leave a funded project marked open.
          ...(target > 0 && raised >= target && current.status !== 'funded'
            ? { status: 'funded' }
            : {}),
        });
      } else {
        console.error(
          `[payfast] donation ${donationId} confirmed, but project ${projectId} is missing — ` +
            'the project total will be short. Reconcile by hand.',
        );
      }
    });

    console.info(`[payfast] donation ${donationId} confirmed (PayFast ref ${pfPaymentId}).`);
    return new NextResponse('OK', { status: 200 });
  } catch (err) {
    // Our side failed on a verified payment. Ask to be told again.
    console.error(`[payfast] could not record verified donation ${donationId}:`, err);
    return new NextResponse('Could not record the payment', { status: 500 });
  }
}

/**
 * PayFast only ever POSTs here. A GET is almost always someone checking
 * whether the route exists, so answer that question and nothing else.
 */
export async function GET() {
  return NextResponse.json({
    route: 'payfast-itn',
    mode: isLive() ? 'live' : 'sandbox',
    validateHost: payfastHost(),
    serviceAccountConfigured: !!process.env.FIREBASE_ADMIN_SDK_JSON_BASE64,
    passphraseConfigured: !!process.env.PAYFAST_PASSPHRASE,
  });
}
