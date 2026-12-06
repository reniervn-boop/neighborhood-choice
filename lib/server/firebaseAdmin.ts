/**
 * The one place the Firebase Admin SDK is initialised.
 *
 * Three routes grew their own copy of this during the parallel build (the push
 * fan-out, the escalation sweep, the PayFast webhook), each decoding the same
 * base64 service account slightly differently. One copy, one set of error
 * messages, one honest "not configured" answer.
 *
 * Why the Admin SDK at all: the security rules now validate every write
 * properly, which means a server route with no signed-in user cannot write
 * anything. `request.auth` is null in a route handler, so the client SDK is
 * rejected — correctly. Anything the server must write on a resident's behalf
 * (confirming a card payment, recording an escalation, queueing a push) has to
 * go through a credential that bypasses rules.
 *
 * Returns `null` rather than throwing when `FIREBASE_ADMIN_SDK_JSON_BASE64` is
 * unset. On a fresh checkout that is the expected state, not a crash: every
 * caller is expected to degrade honestly instead.
 */

// No `import 'server-only'` here: that package is not installed and the build
// contract forbids adding one. The guard is the import below — firebase-admin
// is only imported dynamically, inside a function, so bundling this file into
// a client component fails loudly rather than shipping a service account.

export interface AdminHandles {
  db: FirebaseFirestore.Firestore;
  messaging: import('firebase-admin/messaging').Messaging;
  fieldValue: typeof import('firebase-admin/firestore').FieldValue;
}

interface ServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const APP_NAME = 'sx7ra-admin';

let handles: AdminHandles | null = null;
let initFailed = false;

/** Decode the service account, or null when it is absent or malformed. */
function serviceAccount(): ServiceAccount | null {
  const encoded = process.env.FIREBASE_ADMIN_SDK_JSON_BASE64;
  if (!encoded) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')) as {
      project_id?: string;
      client_email?: string;
      private_key?: string;
    };
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      console.error(
        '[firebaseAdmin] FIREBASE_ADMIN_SDK_JSON_BASE64 decoded but is missing project_id, client_email or private_key.',
      );
      return null;
    }
    return {
      projectId: parsed.project_id,
      clientEmail: parsed.client_email,
      // A base64 round-trip keeps the literal "\n" two-character sequence;
      // the SDK needs real newlines in the PEM body.
      privateKey: parsed.private_key.replace(/\\n/g, '\n'),
    };
  } catch (err) {
    console.error('[firebaseAdmin] FIREBASE_ADMIN_SDK_JSON_BASE64 is not valid base64 JSON:', err);
    return null;
  }
}

/**
 * Firestore, Messaging and FieldValue under the service account, or `null` when
 * no service account is configured or it cannot be used.
 *
 * Cached: the SDK must only be initialised once per process, and a failure is
 * remembered so a broken credential does not get retried on every request.
 */
export async function getFirebaseAdmin(): Promise<AdminHandles | null> {
  if (handles) return handles;
  if (initFailed) return null;

  const account = serviceAccount();
  if (!account) return null;

  try {
    const { cert, getApps, initializeApp } = await import('firebase-admin/app');
    const { FieldValue, getFirestore } = await import('firebase-admin/firestore');
    const { getMessaging } = await import('firebase-admin/messaging');

    // A named app, looked up by name rather than by position. Two routes used
    // to each initialise their own — one unnamed, one called 'sx7ra-cron' —
    // and `getApps()[0]` then returned whichever happened to be created first
    // in that process. Same credential either way, so nothing broke, but it
    // was luck rather than design.
    const existing = getApps().find((a) => a.name === APP_NAME);
    const app =
      existing ??
      initializeApp(
        {
          credential: cert({
            projectId: account.projectId,
            clientEmail: account.clientEmail,
            privateKey: account.privateKey,
          }),
          projectId: account.projectId,
        },
        APP_NAME,
      );

    handles = { db: getFirestore(app), messaging: getMessaging(app), fieldValue: FieldValue };
    return handles;
  } catch (err) {
    initFailed = true;
    console.error(
      '[firebaseAdmin] FIREBASE_ADMIN_SDK_JSON_BASE64 is set but unusable — anything that needs server-side writes will not work:',
      err,
    );
    return null;
  }
}

/** True when a service account is configured. Cheap; does not initialise anything. */
export function hasServiceAccount(): boolean {
  return !!process.env.FIREBASE_ADMIN_SDK_JSON_BASE64;
}
