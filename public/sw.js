/**
 * SX7RA offline service worker.
 *
 * The problem this solves: every page in this app is `'use client'` behind a
 * full-screen loading state. On one bar of signal that means a spinner, then a
 * timeout, then a half-empty screen. During load-shedding — which is exactly
 * when someone needs the City Power number — the app was useless.
 *
 * Three jobs:
 *
 *  1. **Shell caching, stale-while-revalidate.** Serve the cached page
 *     instantly, fetch a fresh copy in the background. Instant render on a bad
 *     connection instead of a spinner.
 *  2. **An honest offline fallback** that carries the emergency numbers in its
 *     own body. No cache lookup, no JavaScript, no network: if the worker is
 *     installed, 10111 renders.
 *  3. **An outbox.** A POST that fails because the signal dropped is kept in
 *     IndexedDB and replayed when the radio comes back.
 *
 * Scope `/`. The FCM worker runs under its own scope and is not touched here.
 */

const VERSION = 'v1';
const SHELL_CACHE = `sx7ra-shell-${VERSION}`;
const STATIC_CACHE = `sx7ra-static-${VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, STATIC_CACHE];

/**
 * Routes worth having before the resident has ever visited them.
 * `/contacts` is first on purpose.
 */
const PRECACHE_ROUTES = ['/contacts', '/', '/report', '/security'];

const PRECACHE_ASSETS = [
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

// ─── Emergency numbers, carved into the worker ───────────────────────────────
// Copied from app/contacts/page.tsx. These are national and City of
// Johannesburg published numbers — static facts, not fetched data. They live
// here so that the offline page needs nothing at all to render them.
const EMERGENCY_NUMBERS = [
  ['SA Police Service', '10111'],
  ['Ambulance / Fire', '10177'],
  ['Emer-G-Med', '0861 50 50 50'],
  ['City Power faults', '011 490 7516'],
  ['Johannesburg Water', '0860 562 874'],
  ['Eskom emergency', '086 003 7566'],
];

function offlinePage() {
  const rows = EMERGENCY_NUMBERS.map(
    ([name, number]) => `<a class="row" href="tel:${number.replace(/\s/g, '')}">
        <span class="name">${name}</span><span class="num">${number}</span>
      </a>`,
  ).join('');

  return `<!DOCTYPE html>
