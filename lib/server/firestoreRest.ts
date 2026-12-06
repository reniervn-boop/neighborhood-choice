/**
 * A very small Firestore REST client for route handlers and server components.
 *
 * Why this exists: this project has never been given a service-account
 * credential, so there is no Firebase Admin SDK here (see
 * `lib/server/verifyIdToken.ts` for the same reasoning). Two things still need
 * Firestore from the server:
 *
 *  1. `/api/submit-to-municipality` must read the report it is about to mail to
 *     the City **from the database**, not from the request body, and must check
 *     the caller's role. Passing the caller's own ID token to the REST API does
 *     that and keeps the security rules in force — the server can see exactly
 *     what that user is allowed to see, nothing more.
 *  2. The public Scoreboard is a server component with no user at all. It reads
 *     one document, `publicStats/scoreboard`, which the rules make world-
 *     readable. An unauthenticated REST read with the public web API key is
 *     enough for that, and it keeps the page fast and cacheable.
 *
 * Server-side only. Never import this from a client component.
 */

const BASE = 'https://firestore.googleapis.com/v1';

export type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

export type Decoded = string | number | boolean | null | Decoded[] | { [key: string]: Decoded };

function projectId(): string | null {
  return process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? null;
}

function apiKey(): string | null {
  return process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? null;
}

function docUrl(path: string, extra = ''): string | null {
  const project = projectId();
  const key = apiKey();
  if (!project || !key) return null;
  return `${BASE}/projects/${project}/databases/(default)/documents/${path}?key=${key}${extra}`;
}

// ─── Decoding ────────────────────────────────────────────────────────────────

function decodeValue(value: FirestoreValue): Decoded {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return Date.parse(value.timestampValue);
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decodeValue);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields);
  return null;
}

function decodeFields(fields: Record<string, FirestoreValue> | undefined): Record<string, Decoded> {
  const out: Record<string, Decoded> = {};
  for (const [key, value] of Object.entries(fields ?? {})) out[key] = decodeValue(value);
  return out;
}

// ─── Encoding ────────────────────────────────────────────────────────────────

function encodeValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue; // Firestore rejects undefined
      fields[k] = encodeValue(v);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

// ─── Reads and writes ────────────────────────────────────────────────────────

export interface RestResult<T> {
  ok: boolean;
  /** null when the document does not exist, or on any failure. */
  data: T | null;
  /** 'not_configured' | 'not_found' | 'denied' | 'error' */
  reason?: 'not_configured' | 'not_found' | 'denied' | 'error';
}

/**
 * Read one document.
 *
 * @param path      e.g. `reports/abc123` or `publicStats/scoreboard`
 * @param idToken   the caller's Firebase ID token. Omit for a document the
 *                  security rules make public — the read is then unauthenticated
 *                  and gets exactly what any member of the public would get.
 */
export async function restGetDoc(
  path: string,
  idToken?: string,
  init?: { revalidate?: number },
): Promise<RestResult<Record<string, Decoded>>> {
  const url = docUrl(path);
  if (!url) {
    console.error('firestoreRest: NEXT_PUBLIC_FIREBASE_PROJECT_ID / API_KEY not set');
    return { ok: false, data: null, reason: 'not_configured' };
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
      ...(init?.revalidate === undefined
        ? { cache: 'no-store' as RequestCache }
        : { next: { revalidate: init.revalidate } }),
    });
  } catch (err) {
    console.error('firestoreRest: request failed', err);
    return { ok: false, data: null, reason: 'error' };
  }

  if (response.status === 404) return { ok: true, data: null, reason: 'not_found' };
  if (response.status === 401 || response.status === 403) {
    return { ok: false, data: null, reason: 'denied' };
  }
  if (!response.ok) {
    console.error('firestoreRest: unexpected status', response.status, await response.text());
    return { ok: false, data: null, reason: 'error' };
  }

  const doc = (await response.json()) as FirestoreDocument;
  return { ok: true, data: decodeFields(doc.fields) };
}

/**
 * Create or merge a document, as the given user. Only the fields passed are
 * touched; everything else on the document is left alone.
 */
export async function restPatchDoc(
  path: string,
  data: Record<string, unknown>,
  idToken: string,
): Promise<boolean> {
  const mask = Object.keys(data)
    .map((k) => `&updateMask.fieldPaths=${encodeURIComponent(k)}`)
    .join('');
  const url = docUrl(path, mask);
  if (!url) return false;

  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    fields[k] = encodeValue(v);
  }

  try {
    const response = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ fields }),
      cache: 'no-store',
    });
    if (!response.ok) {
      console.error('firestoreRest: patch failed', response.status, await response.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('firestoreRest: patch request failed', err);
    return false;
  }
}

/** Append a document to a collection, as the given user. */
export async function restCreateDoc(
  collectionPath: string,
  data: Record<string, unknown>,
  idToken: string,
): Promise<boolean> {
  const url = docUrl(collectionPath);
  if (!url) return false;

  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    fields[k] = encodeValue(v);
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ fields }),
      cache: 'no-store',
    });
    if (!response.ok) {
      console.error('firestoreRest: create failed', response.status, await response.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('firestoreRest: create request failed', err);
    return false;
  }
}
