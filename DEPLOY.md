# Deploying the next-level build

Branch `next-level`, commit `6a1ccbe`. **Nothing has been deployed.**
Backups before any of this started: git tag `pre-next-level-backup` on `main`,
and `~/Backups/neighborhood-choice-pre-next-level-20261206.tar.gz`.

The app will keep logging `Missing or insufficient permissions` until step 3
below. That is expected — the new collections have rules in this branch and no
rules on the live project yet.

---

## Step 0 — try it locally first

The rules deploy is the risky part, and you can now rehearse it:

```
firebase emulators:start --only firestore,auth,storage
```

In another terminal:

```
NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1 npm run dev
```

Nothing there touches the live project. `npm run test:rules` runs 30 security
cases against those emulators — including all three holes that were open.

---

## Step 1 — ⚠️ check you cannot be locked out

`role` is staff-only now, and every permission check reads it. **If nobody
holds a staff role at deploy time, nobody can ever grant one from inside the
app**, and no security alert can ever be sent again.

Before deploying, in the Firebase console:

1. Confirm at least one user has `role` set to `admin`, `committee` or
   `super_admin` on their `users/{uid}` document.
2. Check every staff member's value is an **exact lower-case match**.
   `Committee`, `COMMITTEE` or `chair` now reads as `resident`, and that person
   cannot fix it themselves.

Run this query and correct anything it returns:
`users where role not-in ['resident','admin','committee','super_admin']`

---

## Step 2 — indexes first, and wait

```
firebase deploy --only firestore:indexes
```

Then watch Firestore → Indexes until all 38 are **Enabled**. On a populated
collection this takes minutes to hours, and every affected query fails until it
finishes. Do not move on while any index is still building.

---

## Step 3 — rules

Test the Storage rules in the **Storage → Rules → Simulator** first: every role
check there depends on a cross-service `firestore.get()`, and if that is not
available on this project the fallback is custom claims (described in
`HANDOFF-A1.md`).

```
firebase deploy --only firestore:rules,storage
```

---

## Step 4 — backfill publicProfiles

The leaderboard and the feed read `publicProfiles` now, never `/users`. Until a
document exists per resident the board is empty. Residents self-heal on their
next profile save, but do a one-off Admin SDK backfill: for each `users/{uid}`
write

```
publicProfiles/{uid} = { uid, name, firstName, points, badges, verified, updatedAt }
```

**Copy those four mirrored fields, do not compute them.** The rules require
`publicProfiles` to agree with `users` exactly.

---

## Step 5 — set the environment variables

`.env.local.example` documents every one with what happens if it is missing.
The app degrades honestly without any of them, so you can add them over time.

> **Checked on 2026-12-06 against the live project — one of these is set.**
>
> `vercel env ls production` returns `ESKOMSEPUSH_API_KEY` and the six
> `NEXT_PUBLIC_FIREBASE_*` keys. Every other variable in the table below is
> absent in production.
>
> That is not cosmetic, and it is easy to miss precisely because the app was
> built to degrade honestly: every affected route still answers `200`, so a
> smoke test that checks status codes passes while the feature does nothing.
> Specifically, **with `FIREBASE_ADMIN_SDK_JSON_BASE64` unset, no push
> notification has ever been delivered from production.** `getFirebaseAdmin()`
> returns `null`, the fan-out logs and gives up, and the in-app inbox is the
> only thing a resident ever sees. The same absence silently disables the
> escalation sweep's writes and PayFast confirmation.
>
> Verify with `vercel env ls production` before believing any of this is
> working, and re-check after each release. A `200` is not a working feature.

| Variable | Without it |
|---|---|
| `NEXT_PUBLIC_FIREBASE_VAPID_KEY` | No push. The in-app inbox still works. |
| `FIREBASE_ADMIN_SDK_JSON_BASE64` | No push fan-out, no PayFast confirmation. |
| `NOTIFY_SECRET` / `CRON_SECRET` | The cron routes refuse to run. They are never left open. |
| `ESKOMSEPUSH_API_KEY` | City screen reads "Load-shedding is not set up yet". |
| `ESKOMSEPUSH_REPORTS_TTL_SECONDS` | Optional. Defaults to 2h, which spends 24 of the 50 daily credits. Set `14400` to halve that. |
| `TOMTOM_API_KEY` | City screen reads "Road closures are not connected yet". Never an empty list. |
| `WHATSAPP_VERIFY_TOKEN` / `_APP_SECRET` / `_ALLOWED_SENDERS` | Nothing can be forwarded to the app. The committee's paste box still works. |
| `CRON_FIREBASE_EMAIL` / `_PASSWORD` | The escalation sweep cannot write. One Firebase user with `role: "committee"`. |
| `NEXT_PUBLIC_SITE_URL` | No WhatsApp share card on the Scoreboard. |
| `NEXT_PUBLIC_PAYFAST_MODE` | Stays on sandbox, and the UI says so plainly. |
| `PAYFAST_PASSPHRASE` | Every payment notification fails its signature check. |
| `HALLOWEEN_ADMIN_PASSWORD` | The Monster Walk admin panel cannot be opened. |

