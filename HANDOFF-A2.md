# HANDOFF — A2: Notification spine and PWA

Before this round the app could not reach a resident after they closed it.
`lib/firebase/config.ts` initialised Cloud Messaging into a `let messaging = null`
that every importer read as `null`; nothing ever called `getToken` or `onMessage`;
there was no service worker anywhere; and the profile screen offered two switches —
"Real-time alerts" and "Weekly digest" — that saved a preference no code read.

That is now a working spine: a resident can be told about a break-in with the app
closed, the emergency numbers render with the radio off, and the app installs to a
home screen with an icon that is not broken.

---

## 1. What was built

### The notification spine

| File | What it does |
|---|---|
| `lib/types/notifications.ts` | Topics, payloads, queue/token/read document shapes, push status. |
| `lib/services/notificationService.ts` | **`notifyTopic` / `notifyUser` exactly as the build contract specifies.** Plus token and topic management and the inbox reads. |
| `app/api/notify/route.ts` | Server fan-out. Drains the queue, sends via FCM with `firebase-admin`. |
| `lib/hooks/useNotifications.ts` | Permission, token, topics, foreground messages, inbox, unread count. |
| `public/firebase-messaging-sw.js` | Background push. |

`notifyTopic` and `notifyUser` **never throw** — every failure is caught and logged.
A failed notification can never roll back the write that triggered it.

They do not call FCM directly. They append a document to `notificationQueue`, which
is what makes them callable from a resident's browser: sending to FCM needs a
service-account credential that must never leave the server. After queueing, the
client fires a best-effort `POST /api/notify` so a security alert goes out in
seconds rather than waiting for the next cron tick; if that POST fails, cron is
still the guarantee.

**A5 / A6 — nothing more is needed from you.** Import and call:

```ts
import { notifyTopic, notifyUser } from '@/lib/services/notificationService';

await notifyTopic('alerts', { title: 'Break-in on Zinnia', body: '…', url: '/security' });
await notifyUser(uid,       { title: 'Your pothole report', body: 'Sent to the JRA.', url: `/reports/${id}` });
```

> **Server-side callers:** `notificationService` uses the Firestore *client* SDK, so
> it only works where a resident is signed in. If A5's cron route needs to raise a
> notification from the server, do **not** import this module — write the
> `notificationQueue` document with the Admin SDK instead, or ask the integrator for
> a server-side twin. Called from a route handler with no signed-in user, it will log
> a permission error and swallow it.

### Topic subscriptions residents actually control

Five topics per the contract: `alerts`, `reports`, `city`, `community`, `events`.

**Everything defaults to off except `alerts`.** The app no longer pre-enables
anything — the reviewers' complaint about pre-ticked notification consent is fixed
at the source: `DEFAULT_TOPICS` in `lib/types/notifications.ts` is `['alerts']`, and
nothing is subscribed until the resident taps "Turn on notifications".

The two dead toggles are gone from `app/profile/page.tsx`, replaced by
`components/NotificationPermissionCard.tsx`, which drives real subscriptions and is
honest about every failure mode (see §5).

### Web Push, properly handled

- `getToken` with the VAPID key, `onMessage` for foreground (toast + inbox refresh).
- Tokens persisted to `pushTokens/{uid}` in the contract's shape.
- **Multiple devices per resident:** `arrayUnion`, so registering on the tablet never
  unsubscribes the phone. "Turn off" removes only the current device's token.
- **Token refresh:** every app start with permission already granted re-requests the
  token (silently, no prompt) and writes it back. Rotated tokens are picked up; dead
  ones are swept by the fan-out when FCM reports them unregistered.
- **Permission denied:** we cannot re-prompt, and we say so — with the actual steps
  to undo it in site settings.
- **Permission dismissed:** distinguished from denied (`'default'` vs `'denied'`) and
  treated as recoverable.
- **iOS:** see §5. In short — detected, explained, never a dead button.

### The server fan-out — `app/api/notify/route.ts`