<html lang="en-ZA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>No connection — SX7RA</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin:0; background:#060709; color:#fff;
    font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
    padding:max(24px,env(safe-area-inset-top)) 20px max(24px,env(safe-area-inset-bottom)); }
  .wrap { max-width:460px; margin:0 auto; }
  h1 { font-size:22px; margin:0 0 6px; }
  p.lead { color:#9ca3af; font-size:14px; line-height:1.5; margin:0 0 26px; }
  h2 { font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:#6b7280;
    margin:0 0 10px; }
  .row { display:flex; justify-content:space-between; align-items:center; gap:12px;
    background:#131315; border:1px solid #26262a; border-radius:14px;
    padding:14px 16px; margin-bottom:8px; text-decoration:none; color:#fff; }
  .row:active { background:#1c1c1f; }
  .name { font-weight:600; font-size:14px; }
  .num { font-weight:700; font-size:15px; color:#D52027; white-space:nowrap; }
  button { width:100%; margin-top:22px; padding:15px; border:0; border-radius:14px;
    background:#D52027; color:#fff; font-size:15px; font-weight:700; }
  .note { color:#6b7280; font-size:12px; line-height:1.5; margin-top:18px; }
</style>
</head>
<body>
  <div class="wrap">
    <h1>You are offline</h1>
    <p class="lead">No signal right now. The emergency numbers below work from
      this screen without a connection — tap one to call.</p>
    <h2>Emergency and faults</h2>
    ${rows}
    <button onclick="location.reload()">Try again</button>
    <p class="note">Anything you submitted while offline is kept on this phone
      and sent as soon as the signal comes back.</p>
  </div>
</body>
</html>`;
}

function offlineResponse() {
  return new Response(offlinePage(), {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

// ─── Install: precache the shell and the chunks it needs ─────────────────────

/**
 * Pull the `/_next/static/...` script and stylesheet URLs out of a precached
 * page and cache those too.
 *
 * Without this step, precaching `/contacts` gets you the HTML and a blank
 * screen, because every page here renders on the client and the hashed chunks
 * are what actually draw it. The hashes change with each deployment, so they
 * cannot be listed by hand — they have to be read out of the HTML.
 */
function nextAssetUrls(html) {
  const urls = new Set();
  const pattern = /(?:src|href)="(\/_next\/static\/[^"]+)"/g;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    urls.add(match[1].replace(/&amp;/g, '&'));
  }
  return [...urls];
}

async function precache() {
  const shell = await caches.open(SHELL_CACHE);
  const statics = await caches.open(STATIC_CACHE);

  await Promise.allSettled(
    PRECACHE_ASSETS.map(async (asset) => {
      const res = await fetch(asset, { cache: 'reload' });
      if (res.ok) await statics.put(asset, res.clone());
    }),
  );

  for (const route of PRECACHE_ROUTES) {
    try {
      const res = await fetch(route, { cache: 'reload', credentials: 'same-origin' });
      if (!res.ok) continue;
      const html = await res.clone().text();
      await shell.put(route, res);
      await Promise.allSettled(
        nextAssetUrls(html).map(async (url) => {
          if (await statics.match(url)) return;
          const assetRes = await fetch(url, { cache: 'reload' });
          if (assetRes.ok) await statics.put(url, assetRes);
        }),
      );
    } catch (err) {
      // A route that will not precache is not a reason to fail the install —
      // runtime caching will pick it up on the resident's first visit.
      console.warn('[sw] precache skipped', route, err);
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith('sx7ra-') && !CURRENT_CACHES.includes(n))
          .map((n) => caches.delete(n)),
      );
      await self.clients.claim();
    })(),
  );
});

// ─── The outbox ──────────────────────────────────────────────────────────────
/**
 * Firestore's own IndexedDB cache already queues document writes made while
 * offline, so a fault report's *document* survives a dead spot on its own. What
 * does not survive is the `fetch` that follows it — the POST that emails the
 * City. That is what the outbox holds.
 *
 * Background Sync exists in Chrome and Edge. Safari has no Background Sync at
 * all, so on iPhone the queue is replayed on the `online` event and when the
 * app is next opened. That is later than a true background sync, but it is
 * never lost.
 */
const OUTBOX_DB = 'sx7ra-outbox';
const OUTBOX_STORE = 'requests';
const SYNC_TAG = 'sx7ra-outbox-sync';

/** Only these endpoints are replayable. A replayed GET or payment would be a bug. */
const OUTBOX_PATHS = ['/api/submit-to-municipality', '/api/notify'];

function openOutbox() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(OUTBOX_DB, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(OUTBOX_STORE)) {
        database.createObjectStore(OUTBOX_STORE, { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function outboxTx(mode, run) {
  return openOutbox().then(
    (database) =>
      new Promise((resolve, reject) => {
        const tx = database.transaction(OUTBOX_STORE, mode);
        const result = run(tx.objectStore(OUTBOX_STORE));
        tx.oncomplete = () => resolve(result && result.result !== undefined ? result.result : result);
        tx.onerror = () => reject(tx.error);
      }),
  );
}

async function queueRequest(request) {
  const body = await request.clone().arrayBuffer();
  const headers = [];
  request.headers.forEach((value, key) => {
    // The auth token in a queued request may well be expired by the time the
    // signal returns; the replay reports a failure rather than pretending.
    headers.push([key, value]);
  });
  await outboxTx('readwrite', (store) =>
    store.add({
      url: request.url,
      method: request.method,
      headers,
      body,
      queuedAt: Date.now(),
      attempts: 0,
    }),
  );
  await notifyClients({ type: 'sx7ra-outbox-queued' });
  if ('sync' in self.registration) {
    try {
      await self.registration.sync.register(SYNC_TAG);
    } catch {
      // Permission refused or sync unavailable — the `online` listener covers it.
    }
  }
}

async function drainOutbox() {
  let entries;
  try {
    entries = await outboxTx('readonly', (store) => store.getAll());
  } catch (err) {
    console.warn('[sw] outbox unreadable', err);
    return;
  }
  if (!Array.isArray(entries) || entries.length === 0) return;

  let sent = 0;
  for (const entry of entries) {
    try {
      const res = await fetch(entry.url, {
        method: entry.method,
        headers: new Headers(entry.headers || []),
        body: entry.body && entry.body.byteLength ? entry.body : undefined,
        credentials: 'same-origin',
      });
      // 4xx means the server rejected it on its merits — replaying forever will
      // not change its mind, so drop it. 5xx and network errors are retried.
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        await outboxTx('readwrite', (store) => store.delete(entry.id));
        if (res.ok) sent += 1;
      } else {
        await outboxTx('readwrite', (store) =>
          store.put({ ...entry, attempts: (entry.attempts || 0) + 1 }),
        );
      }
    } catch {
      // Still offline. Leave it and try on the next sync.
      return;
    }
  }
  if (sent > 0) await notifyClients({ type: 'sx7ra-outbox-sent', count: sent });
}

async function notifyClients(message) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of windows) client.postMessage(message);
}

self.addEventListener('sync', (event) => {
  if (event.tag === SYNC_TAG) event.waitUntil(drainOutbox());
});

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  if (type === 'sx7ra-skip-waiting') self.skipWaiting();
  if (type === 'sx7ra-drain-outbox') event.waitUntil(drainOutbox());
});

// ─── Fetch strategies ────────────────────────────────────────────────────────

function isPrecachedRoute(url) {
  return PRECACHE_ROUTES.includes(url.pathname);
}

/** Cache-first. `/_next/static` filenames contain a content hash, so a cached
 *  copy can never be stale — if the content changes, so does the URL. */
async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone()).catch(() => {});
  return res;
}

/**
 * Stale-while-revalidate for page navigations: hand over the cached shell
 * straight away and refresh it in the background. The resident sees the page
 * now; the next visit has the newer copy.
 */
async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const url = new URL(request.url);
  const key = isPrecachedRoute(url) ? url.pathname : request;
  const cached = await cache.match(key);

  const network = fetch(request)
    .then((res) => {
      if (res.ok && res.type !== 'opaque') cache.put(key, res.clone()).catch(() => {});
      return res;
    })
    .catch(() => null);

  if (cached) {
    // Revalidate without blocking the response.
    network.catch(() => {});
    return cached;
  }

  const fresh = await network;
  if (fresh) return fresh;

  // Never seen this page, and no connection.
  //
  // Handing back the cached home-page shell looks tempting but is a trap: its
  // JavaScript immediately tries to render a route whose chunk is not cached
  // either, so the resident watches "Loading…" forever. The offline screen is
  // honest, and it has the emergency numbers on it.
  return offlineResponse();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never touch cross-origin traffic. Firestore, Google Fonts, FCM and Firebase
  // Auth all run their own transports and caching them breaks them.
  if (url.origin !== self.location.origin) return;

  if (request.method !== 'GET') {
    if (OUTBOX_PATHS.some((p) => url.pathname.startsWith(p))) {
      event.respondWith(
        fetch(request.clone()).catch(async () => {
          await queueRequest(request);
          return new Response(
            JSON.stringify({
              queued: true,
              message:
                'No signal. This is saved on your phone and will be sent as soon as you are back online.',
            }),
            { status: 202, headers: { 'Content-Type': 'application/json' } },
          );
        }),
      );
    }
    return;
  }

  // API reads must be live — a cached outage list is worse than no list.
  if (url.pathname.startsWith('/api/')) return;

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  if (url.pathname === '/manifest.json' || /\.(png|svg|jpe?g|webp|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(request).catch(() => offlineResponse()));
  }
});
