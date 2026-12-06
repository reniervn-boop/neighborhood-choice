/**
 * Letting the daily sweep into Firestore, and keeping the public out.
 *
 * Two separate problems:
 *
 *  1. **Nobody but the scheduler may run the sweep.** It emails the City and the
 *     ward councillor. A public URL that does that is a weapon, so the route
 *     checks a bearer secret (`CRON_SECRET`) before it does anything at all.
 *     Vercel Cron sends exactly this header when `CRON_SECRET` is set on the
 *     project.
 *  2. **The sweep has to write to Firestore.** This project has no service
 *     account (see `lib/server/verifyIdToken.ts`), so the sweep signs in with
 *     the Firebase client SDK as one dedicated committee account. Every write it
 *     makes is then subject to the same security rules as a committee member
 *     sitting in the app — which is the behaviour we want, and it means the
 *     sweep can reuse the ordinary service layer instead of a parallel copy.
 *
 * If either is missing the route does nothing and says so. It never falls back
 * to running unauthenticated.
 */

import { timingSafeEqual } from 'node:crypto';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase/config';

export interface CronRefusal {
  status: number;
  body: { ok: false; error: string; fix?: string };
}

function equal(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** null when the caller is allowed through; otherwise the response to return. */
export function checkCronSecret(request: Request): CronRefusal | null {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    console.error('CRON_SECRET is not set — the escalation sweep is disabled.');
    return {
      status: 503,
      body: {
        ok: false,
        error: 'This job is not configured.',
        fix: 'Set CRON_SECRET in the deployment environment.',
      },
    };
  }

  const header = request.headers.get('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token || !equal(token.trim(), expected)) {
    return { status: 401, body: { ok: false, error: 'Not authorised.' } };
  }
  return null;
}

export interface CronIdentity {
  uid: string;
  role: string;
}

/**
 * Sign in as the sweep's own committee account.
 *
 * @returns the identity, or a refusal describing what the committee must set up.
 */
export async function signInAsSweepUser(): Promise<
  { ok: true; identity: CronIdentity } | { ok: false; refusal: CronRefusal }
> {
  const email = process.env.CRON_FIREBASE_EMAIL;
  const password = process.env.CRON_FIREBASE_PASSWORD;

  if (!email || !password) {
    return {
      ok: false,
      refusal: {
        status: 503,
        body: {
          ok: false,
          error: 'The sweep has no Firebase account to sign in with, so it cannot write anything.',
          fix: 'Create one Firebase Auth user with the committee role and set CRON_FIREBASE_EMAIL and CRON_FIREBASE_PASSWORD.',
        },
      },
    };
  }

  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    const uid = credential.user.uid;
    const profile = await getDoc(doc(db, 'users', uid));
    const role = (profile.data()?.role as string | undefined) ?? 'resident';

    if (!['committee', 'admin', 'super_admin'].includes(role)) {
      return {
        ok: false,
        refusal: {
          status: 403,
          body: {
            ok: false,
            error: `The sweep account signed in but has the role "${role}", which cannot update reports.`,
            fix: `Set users/${uid}.role to "committee".`,
          },
        },
      };
    }

    return { ok: true, identity: { uid, role } };
  } catch (err) {
    console.error('Cron sign-in failed:', err);
    return {
      ok: false,
      refusal: {
        status: 503,
        body: {
          ok: false,
          error: 'The sweep could not sign in to Firebase.',
          fix: 'Check CRON_FIREBASE_EMAIL and CRON_FIREBASE_PASSWORD.',
        },
      },
    };
  }
}