- `GET` (Vercel Cron) and `POST` (the app's own nudge) both drain the queue.
- **Protected.** Accepts either `Authorization: Bearer <NOTIFY_SECRET>` **or** a valid
  Firebase ID token. Fails closed: no credential, 401, nothing drained. Draining can
  only send what is already queued, and queueing is already a thing a signed-in
  resident may do, which is why a resident's own token is enough to kick it.
- Sends **data-only** messages so the service worker owns presentation — a
  `notification` block as well would make Chrome show its own and the resident would
  get two buzzes for one break-in.
- Prunes dead tokens, retries 3 times then marks `failed` so one broken message
  cannot block the queue behind it forever.
- **Degrades honestly.** With no (or an invalid) `FIREBASE_ADMIN_SDK_JSON_BASE64` it
  logs clearly, returns `503 { configured: false }`, and **does not mark anything as
  sent**. Nothing pretends to have been delivered.

### A real PWA

`public/manifest.json` shipped one 192px icon as an inline SVG data-URI whose three
`<text>` elements — all at `text-anchor='middle'`, at x=96, 128 and 160 — drew "SX",
"7" and "RA" stacked on top of one another and overflowing the box. Replaced with
real PNGs in `public/icons/`:

| File | Purpose |
|---|---|
| `icon-192.png`, `icon-512.png` | `purpose: any` |
| `icon-maskable-192.png`, `icon-maskable-512.png` | `purpose: maskable`, mark inside the inner 53% so Android's circle crop cannot clip it |
| `apple-touch-icon.png` (180) | iOS home screen |
| `badge-72.png` | Android notification badge, white on transparent |
| `shortcut-report.png`, `shortcut-noticeboard.png` | manifest shortcuts |

Generated by `public/icons/generate-icons.js` (uses the `sharp` already present in
`node_modules`; **no new dependency was added**). To regenerate after a brand change:

```
cd /path/to/neighborhood-choice
NODE_PATH=$PWD/node_modules node public/icons/generate-icons.js
```

It prints the ink bounding box of every icon so you can see the mark is centred and
inside the safe area. I viewed the output files — they render "SX7" over "RA" with
the 7 in `--sx-red`, legible at 192px, consistent with `public/sx7ra-logo.svg`.

Manifest also gained `id`, `lang: en-ZA`, `orientation`, and a third shortcut
straight to the offline-capable emergency numbers.

### Install prompt — `components/InstallPrompt.tsx`

Rendered app-wide from `app/providers.tsx`. Handles `beforeinstallprompt` on
Android/Chrome; shows iPhone users the Share → Add to Home Screen path with drawn
glyphs matching the real iOS icons. Never shown when already installed, never on a
first visit (waits for 3 visits), dismissible, dismissal remembered for 30 days.
Every `localStorage` call is wrapped — it throws outright in a Safari private window.

### Offline — `public/sw.js`

- Precaches `/contacts`, `/`, `/report`, `/security`, **and parses the `_next/static`
  chunk URLs out of each precached page and caches those too.** Precaching the HTML
  alone would give you a blank screen, because every page here renders on the client.
- Stale-while-revalidate for navigations: the cached shell renders instantly on a
  weak signal instead of a spinner and a 6-second timeout.
- Cache-first for `/_next/static` (content-hashed, so a cached copy can never be stale).
- An offline fallback page that carries the emergency numbers **in its own body** —
  no cache lookup, no JavaScript, no network.
- An **outbox**: a failed `POST` to `/api/submit-to-municipality` or `/api/notify` is
  stored in IndexedDB and replayed on Background Sync, on `online`, and on next app
  open. The resident is toasted when it is queued and again when it goes out.
- Registered from `app/providers.tsx`, **production only** — a worker caching dev
  chunks fights hot reload.

### In-app inbox

`app/notifications/page.tsx` + `components/notifications/NotificationInbox.tsx`. Reads
the same `notificationQueue`. Unread is a single watermark per resident
(`notificationReads/{uid}.lastSeenAt`) rather than a flag per message — one small
write when the list is opened instead of one per item. Linked from the profile screen
("What I missed"). It works for residents who never granted push, which is the whole
point on iPhone.

---

## 2. Env vars — exactly where each value comes from

| Variable | Where to get it | Without it |
|---|---|---|
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | Firebase Console → ⚙ **Project settings** → **Cloud Messaging** tab → **Web configuration** → **Web Push certificates** → **Generate key pair**. Copy the **Key pair** column (a long base64url string starting with `B`). Public by design — it ships in the browser bundle. | The UI says "Push notifications are not set up yet" and offers no button. The in-app inbox still works. |
| `FIREBASE_ADMIN_SDK_JSON_BASE64` | Firebase Console → ⚙ **Project settings** → **Service accounts** tab → **Generate new private key** → downloads a JSON file. Then: `base64 -i serviceAccountKey.json \| tr -d '\n'` and paste the result. **Secret** — never prefix with `NEXT_PUBLIC_`. Already named in `.env.local.example`; still unset. | `/api/notify` returns 503 `{configured:false}`, logs a clear warning, sends nothing and marks nothing as sent. |
| `NOTIFY_SECRET` | Generate: `openssl rand -base64 32`. Set it in Vercel as well so the cron job can authenticate. `CRON_SECRET` is accepted as a fallback name. | Only a signed-in resident's ID token can trigger a drain; an unauthenticated cron call gets 401. |

Both new vars have been added to `.env.local.example` with these instructions. I did
**not** write anything into `.env.local` — I do not have these values and will not
fabricate them.

> ⚠️ **`.env.local.example` is not in git.** `.gitignore:34` is `.env*`, which is wide
> enough to swallow the example file too, so it has never been committed and my
> additions to it exist only on this machine. Anyone cloning this repo gets no
> instructions for any env var at all. `.gitignore` belongs to nobody in this round —
> **A1 or the integrator**, please change line 34 to keep secrets out but let the
> example in:
>
> ```
> .env*
> !.env*.example
> ```
>
> then `git add -f .env.local.example`.

Also required in the Firebase Console, not an env var: **Cloud Messaging API (V1)**
must be enabled under Project settings → Cloud Messaging. On projects created before
2023 the legacy API is shown as disabled; the V1 API is the one `firebase-admin` uses.

---

## 3. Firestore collections touched

| Collection | Access | Shape |
|---|---|---|
| `pushTokens/{uid}` | client read/write own; server read/write all | `{ uid, tokens: string[], topics: NotifyTopic[], updatedAt }` — matches the build contract |
| `notificationQueue/{id}` | client create; client read own + subscribed topics; server read/write all | `{ topic? , uid?, title, body, url?, status, attempts, createdAt, sentAt?, deliveredCount?, error? }` |
| `notificationReads/{uid}` | client read/write own | `{ uid, lastSeenAt, updatedAt }` |

### → A1: rules and indexes I need

**`firestore.rules`** (I did not edit the file, as per rule 1):

```
match /pushTokens/{uid} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}

match /notificationReads/{uid} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}

match /notificationQueue/{id} {
  // A resident sees messages addressed to them and topic broadcasts.
  allow read: if request.auth != null
              && (resource.data.uid == request.auth.uid || resource.data.topic != null);

  // Anyone signed in may queue one. Status/attempts must start clean so a
  // client cannot mark its own message as already sent.
  allow create: if request.auth != null
                && request.resource.data.status == 'queued'
                && request.resource.data.attempts == 0
                && request.resource.data.title is string
                && request.resource.data.title.size() <= 80
                && request.resource.data.body is string
                && request.resource.data.body.size() <= 240
                && (request.resource.data.keys().hasAny(['topic']) ||
                    request.resource.data.keys().hasAny(['uid']));

  // Only the Admin SDK (which bypasses rules) updates status. Nobody deletes.
  allow update, delete: if false;
}
```

Worth a decision you own, not me: **`create` is open to any signed-in resident**, so
anyone could broadcast to the `alerts` topic. For a verified-residents-only app that
may be fine; if not, add `&& get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role in ['committee','admin']`
for the `alerts` and `city` topics specifically. I have deliberately left that call to
you — tightening it wrongly would break A5's and A6's calls.

**`firestore.indexes.json`** — three composite indexes:

| Collection | Fields |
|---|---|
| `notificationQueue` | `uid` ASC, `createdAt` DESC |
| `notificationQueue` | `topic` ASC, `createdAt` DESC |
| `notificationQueue` | `status` ASC, `createdAt` ASC (used by the fan-out) |

Until they exist the inbox logs a Firestore error with a console link and shows an
empty list; it does not crash.

---

## 4. Requests to other agents

- **A1** — the rules and indexes above. Also: `updateNotificationPrefs` in
  `lib/services/userService.ts` is now **dead code** (nothing calls it), and
  `notificationPrefs` on the `User` type in `lib/types.ts` is no longer read by any
  screen. `app/auth/signup/page.tsx:89` and `lib/hooks/useAuth.tsx:72` still write it.
  Safe to delete all four in your pass; I left them alone as they are your files.
- **A4** — please add a bell to `AppHeader` / `BottomNav` linking to `/notifications`,
  with the unread count. The hook gives it to you in one line:
  `const { unreadCount } = useNotifications(user.uid)` from
  `@/lib/hooks/useNotifications`. Right now the inbox is only reachable from the
  profile screen, which is not where someone looks for it.
- **A5** — `vercel.json` cron, please: **`/api/notify` every 5 minutes**
  (`"schedule": "*/5 * * * *"`). It is the backstop for the app's own nudge; messages
  queued by a resident whose browser closed before the POST landed wait for this.
  Vercel Cron sends `Authorization: Bearer $CRON_SECRET`, which the route accepts.
  Also: do not import `notificationService` from your cron routes — see the warning
  in §1.
- **Integrator** — `app/committee/page.tsx` has no owner. A "Notifications" tab
  showing failed/undelivered queue items would be genuinely useful (the committee
  currently has no way to know a broadcast reached nobody), but it is not built.

---

## 5. iOS — read this before promising residents anything

**On an iPhone, Web Push works only for a PWA installed to the home screen, on
iOS 16.4 or newer.** This is Apple's restriction, not a gap in this build. Concretely:

- In a **Safari tab**, the push APIs are not merely restricted — `Notification`,
  `PushManager` and `serviceWorker` push are **absent**. No amount of code makes a
  button work there. The app detects this and shows numbered instructions for Share →
  Add to Home Screen instead of a button that silently does nothing.
- **Chrome, Firefox and Edge on iPhone cannot do it at all**, ever — they are Safari
  underneath but do not expose "Add to Home Screen". The install prompt only appears
  for iOS Safari, and the profile card says "Open this page in Safari".
- **iOS 15 and older: there is no path.** Those residents will never get a push
  notification from this app. They get the in-app inbox and nothing else. Do not
  promise them alerts.
- **Background Sync does not exist on iOS.** A fault report submitted with no signal
  is kept and sent on the `online` event or when the app is next opened — reliable,
  but not instantaneous the way it is on Android.
- iOS silently drops a home-screen app's notification permission if the app is not
  opened for a long stretch. A resident who installs it and never opens it again may
  quietly stop receiving alerts.

**Plain version for the committee:** iPhone users must add the app to their home
screen from Safari, and must be on iOS 16.4+. Android users just tap "Turn on
notifications". Assume roughly a third to a half of iPhone residents will not complete
the home-screen step — the in-app inbox exists precisely so they are not left with
nothing.

---

## 6. Verified / not verified

**Verified against the running dev server and a real Chrome (Playwright, isolated
profile):**
- `/manifest.json` parses; all four manifest icons load at their declared sizes; the
  `apple-touch-icon` and `manifest` links are present in the document.
- I looked at every generated PNG. They render correctly.
- `sw.js` installs and activates; precaches 4 routes and 40 static assets.
- **With the network fully disconnected, `/contacts` renders in full** — 10111, 10177,
  City Power, Joburg Water, styling and all.
- A never-visited route while offline falls back to the offline page with the
  emergency numbers, not a hung "Loading…" shell (an early version did; fixed).
- Normal navigation still works once back online.
- The iOS install prompt appears only after 3 visits, dismisses, and stays dismissed.
- `/api/notify` returns 401 to an unauthenticated request and to a garbage bearer token.
- `npx tsc --noEmit` is clean for every file I own. ESLint: 0 errors, 1 warning
  (`set-state-in-effect` in `InstallPrompt`, where reading `localStorage` and
  `display-mode` on mount is the correct pattern).

**Not verified, and why:**
- **Actual push delivery.** No VAPID key and no service account are configured, so no
  token can be minted and nothing can be sent. The first real test needs both values
  from §2, then: open the app on an Android phone, turn notifications on, close the
  app, and have a second signed-in resident queue an alert.
- The `firebase-messaging-sw.js` background handler has never received a real message.
- The Claude browser pane blocks service worker registration entirely, so the
  worker testing above was done through Playwright instead.
- Everything behind sign-in (the profile notification card, the inbox) was
  compile-checked and rendered server-side, but not clicked through — I did not have,
  and did not ask for, a resident login.

## 7. Deliberately left out

- **No email digest.** The old "Weekly digest" switch promised a Monday email that
  never existed. Rather than build a half one, it is gone. `resend` is installed if
  you want it later; it would read the same queue.
- **No per-message read receipts** — a single watermark per resident instead. Simpler,
  one write instead of twenty, and good enough for "what did I miss".
- **No quiet hours / do-not-disturb.** Worth adding once residents have lived with it
  for a month and can say which topics are noisy.
- **No notificationRepository.** The Firestore calls sit in `notificationService.ts`
  rather than a repository, because the build contract assigns me that one file and
  rule 1 forbade creating one in `lib/repositories/`. Worth splitting in a later pass.
- `public/icons/generate-icons.js` is served publicly as a side effect of living in
  `public/`. It is a build script with no secrets; move it to a `scripts/` folder when
  one exists.
