# HANDOFF — A1: Security, auth and platform hardening

Branch `next-level`. Nothing here has been deployed. No `npm install` was run,
no build was run, no `firebase deploy` was run.

**If you read one section, read [Before the rules go live](#before-the-rules-go-live).
A rules deploy that locks out the committee is worse than the hole it closes,
and these rules make `role` staff-only — so a committee member who loses access
cannot give it back to themselves.**

---

## 1. Firestore rules — `firestore.rules` (rewritten)

### The three critical holes, closed

| Was | Now |
|---|---|
| `/users/{userId}` — `allow read: if isSignedIn()`. Every resident's email, cell, street address, erf number, physical address and proof-of-residency URL readable by anyone who signed up. | `allow get: if isOwnUser(userId) \|\| isStaff()`, `allow list: if isStaff()`. |
| `/users/{userId}` — `allow update: if isOwnUser(userId) \|\| isStaff()` with no field whitelist. A resident could set `role: 'super_admin'` on themselves, and every permission helper (`userRole()`, `isStaff()`, `isCommittee()`, `isSuperAdmin()`, `isPayingMember()`) `get()`s that same self-writable document — so the entire permission model was self-asserted. | Resident path constrained by `diff(resource.data).affectedKeys().hasOnly(residentOwnedUserFields())`. `role`, `membershipStatus`, `canVote`, `canStandForOffice`, `verified`, `points`, `badges`, `portfolio`, `isBoardMember`, fee dates, `suspensionReason` and `votingDesignated` are **staff-only**. `create` additionally pins `role == 'resident'`, `verified == false`, `points == 0`, `badges == []` — a signup form can no longer hand itself a role. |
| `/votes/{voteId}` — `allow update: if isSignedIn()`, no ownership predicate. Document IDs are `{agmId}_{position}_{addressHash}`, so anyone could enumerate them and overwrite a neighbour's AGM vote, during or after the ballot. | Ownership via `castBy`, plus an open-window check (`agmWindows/{agmId}.status == 'voting_open'` **and** `now` inside `votingOpenAt`..`votingCloseAt`) on both create and update. See [the one-line change voteRepository needs](#requests-for-other-agents--the-integrator). |

### Field validation added (the rules are the only real validator)

The browser talks to Firestore directly, so everything in `lib/validation` is
bypassable from the console. Enforced in rules now:

- **`reports`** — owner-set `userId`, `status == 'submitted'`, `points == 0`, no
  `approvedBy`/`approvedAt`/`councilReference`/`jraSubmission` at create, title
  1–160, description 0–4000 (optional on the form), ≤5 photos, numeric
  lat/lng, plausible `createdAt`. Owner may edit only
  `title/description/photos/location/severity` and only while `status == 'submitted'`.
  Deliberately **not** a closed key whitelist, so A5 can keep adding lifecycle
  fields without a rules change.
- **`donations`** — owner-set `userId`, `status == 'pending'`, `amountCents` an
  integer in `[100, 10000000]` (R1–R100 000, mirroring
  `lib/validation/financeValidation.ts`), `method` in `['payfast','snapscan','eft']`,
  no `gatewayRef`/`confirmedAt` at create. On update the amount and the donor
  can never change, and only the committee may confirm.
- **`nominations`** — owner-set `submittedBy`, `accepted == null` at create,
  closed key whitelist, nominations window must be open. The nominee may change
  **only** `accepted`.
- **`serviceRequests`** — owner-set `userId`, `status == 'open'`, `type` enum,
  no `handledBy`/`handledAt` at create. Status enum enforced on committee update.
- **`communityProjects`** — status enum, positive target, `raisedAmountCents == 0`
  at create.
- **`documents`** — classification enum on write.

### `adminActions` is now append-only

Was `allow write: if isStaff()` — which includes update and delete, so the
people the log exists to hold accountable could rewrite it. Now
`allow create: if isStaff() && actorId == request.auth.uid`, and
`allow update, delete: if false`.

### New collections given rules

`publicProfiles`, `pushTokens`, `notificationQueue`, `notificationReads`,
`cityNotices`, `reportEvents`, `posts`, `postComments`, `postReports`,
`directory`. Shapes follow BUILD-CONTRACT.md and HANDOFF-A2.md. Highlights:

- **`reportEvents`** — `update, delete: if false`. Genuinely append-only, which
  is the point of showing a timeline to a resident.
- **`posts`** — residents create with `status: 'live'` and `commentCount: 0`;
  only staff change status or delete. A third update path lets any signed-in
  resident move `commentCount` by exactly ±1 and nothing else, so comment
  counting works without opening the document.
- **`directory`** — residents create with `status: 'pending'` and
  `endorsedBy: []`. Endorsing is allowed for any resident but only for their own
  uid: the rule strips `request.auth.uid` from both the old and new lists and
  requires the remainder to be identical, so you cannot endorse as someone else
  or quietly drop a neighbour's endorsement.
- **`pushTokens`** — readable only by its owner and by staff. **A resident must
  never be able to list the suburb's push tokens**, which means topic fan-out
  cannot run in the browser. See the note for A2 below.
- **`postReports`** — `get` by the reporter or staff, `list` by staff only.
- **`notificationQueue`** — see the next section; this one got a decision, not
  just a rule.
- **`notificationReads`** — `{ uid, lastSeenAt, updatedAt }`, owner-only in
  every direction. One inbox watermark per resident is nobody else's business.

### `notificationQueue` — the integrator's call, implemented

A2 shipped the notification spine with `create` open to any signed-in resident
and explicitly flagged the judgement call rather than guessing. The integrator's
answer is no, and I agree: a document in `notificationQueue` becomes a push to
every subscribed phone, so a resident who can broadcast on `alerts` can send a
fake "armed robbery in progress" to 1 500 households — and some of them will go
outside. It is the single most abusable surface in the app.

| Target | Who may create it |
|---|---|
| `topic: 'alerts' \| 'reports' \| 'city' \| 'events'` | **staff only** |
| `topic: 'community'` | any signed-in resident — this is A6's neighbour feed, and a neighbour speaking to neighbours is the point |
| `uid: '<one resident>'` | any signed-in resident — "someone replied to your post" has to work from the replier's browser. One phone, length-capped title and body. |

Also enforced: exactly one of `topic` / `uid` (XOR), `status == 'queued'` and
`attempts == 0` at create so a client cannot queue something already marked
sent, a closed key whitelist, title ≤80 and body ≤240 (matching A2's `MAX_TITLE`
/ `MAX_BODY`), and `update, delete: if false` — only the fan-out route touches
status, through the Admin SDK, which bypasses rules.

`createdBy` is checked as `get('createdBy', request.auth.uid) == request.auth.uid`:
a forged author is refused outright, and a missing one is tolerated because
`notificationService.queueDoc()` does not write the field yet. See the one-line
request to A2 below — without it, the broadcast gate still holds (that is the
part that matters), but a `community` broadcast is unattributed.

Two fixes to A2's suggested block, both of which would have denied real traffic:

- Read used `resource.data.uid == request.auth.uid || resource.data.topic != null`.
  Reading an absent field is an evaluation error in Firestore rules, not `null`,
  so a topic broadcast (no `uid`) would have failed the whole rule. Now
  `.get('uid','')` and `.get('topic','')`.
- `pushTokens` needed `.get('tokens', [])` rather than `tokens is list`:
  `saveTopics()` writes with `{ merge: true }`, so a resident who picks topics
  before registering a device produces a document with no `tokens` field, and
  the strict form would have rejected it.

### Bug found along the way

`lib/services/submissionService.ts` writes to **`municipalitySubmissions`**, but
the rules only ever declared `submissions`. That collection had no rule at all,
so every read and write to it was being denied. Rules added for
`municipalitySubmissions` (and `submissions` kept for older documents).

---

## 2. `publicProfiles/{uid}` — the collection that keeps `/users` private

`lib/types/auth.ts` (new) defines `PublicProfile`:
`{ uid, name, firstName, points, badges, verified, updatedAt }` — and nothing
else. No email, no cell, no address, no erf number, no role.

`lib/services/userService.ts`:

- `syncPublicProfile(userId, known?)` — mirrors `users/{uid}` into
  `publicProfiles/{uid}`. Backfill-safe: it re-reads the private record rather
  than trusting the caller, and it creates the public document if it never
  existed (which is every resident who signed up before this round). Never
  throws — a stale leaderboard row is not worth failing a profile save over —
  but it logs loudly.
- Called from `createUser`, `updateUserPoints`, `awardBadgeToUser`,
  `verifyUser`, `updateResidentProfile`, and from `useAuth` when it has to
  create a missing profile document.
- `getLeaderboard()` now queries `publicProfiles` and **returns
  `PublicProfile[]`**, not `User[]`. The old query listed the entire resident
  register to put ten names and ten numbers on a screen.

The rules make the mirror honest: a write to `publicProfiles/{uid}` must agree
with `users/{uid}` on `name`, `points`, `badges` and `verified`. Without that, a
resident could award themselves 10 000 points and a verified tick on the
leaderboard without touching their private record.

---

## 3. Audit log actually written

`logAdminAction()` in `userService.ts` writes to `adminActions` on every
privileged mutation:

| Function | Logged as |
|---|---|
| `updateUserGovernance` | `role_change`, `portfolio_change`, `board_membership_change` (one entry per field that genuinely changed) |
| `updateMembershipStatus` | `membership_status_change`, with a note when voting rights move |
| `verifyUser` | `resident_verified` |

Each entry carries `actorId` (enforced `== request.auth.uid` by the rules),
`actorName`, `targetUserId`, `targetName`, `before`, `after`, `createdAt`.
`getAdminActions(limit)` reads it back, newest first, staff only.

**Deliberate choice:** a failed audit write logs to the console and does *not*
throw. The change it describes has already been written; failing the caller
would tell a committee member their action did not happen when it did. In
practice a failure here almost always means the actor is not staff — in which
case the change itself was rejected too.

---

## 4. Storage rules — `storage.rules` (rewritten)

Every prefix allowed `write` to any authenticated user, three allowed `delete`,
and `/reports/{allPaths}` had no size or content-type cap at all.

| Prefix | Read | Write | Delete | Caps |
|---|---|---|---|---|
| `newsletters/{id}/{file}` | signed-in | staff | staff | PDF, <20 MB |
| `halloween-uploads/**` | public | nobody (Admin SDK only) | nobody | — |
| `reports/{uid}/**` | signed-in | that uid, or staff | that uid, or staff | image/*, <8 MB |
| `announcements/**` | signed-in | staff | staff | image or PDF, <10 MB |
| `listings/**` | signed-in | committee | committee | image/*, <8 MB |
| `documents/{classification}/{id}/{file}` | per classification | committee | committee | PDF/Office/text, <25 MB |
| `documents/{id}/{file}` (legacy) | classification read from Firestore | committee | committee | PDF/Office/text, <25 MB |

Two things to know:

1. **Roles come from Firestore.** Storage rules use cross-service
   `firestore.get(/databases/(default)/documents/users/$(request.auth.uid))`, so
   there is one source of truth for who is staff. ⚠️ This is the single biggest
   deploy risk in this handoff — see the checklist below.
2. **The classification gate can no longer be bypassed by going to Storage
   directly.** The preferred path carries the classification
   (`documents/{classification}/{documentId}/...`); the existing two-segment
   path is gated by reading the Firestore document itself, which is the same
   gate the app uses. Previously a committee-classified PDF was readable by
   anyone signed in who had the download URL.

---

## 5. Indexes — `firestore.indexes.json`

Was 4 declared against 12 issued. Now 26. Added the 8 missing ones
(`announcements` isPinned+publishedAt; `localAlerts` isActive+createdAt;
`nominations` agmId+position+submittedAt; `communityProjects` status+createdAt;
`donations` projectId+status+confirmedAt; `donations` userId+createdAt;
`municipalitySubmissions` reportId+submittedAt; `municipalitySubmissions`
status+submittedAt), the new-collection ones (`posts` status+createdAt,
`postComments` postId+createdAt, `postReports` resolved+createdAt, `directory`
trade+status and status+createdAt, `cityNotices` kind+startsAt, `reportEvents`
reportId+createdAt), and four more the code already needs:

- **`publicProfiles` verified+points** — the leaderboard will not work without it.
- `reports` userId+status — `gamificationService` counts a resident's approved reports.
- `nominations` agmId+position+nomineeId — `hasNomination()`.
- `votes` agmId+position — `getVotesForPosition()`.

Plus the three A2 asked for: `notificationQueue` uid+createdAt(desc),
topic+createdAt(desc), and status+createdAt(asc) for the fan-out drain.

---

## 6. Auth hardening

### Email verification

`sendEmailVerification` appeared zero times in the codebase. It is now called at
signup, immediately after the account is created and before the profile write
(so a rejected profile write does not cost the resident their confirmation
email). The signup screen then shows a real "Check your email" state naming the
address, with a **Send the link again** button and an honest alternative panel
for when the mail could not be sent. Signing up also signs you in, so the
redirect-to-home effect is suppressed until they dismiss that screen —
otherwise they would never learn an email was waiting.

Nothing is gated on `emailVerified` yet. That is a product decision: see
[Left out](#deliberately-left-out).

### `isStaff` no longer fails open

`lib/hooks/useAuth.tsx:184` was `isStaff: user?.role !== 'resident' && !!user`.
A typo, a legacy value, a `null`, or any role someone adds later all came back
`true` and handed that person the committee panel. Replaced with explicit
allowlists from `lib/types/auth.ts` (`isStaffRole`, `isCommitteeRole`,
`isSuperAdminRole`), and `loadProfile` now runs the stored value through
`normaliseRole()` so an unrecognised role reads as `'resident'` everywhere
downstream.

The single-shared-listener architecture and the token-derived fallback profile
are untouched — they are good and they were clearly hard-won. The only addition
is that when the hook has to create a missing profile document it now also
creates the public profile, so the resident is not silently absent from the
leaderboard.

### Invite codes

`getUserByInviteCode()` is a **query across `/users`**, run from the signup page
*before* the account exists — i.e. unauthenticated. It could never have worked,
and with `/users` now staff-only it certainly cannot. Signup no longer
pre-validates the code: it records it on the profile for the committee to
confirm, and `verified` is always `false` at signup (it used to be
`!!inviteCode`, which meant a signup form could grant its own verification).
The function is kept, documented as staff-only, for the committee tooling.

---

## 7. Street address and POPIA consent — `app/auth/signup/page.tsx`

"Unit / Block" (`e.g. 12A, Block 3`) is gone. The field is **Street Address**
with placeholder `e.g. 14 Hornbill Street` and the helper line "Your house
number and street in Sundowner Ext 7." Sundowner Ext 7 is freestanding houses on
public streets and the app's own Governance page says the Association is "not a
homeowners' association, body corporate or estate".

New records write the value to **both** `streetAddress` and `unitBlock`, so
every screen that still reads `unitBlock` keeps working. `addressOf(record)` in
`lib/types/auth.ts` returns `streetAddress || unitBlock || ''` — use that when
migrating a screen.

A required POPIA consent checkbox was added, linking to `/privacy`, and
`popiaConsentAt` is stamped on the profile.

**`app/privacy/page.tsx` is new and mine** (nobody was building it). Plain
language, no legalese, and every claim on it is true of the app as it stands:
what is kept, why, who can see it (including that other residents see only name,
points, badges and verified), where it is stored (Firebase/Google as processor),
how long, POPIA rights, and how to ask. It does **not** print a privacy contact
address unless one is configured — with nothing set it points at the Contacts
screen and says so, rather than inventing an inbox nobody watches.

---

## 8. Payments — `components/finance/PaymentMethodSheet.tsx`

- **PayFast was hardcoded to `https://sandbox.payfast.co.za/eng/process`** with
  a `// switch to live in prod` comment beside it. No donation this app has ever
  taken reached a real account. The endpoint is now driven by
  `NEXT_PUBLIC_PAYFAST_MODE` (`sandbox` | `live`), defaulting to **sandbox** —
  if the deployment has not said it is live, the safe assumption is that it is
  not. In sandbox the sheet shows an amber panel saying card payments are in
  test mode and no money will move, and the pay button reads "Test payment of
  R… — no money moves".
- **Stitch Pay is removed entirely.** It posted to `/api/payments/stitch`, a
  route that has never existed, then toasted "Opening Stitch Pay…" and called
  `onSuccess()` — so the donor was told their payment had started while a blank
  tab opened and nothing was charged. `PaymentMethod` in the shared
  `lib/types.ts` still lists `'stitch'` (that file is off-limits), so the sheet
  filters any method it cannot honour and renders an honest "No payment method
  is set up for this project" state if that leaves nothing.

⚠️ **Card donations still cannot complete even in live mode** — see
[Still broken](#still-broken-not-mine-to-fix).

---

## 9. Halloween admin gate — `app/events/halloween/admin/page.tsx`

`setAuthenticated(true)` fired on any non-empty password, client-side. The API
did verify, so deletes failed with a 401 — but the whole panel rendered for
anyone, including every pinned sighting and a delete button beside each one, and
the person had no way of knowing why nothing worked.

The gate now asks the server. There is no dedicated verify endpoint
(`app/api/halloween/**` is not owned by anyone this round), so it uses the real
upload route the way it already behaves: the route checks the password *before*
it looks at the body, so a `POST` with an empty `FormData` answers `401` for a
wrong password and `400` ("No photo provided") for a right one, creating
nothing either way. `401` is the only answer treated as failure — which also
means the panel stays shut when `HALLOWEEN_ADMIN_PASSWORD` is unset, because the
route fails closed. Deletes that come back `401` mid-session drop the user back
to the gate with an explanation instead of leaving dead buttons on screen.

A proper `GET /api/halloween/auth` would be cleaner — request below.

---

## 10. Error boundaries and housekeeping

New: `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`,
`app/loading.tsx`. There were none — a single bad document took the whole screen
to a blank page. Copy is plain ("This screen did not load", "Something went
wrong on our side, not yours"), each has a real recovery action (`reset()` plus
a route home), and the error digest is shown so a resident can quote it.
`global-error.tsx` renders its own `<html>`/`<body>` with inline-styled
fallbacks, because the thing that failed is the root layout.

Deleted: `firestore.rules.bak`, `storage.rules.bak`, `public/next.svg`,
`public/vercel.svg`, `public/window.svg`, `public/globe.svg`, `public/file.svg`.
Left alone: `sx7ra-logo.svg`, `joburg-skyline.svg`, `manifest.json`, `maps/`,
`icons/`, `sw.js`, `firebase-messaging-sw.js`.

**`.gitignore` — taken as mine for one line, on the integrator's instruction.**
Line 34 was `.env*`, wide enough to swallow `.env.local.example`, so the repo
has never contained a record of a single environment variable and anyone
cloning it got nothing. A2 has just added three more variables to that file.
Now:

```
.env*
!.env*.example
```

Verified: `git check-ignore .env.local` still ignores the real file;
`.env.local.example` now shows as untracked. **`git add` of the example file is
left to the integrator**, as asked — it no longer needs `-f`.

**Dead code removed:** `updateNotificationPrefs()` is gone from
`lib/services/userService.ts`. It wrote `notificationPrefs.realTime` /
`.weeklyDigest`, the two toggles A2 replaced with real per-topic subscriptions
in `pushTokens/{uid}.topics`. Its only caller (`app/profile/page.tsx`) was
already rewritten by A2, so it had no callers left. A comment marks the spot.
`notificationPrefs` is still on `User` and still written at signup so old
documents stay readable — see [Left out](#deliberately-left-out).

Removed from `package.json`: `@tiptap/react`, `@tiptap/starter-kit`,
`@tiptap/extension-placeholder`, `zustand`. Verified zero imports across
`app/`, `components/`, `lib/`, `data/`. `firebase-admin` kept for A5.
**`npm install` was not run** — the integrator needs to run it (or
`npm ci`) to prune `node_modules` and `package-lock.json`.

---

## New environment variables

| Variable | Required? | Default | What it does |
|---|---|---|---|
| `NEXT_PUBLIC_PAYFAST_MODE` | No, but **set it to `live` before taking real donations** | `sandbox` | `sandbox` \| `live`. Chooses the PayFast endpoint. Anything other than `live` is treated as sandbox and the UI says so. |
| `NEXT_PUBLIC_POPIA_CONTACT_EMAIL` | No | unset | The Association's information-officer address on `/privacy`. Unset, the page points at the Contacts screen instead of printing an address. |
| `HALLOWEEN_ADMIN_PASSWORD` | **Yes, if the Monster Walk admin panel is to be usable** | unset | Pre-existing (`ADMIN_PASSWORD` is also accepted), but it now gates the UI as well as the API. Unset means the panel cannot be opened at all. |

A2's three new variables (`NEXT_PUBLIC_FIREBASE_VAPID_KEY`,
`FIREBASE_ADMIN_SDK_JSON_BASE64`, `NOTIFY_SECRET`) are documented in
HANDOFF-A2.md and already written into `.env.local.example` — which, thanks to
the `.gitignore` fix above, can now actually be committed.

---

## Before the rules go live

**Everything below must be true before `firebase deploy --only firestore,storage`.
Items 1–3 are lockout risks.**

1. **At least one user must already have a staff role in Firestore, set outside
   the app.** `role` is staff-only now, and every permission helper reads it.
   If nobody holds `admin`, `committee` or `super_admin` at deploy time, nobody
   can ever grant one from the app. Set it in the Firebase console (the console
   and the Admin SDK bypass rules).
2. **Audit every staff member's `role` value for an exact match** — one of
   `'admin'`, `'committee'`, `'super_admin'`, lower-case, no spaces. `'Committee'`,
   `'COMMITTEE'`, `'chair'` or a missing field now reads as `resident`
   everywhere, and that person cannot fix it themselves. Run this in the console
   before deploying, and correct anything that is not an exact match:
   `users where role not-in ['resident','admin','committee','super_admin']`.
3. **Cross-service Storage→Firestore rules must work on this project.** All the
   `storage.rules` role checks depend on `firestore.get()`. Paste the file into
   the **Storage → Rules → Simulator** (or `firebase emulators:start`) and test
   one committee write and one resident write *before* deploying. If it is not
   available, the fallback is to replace `callerRecord()` with a custom-claims
   check (`request.auth.token.role`) and set claims from the Admin SDK — which
   needs the service account A5 may be wiring.
4. **Deploy indexes first and wait for them to build.** `firebase deploy --only
   firestore:indexes`, then watch Firestore → Indexes until all 26 are
   *Enabled*. Builds can take minutes to hours on a populated collection, and
   every affected query fails until they are done. Deploy rules after.
5. **Backfill `publicProfiles` before anyone opens the leaderboard.** It reads
   `publicProfiles` now, so until a document exists per resident the board is
   empty. Residents self-heal on their next profile save or points award, but a
   one-off Admin SDK backfill is better:
   for each `users/{uid}`, write
   `publicProfiles/{uid} = { uid, name, firstName: name.split(' ')[0], points: points ?? 0, badges: badges ?? [], verified: verified ?? false, updatedAt: Date.now() }`.
   The rules require those four fields to match `users/{uid}` exactly, so copy,
   do not compute.
6. **Expect the AGM nomination and voting windows to be enforced for real.**
   Nominations now require `agmWindows/{agmId}.status == 'nominations_open'` and
   the clock inside `nominationsOpenAt`..`nominationsCloseAt`; votes require
   `'voting_open'` and `votingOpenAt`..`votingCloseAt`. If the committee has
   been running an AGM with the status left on `'upcoming'`, set the real
   window first or nominations and votes will be rejected.
7. **Tell the committee that `adminActions` is now permanent.** They can add and
   read entries; nothing in the app can edit or delete one.
8. **Tell the committee that only they can send a security alert now.** A
   resident can push to the neighbour-feed topic (`community`) and to one named
   person; `alerts`, `reports`, `city` and `events` broadcasts are staff-only.
   This is item 1 and 2 of this list again from a different angle: if the
   committee's roles are not set correctly in Firestore, **nobody can send a
   break-in alert at all**. Test one `alerts` broadcast from a real committee
   account before telling residents the feature exists.

---

## Requests for other agents / the integrator

### ✅ Already done — the two leaderboard call sites

`getLeaderboard()` returns `PublicProfile[]` instead of `User[]`, which broke
two call sites in files nobody owned. **The integrator has already applied the
fix** to `app/leaderboard/page.tsx` and `app/admin/page.tsx` (both now
`useState<PublicProfile[]>`, and the `person.unitBlock` line is gone from the
leaderboard — a street address does not belong on a public board, which is the
whole reason `publicProfiles` exists). Recorded here only so nobody redoes it.

**`npx tsc --noEmit` on the whole repo is clean as of this handoff** (exit 0).

### Shared types — `lib/types.ts` (integrator only)

Add to `User`:
```ts
  /** Street address, e.g. "14 Hornbill Street". Replaces unitBlock. */
  streetAddress?: string;
  /** When the resident accepted the privacy notice (POPIA). */
  popiaConsentAt?: number;
```
Both are in `lib/types/auth.ts` → `ResidentEditableProfile` and mixed into
`NewUserInput` as a workaround, because no single agent may edit `lib/types.ts`.
Once they are on `User`, simplify `createUser`'s signature.

Also consider dropping `'stitch'` from `PaymentMethod` now that nothing
implements it.

### `lib/repositories/voteRepository.ts` (unowned — one line)

`castVote()` must stamp the caller, or a resident can never change their vote:
```diff
   await setDoc(doc(db, COL, docId), {
     agmId,
     position,
     addressHash,
     nomineeId,
     castAt: Date.now(),
+    castBy: auth.currentUser?.uid ?? '',
   });
```
(with `import { auth } from '@/lib/firebase/config';`)

Without it, casting still works — the create rule tolerates a missing `castBy` —
but the vote becomes immutable, so "change your vote during the open window"
silently fails. That fails closed, which is why I shipped the rule anyway.

Also worth knowing: `hasVoted()` does a `getDoc` on a `votes` document, but
`votes` is `allow read: if isCommittee()` for ballot privacy. A resident
checking whether their household has already voted gets a permission error.
That is pre-existing, not a regression — but it needs a real fix (a per-address
receipt document, or an Admin SDK endpoint).

### `lib/services/documentService.ts` (A-nobody / integrator)

Line ~139–141 uploads to `documents/${documentId}/${Date.now()}_${file.name}`.
Change to `documents/${classification}/${documentId}/${Date.now()}_${file.name}`
to use the classification-aware Storage path. The legacy path still works —
it is gated by a Firestore read instead — but the path form is cheaper and
cannot drift.

### A2 — notifications

Rules and the three indexes are in. Your architecture is intact; three things.

**1. One line in `lib/services/notificationService.ts` → `queueDoc()`:**
```diff
   const data: Record<string, unknown> = {
     title: clean(payload.title, MAX_TITLE),
     body: clean(payload.body, MAX_BODY),
     status: 'queued',
     attempts: 0,
     createdAt: serverTimestamp(),
+    createdBy: auth.currentUser?.uid ?? '',
   };
```
`createdBy` is already in the rules' key whitelist and already refused if it
does not match the caller's uid. Without it a `community` broadcast is
unattributed — if someone starts posting rubbish to 1 500 phones, there is no
record of who. Nothing breaks today either way; the gate that matters (topic by
role) is enforced regardless.

**2. `app/api/notify/route.ts` should re-validate topic against caller role,
server-side.** Defence in depth: the rules already stop a resident queueing an
`alerts` document, but the route is what turns a document into a push, and it
currently drains whatever is in the queue. If a future rules edit, an Admin SDK
script or a console write puts an `alerts` document there, the route sends it
without asking. Suggested: when the request authenticated with a Firebase ID
token (rather than `NOTIFY_SECRET`), skip any queued document whose `topic` is
not `community` unless that caller's `users/{uid}.role` is staff. A
`NOTIFY_SECRET`/cron call is already trusted and needs no such check. That route
is yours, so flagging rather than editing.

**3. `pushTokens/{uid}` is readable only by its owner and by staff.** A resident
must not be able to list 1 500 households' device tokens, so the fan-out has to
stay server-side with `firebase-admin` — which is what you built, so nothing to
change. Noting it so nobody later "optimises" it into the browser. The rules cap
`tokens` at 10 and `topics` at 20 and enforce the key whitelist
`['uid','tokens','topics','updatedAt']`; `.get()` defaults mean your
`{ merge: true }` writes work in any order. If your shape changes, say so and
I'll widen it rather than you working around it.

### A3 — city notices

`cityNotices` create requires `createdBy == request.auth.uid` (the uid, not a
display name), `kind in ['loadshedding','power','water','roads']`,
`severity in ['info','warning','critical']`, a non-empty `title` ≤160, and a
closed key whitelist `['kind','title','body','severity','startsAt','endsAt',
'source','sourceUrl','createdBy','createdAt','updatedAt']`. `createdAt` may be
epoch millis or `serverTimestamp()`. Writes are staff-only.

### A5 — fault lifecycle

`reportEvents` is append-only and has a closed key whitelist:
`['reportId','type','note','actorRole','actorId','councilReference','createdAt']`.
`actorRole` must be one of `resident|committee|admin|super_admin|system`.
Create is allowed for staff or the owner of the referenced report. If you need
another field, ask — do not work around it.

`reports` create requires `status == 'submitted'` and `points == 0`; the
reporter may later edit only `title/description/photos/location/severity` while
the report is still `submitted`. Staff may change anything.

### A6 — community

Rules match the BUILD-CONTRACT shapes with closed key whitelists:

- `posts`: `['authorId','authorName','kind','title','body','street','photoUrl','status','createdAt','commentCount']`
- `postComments`: `['postId','authorId','authorName','body','createdAt','status']`
- `postReports`: `['postId','commentId','reporterId','reason','createdAt','resolved']`
- `directory`: `['trade','name','phone','whatsapp','description','endorsedBy','addedBy','status','createdAt']`

Create must set `authorId`/`reporterId`/`addedBy` to `request.auth.uid`,
`status: 'live'` (posts, comments) / `'pending'` (directory),
`resolved: false` (reports), `commentCount: 0`, `endorsedBy: []`.
`commentCount` can be moved by ±1 by any signed-in resident — `increment(1)`
works. Endorsements: add or remove **only your own uid**. Residents cannot
delete; staff remove.

### `app/committee/page.tsx` (nobody owns it)

Please add an **Audit log** tab. `getAdminActions(200)` in
`lib/services/userService.ts` returns `AdminAction[]` (newest first, staff
only) with `action`, `actorName`, `targetName`, `before`, `after`, `note`,
`createdAt`. The committee should be able to see who changed whose role, and the
log is now permanent, so it is worth surfacing.

### A4 / integrator — the governance roster

`getStaffMembers()` still reads `/users`, which is now staff-only, because a
`portfolio` and a board flag are not part of the agreed `PublicProfile` shape.
If the resident-facing Governance page shows the committee roster, it needs a
public source — a `settings/committeeRoster` document or a `publicCommittee`
collection the committee curates. Flagging rather than inventing a shape that
contradicts the build contract.

### Also mine, also wanted: `GET /api/halloween/auth`

A two-line route — `isAuthorized(req) ? 200 : 401` — would let the admin gate
stop abusing the upload endpoint as a password oracle. I did not add it because
`app/api/halloween/**` is not in my file list.

---

## Still broken, not mine to fix

Found while working, verified, and outside my ownership:

1. **No PayFast webhook.** `getPaymentConfig()` in `lib/services/financeService.ts`
   sets `notify_url` to `/api/payments/payfast`, and that route does not exist.
   Even with `NEXT_PUBLIC_PAYFAST_MODE=live` and real merchant credentials, a
   donation is created as `pending` and nothing ever confirms it, so the project
   total never moves. Needs a route that verifies the PayFast ITN signature and
   calls `confirmProjectDonation()`.
2. **Donations are written by an unauthenticated client.**
   `/api/payments/initiate` runs `initiateDonation()` → `createDonation()`,
   which uses the **client** Firestore SDK from `lib/firebase/config`. On the
   server there is no signed-in user, so `request.auth` is `null` and the
   `donations` create rule rejects it — as the old `allow create: if isSignedIn()`
   rule already did. The route verifies the caller's ID token correctly; it just
   cannot act as them. Fix with `firebase-admin` in the route (A5 may be wiring
   the service account), or by having the client create the pending donation
   directly — the rules now constrain that write properly, which is what makes
   the second option safe.
3. **`hasVoted()` cannot work for a resident** — see the voteRepository note.

---

## Deliberately left out

- **Nothing is gated on `emailVerified`.** The email now gets sent and the state
  is honest, but no screen refuses an unverified account. Blocking reports or
  posts behind a verified email on a suburb where people mistype addresses, and
  where the Gmail link lands on a phone that may not be the one they signed up
  on, is a product decision for the committee — not something to slip in with a
  security pass. The hook for it is `firebaseUser.emailVerified`, already on
  `useAuth`'s return value via `firebaseUser`.
- **No rate limiting.** A resident can file a thousand reports or posts. Rules
  cannot do this; it needs Cloud Functions or App Check. App Check is the bigger
  win and is a round of its own.
- **`proofOfResidency` is still a plain Storage URL on the user document.** It is
  only readable by the owner and staff now, but the underlying file sits under a
  prefix with no rule of its own (uploads currently go to `reports/`). Worth a
  dedicated `proof/{uid}/` prefix, owner-and-staff only.
- **`User.notificationPrefs` is now vestigial.** A2 replaced what it drove with
  per-topic subscriptions, and I removed the only writer
  (`updateNotificationPrefs`), but the field is still required on the `User`
  type and still written at signup so existing documents and the fallback
  profile stay valid. Dropping it means editing the shared `lib/types.ts` plus a
  migration — integrator's call, not a security matter.
- **`settings` and `badges` writes are unvalidated** beyond the role check.
  Low risk — only super_admin and staff respectively can touch them.
- **`listings` and `petitions`** keep their existing committee-only rules with
  no field validation. Not in the brief and not a hole, just unfinished.