---

## Step 6 — what the committee must fill in

All of it has a `TODO(client)` comment and an honest empty state on screen:

- `lib/data/cityConfig.ts` — the EskomSePush block, the Joburg municipal key,
  bin day, the JRA depot.
- `lib/data/wardConfig.ts` — councillor contact details, petitions, the
  WhatsApp group link.
- `lib/data/securityConfig.ts` — the armed-response control room and emergency
  numbers. These are blank on an emergency screen.
- `lib/data/membershipConfig.ts` — the bank account and PayShap proxy.
- The moderation response-time target on `/feed/guidelines` — the page states
  2 hours for safety and 24 hours for everything else as a commitment, and the
  queue measures against it. Confirm the committee can actually meet it, or
  change it, before this goes live.

---

## Things to settle before going live

1. **EskomSePush licensing.** The free tier is for your own home residence and
   says the data may not be shared with third parties. Showing schedules to a
   whole suburb likely needs written commercial approval — `sales@esp.info`.
   The integration is one environment variable from working either way.

2. **The AGM windows are now enforced.** Nominations require
   `agmWindows/{agmId}.status == 'nominations_open'` and the clock inside the
   window; votes require `'voting_open'`. If an AGM has been running with the
   status left on `'upcoming'`, set the real window or every nomination and
   vote will be rejected.

3. **`adminActions` is permanent.** The committee can add and read entries.
   Nothing in the app can edit or delete one. Tell them.

4. **The test account** `claude-ux-review@example.com` is still on the live
   project. Delete it from Firebase Auth **and** delete its `users/{uid}`
   document — the account cannot delete its own record under either the old or
   the new rules, so it has to be done from the console.

---

## Known gaps, carried honestly

- **`hasVoted()` cannot work for a resident.** It reads `votes`, which is
  committee-only for ballot privacy. Pre-existing. Needs a per-address receipt
  document or an Admin SDK endpoint.
- **`/api/payments/initiate` writes with the client SDK server-side**, where
  there is no signed-in user, so that write is rejected. It was already. Either
  move it to the Admin SDK or let the browser create the pending donation — the
  rules now constrain that write properly, which is what makes the second
  option safe.
- **Rate limiting is advisory.** The counter lives on a document the user can
  write. App Check is the real fix and is a round of its own.
- **Nothing is gated on `emailVerified`.** The email is sent and the state is
  honest, but no screen refuses an unverified account. That is a committee
  decision, not something to slip in with a security pass.
- **The City Power number was wrong.** `app/contacts/page.tsx` said
  011 490 7516, which appears on no official City Power channel. It now says
  011 490 7484 with 0800 202 925 as the toll-free alternative, both taken from
  City Power's own published contact details. Worth one phone call to confirm.

## Cron jobs and the Vercel plan

`vercel.json` declares two cron jobs. **On the Hobby plan Vercel allows at most
two, and each may run only once per day.** A deployment with a more frequent
schedule does not build and fail — Vercel rejects the configuration outright,
and the whole deployment is marked failed with a link to
`vercel.com/docs/cron-jobs/usage-and-pricing`. This happened on the first
production push of the next-level build: `/api/notify` was set to
`*/5 * * * *`, which is legal on Pro and illegal on Hobby.

`/api/notify` is therefore a **daily sweep** (`0 4 * * *`), not a five-minute
one. Read what that does and does not cost before changing it:

- **The primary delivery path is unaffected.** `kickFanOut()` in
  `lib/services/notificationService.ts` drains the queue the moment a
  notification is created, using the sender's own ID token. A break-in alert
  still goes out immediately.
- **What the sweep covers is the kick failing** — the sender was offline, or
  navigated away before `keepalive` flushed. Those notifications now wait up to
  24 hours instead of 5 minutes.

For a security alert that fallback window is too wide. Two ways to close it,
neither of which blocks a deploy:

1. **Vercel Pro** — restore `*/5 * * * *` in `vercel.json` and nothing else
   changes.
2. **An external scheduler** — have GitHub Actions (or cron-job.org) POST to
   `/api/notify` every five minutes with the `NOTIFY_SECRET` bearer token. The
   route already accepts that secret, so no application code changes.

Do not simply delete the cron. The sweep is also what retries a push that the
FCM call failed on.
