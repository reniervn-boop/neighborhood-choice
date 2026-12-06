# HANDOFF — A5: Fault lifecycle and the public Scoreboard

Everything the City-facing half of this app knew — the council reference, the
date the agency is supposed to be done by, the day it was escalated — existed
already and was rendered **only inside the committee panel**. A resident got a
coloured status word on their profile and no way to tap it.

That is what changed. A resident can now open their own report and see the
reference number, the deadline, the day it was chased and the day it went to the
councillor, each with a date. The SLA escalation happens every morning whether
anybody opens the app or not. And there is a public, login-free Scoreboard that
reports the suburb's real numbers, with sample sizes, and says "not enough data
yet" rather than dressing up three reports as a trend.

---

## 1. What was built

### The resident's view of a fault — `app/reports/[id]/page.tsx`

Photo, the pin on a map, what was reported, the responsible agency, how long
they are supposed to take, the reference number, and the timeline.

- **`reportEvents`** (new collection, contract shape, append-only) is written at
  every status transition. Nothing in the code ever edits or deletes an event.
- `components/report/ReportTimeline.tsx` renders events plus one computed row —
  the agency's deadline — in date order, and ends with where it stands today
  ("still open, 23 days after you logged it"). If there is a forty-day gap
  between two steps, the gap shows.
- Only the resident who logged it and committee members can open it (reports
  carry a street address). Anyone else is pointed at the Scoreboard.
- The clock is read once on mount, so the page cannot quietly change what it
  says mid-session.

### Timeline + notifications wired into the service layer — `lib/services/reportService.ts`

| Transition | Event type | Resident told |
|---|---|---|
| resident logs it | `logged` | — (they are standing there) |
| committee confirms | `confirmed` | yes, with the agency and the deadline |
| committee declines | `declined` | yes, with the reason if given |
| emailed to the agency | `sent_to_agency` | yes |
| reference captured | `reference` | yes, with the number |
| sweep chases the agency | `chased` | yes |
| handed to the councillor | `escalated` | yes |
| **marked fixed** | `resolved` | yes |
| committee note | `note` | yes |

New service functions: `addReportEvent`, `getReportEvents`, `getReport`,
`recordChase`, `resolveReport`, `reopenReport`, `setReportNotifier`.

`approveReport` / `rejectReport` keep their old signatures (so `app/admin/page.tsx`,
which nobody owns this round, still compiles) and spend one extra read to find
the reporter's uid when the caller does not pass it — rather than leaving those
residents un-notified.

**New lifecycle fields** written onto `reports` documents (declared in
`lib/types/reports.ts`, since `lib/types.ts` is frozen): `resolvedAt`,
`resolvedBy`, `resolutionNote`, `chasedAt`, `chaseCount`,
`escalationEmailSentAt`, `sentToAgencyAt`, `lastAgencyEmailId`, `reopenedAt`,
`reopenedBy`.

### "Resolved" now means fixed — `lib/services/slaService.ts`

`isResolved` used to count **a council reference number as a resolution**. That
is how a fault report quietly disappears: the City writes it down, the app stops
chasing, nobody fills the hole. It is now `isFinished` — rejected, or
`resolvedAt` set by a human, or a reward submission. A reference is counted and
displayed separately, labelled as paperwork.

Consequence worth knowing: reports that have a reference but no repair now
breach and escalate. That is the feature.

Added: `slaDaysFor`, `slaWindowLabel` ("5 days", "12 hours" — for resident copy),
`isOverdue`, `daysToResolve`, `resolvedWithinWindow`.

### The sweep — `app/api/cron/escalate/route.ts` + `vercel.json`

Runs daily at **05:00 UTC = 07:00 SAST**. For every open fault past its deadline:

1. email the responsible agency once, with the dates and the reference →
   `chased` event + the resident is told;
2. two days later, email the ward councillor → `escalated` event + the resident
   is told;
3. agencies with no email address (City Power, City Parks — phone/portal only)
   skip straight to step 2;
4. refresh the public Scoreboard figures.

Deliberately slow to anger: one chase per fault, then one escalation, capped at
25 faults per run (the rest roll to the next morning, and the response says how
many). Mailing the City about the same pothole every morning would get this
association's address filtered, which would cost residents the one channel that
works.

**Honesty rule:** if the councillor's email is not configured, or Resend is not
configured, the fault is still flagged for the councillor — but the timeline and
the resident's notification say *"nobody has emailed them yet; the committee
forwards this by hand"*. The app never claims an email it did not send.

Protected by `CRON_SECRET` (bearer, constant-time compare). Without the secret
the route is disabled and returns 503 — it never falls back to running open.

`vercel.json` also carries **`/api/notify` every 5 minutes**, per the
integrator's instruction, so A2's fan-out drains the queue.

### Hardened `app/api/submit-to-municipality/route.ts`

This route speaks for SX7RA to the City of Johannesburg. It used to accept any
signed-in resident and mail whatever JSON was in the request body.

| Was | Now |
|---|---|
| any signed-in user | **committee / admin / super_admin only**, and `emailVerified` required |
| report taken from the request body | **report read from Firestore by id**, server-side |
| `report.title` etc. interpolated raw into the HTML body | **escaped** (`escapeHtml` / `formatEmailHtml` in `municipalityService`) |
| no rate limiting anywhere in the repo | **10 sends per user per hour**, counted in `rateLimits/{uid}` |
| nothing told the resident | on success it patches the report to `submitted_to_jra`, writes a `sent_to_agency` event, and queues a notification |

It still accepts the legacy `{ report: { id } }` body shape (only the id is
trusted) so `components/MunicipalityModal.tsx` — which nobody owns this round —
keeps working.

**How the server reads Firestore without a service account:** the caller's own
Firebase ID token is passed to the Firestore REST API
(`lib/server/firestoreRest.ts`), so every server-side read and write is subject
to the same security rules as the app. Same reasoning as the existing
`lib/server/verifyIdToken.ts`.

### The report form — `app/report/page.tsx`

- **The two required Latitude/Longitude number fields are gone.** Replaced with
  `components/map/LocationPicker.tsx`, a suburb-bounded Leaflet picker
  generalised from the Monster Walk admin picker (that file untouched). Tap or
  drag the pin; a "use my location" button; geolocation places it automatically.
- **The double geolocation toast is fixed.** It was one effect with
  `[user, loading, router]` deps, and `useAuth` settles in two steps during boot,
  so geolocation ran twice and two identical red toasts stacked over the form.
  Now: the auth gate is its own effect, geolocation runs once behind a ref guard,
  and every geolocation toast carries `{ id: 'geo' }` so react-hot-toast
  collapses duplicates.
- **Falls back to the street address on the resident's profile** instead of
  demanding manual entry, and says it did.
- **Title is optional** when there is a photo. Left blank it becomes
  "Pothole — corner of X and Y". A person standing in a road in gloves should
  not have to invent a title.
- **Eleven categories consolidated into two clearly separate questions.** The
  grid used to sit "Pavement" next to "Pavement Care" and "Graffiti" next to
  "Poster Removal" — opposite meanings, adjacent buttons. The form now asks
  "something is broken" vs "I tidied something up" first; inside each answer
  there is exactly one sensible choice per real-world thing, with plain labels
  ("Robot not working", "Burst pipe", "I took down posters"). The stored
  `ReportCategory` values are unchanged, so old reports, the SLA table and
  agency routing all still line up.
- **Photos are compressed client-side** (`components/report/compressImage.ts`,
  canvas only, longest edge 1600px, JPEG 0.72, skipped under 400 KB, falls back
  to the original on any failure). Typically 4 MB → ~300 KB, and the resident is
  told how much data was saved.

### The public Scoreboard — `app/scoreboard/page.tsx`

Login-free, server-rendered, shareable.

- Headline counts, typical days to fix, open-and-overdue, by category, month by
  month, and **each agency measured against its own service standard**.
- **Every number traces to a real report document.** No seed data, no modelling,
  no illustrative figures. If there are three reports it says three.
- Sample size printed next to every statistic. Medians (never means) are
  withheld below **5** data points, with the reason shown
  ("only 2 fixed — too few to say"). Under 10 reports in total the page leads
  with an "early days — a real count, far too small to judge the City by" panel.
  Under 3 months of history it prints the raw monthly counts instead of drawing a
  trend.
- A "How these numbers are made" section states what "fixed" means, why a
  reference number is not a repair, and **what the page cannot see** (faults
  reported straight to the City, and repairs nobody told us about — both of which
  would make the City look better than these figures do).
- Open Graph + Twitter card metadata, canonical URL, `summary_large_image`, and a
  copy/share action (`components/scoreboard/ShareBar.tsx`, native share sheet
  where available).
- `revalidate = 900`.

**How it gets its numbers without exposing reports:** fault reports carry street
addresses and must stay private, so the page does not query `reports`. One
document, `publicStats/scoreboard`, holds counts and medians only — no names, no
addresses, no report ids. It is written by code running as a signed-in committee
member: the committee panel refreshes it whenever a committee member opens the
Fault Reports tab (plus an "Update now" link), and the daily sweep refreshes it
too. The page reads that one world-readable document over REST. If it was never
published, the page says so.

Aggregation lives in `app/scoreboard/_lib/aggregate.ts` (pure, no Firestore, no
React) and is verified against a fixture: reward submissions excluded, resolution
counted in the month of repair, within/late split against each report's own
deadline, median withheld below the sample floor, parse round-trip stable.

### `app/ward/page.tsx` — three placeholders replaced

Was: "Councillor contact details to be confirmed", "No petitions at this time",
"WhatsApp group link to be added by committee".

Now: the suburb's headline numbers at the top (logged / fixed / chased to the
councillor, with the typical repair time or an honest statement that there is not
enough data), everything else driven from `lib/data/wardConfig.ts` with honest
empty states, and — for committee members only — the list of blanks still to fill
in, as a to-do.

---

## 2. Environment variables

| Variable | New? | Needed for | If missing |
|---|---|---|---|
| `CRON_SECRET` | **new** | the daily sweep; Vercel Cron sends it automatically | the sweep returns 503 and does nothing |
| `CRON_FIREBASE_EMAIL` | **new** | the sweep's own Firebase Auth account | sweep returns 503 with the fix in the body |
| `CRON_FIREBASE_PASSWORD` | **new** | same | same |
| `NEXT_PUBLIC_SITE_URL` | **new** | `og:url` / canonical on the Scoreboard, and the copied share link | share falls back to `window.location.href`; `og:url` is omitted |
| `RESEND_API_KEY` | existing | chase + escalation + agency emails | nothing is emailed; faults are flagged for the committee and the timeline says so |
| `RESEND_FROM_EMAIL` | existing | the From address | as above |
| `RESEND_CC_EMAIL` | existing | copy of every outgoing email | nothing copied |
| `FIREBASE_ADMIN_SDK_JSON_BASE64` | A2's | preferred path for the sweep's notification writes | falls back to the signed-in client SDK write |
| `NEXT_PUBLIC_MAP_CENTER_LAT/LNG`, `NEXT_PUBLIC_MAP_ZOOM`, `NEXT_PUBLIC_MAP_MIN_ZOOM`, `NEXT_PUBLIC_MAP_MAX_ZOOM`, `NEXT_PUBLIC_MAP_BOUNDS_*` | existing | the location picker's centre and suburb bounds | sensible Sundowner Ext 7 defaults in code |

**The sweep's Firebase account.** Create one ordinary Firebase Auth user (e.g.
`sweep@sx7ra.co.za`), set `users/{uid}.role = "committee"`, and put its
credentials in `CRON_FIREBASE_EMAIL` / `CRON_FIREBASE_PASSWORD`. This project has
no service-account credential, so that is how the sweep gets write access — and
it means every write it makes is subject to the same security rules as a
committee member in the app. The route refuses to run if that account is not
staff, and names the document to fix.

---

## 3. Firestore collections

| Collection | A5 does | Notes |
|---|---|---|
| `reportEvents` | **create, read** | new. Contract shape. Append-only — nothing in this code updates or deletes one. |
| `publicStats/scoreboard` | **write** (staff) / **read** (world) | new. Counts and medians only; no personal data. |
| `rateLimits/{uid}` | **read, write** | new. `municipalityCount`, `municipalityWindowStart`, `municipalityLastAt`. |
| `reports` | read, update | plus the new lifecycle fields listed in §1. |
| `notificationQueue` | create | via A2's `notifyUser` on the client; directly (server shape) from the sweep and the municipality route. |
| `users` | read | role check in the municipality route; sweep's own role check. |
| `municipalitySubmissions` | unchanged | still written client-side by `MunicipalityModal`. |

### Rules needed — **A1**

```js
// The resident's timeline. Append-only: that is the whole point.
match /reportEvents/{eventId} {
  allow read:   if isSignedIn();
  allow create: if isSignedIn();
  allow update, delete: if false;
}

// The public Scoreboard. World-readable by design — it holds counts only.
match /publicStats/{docId} {
  allow read:  if true;
  allow write: if isStaff();
}

// Per-user rate limiting for the municipality email route.
match /rateLimits/{uid} {
  allow read, write: if isOwnUser(uid) || isStaff();
}
```

Two notes for A1:

- `publicStats` **must** allow unauthenticated read or the Scoreboard shows its
  "not published yet" state forever. It is currently doing exactly that against
  the live project (REST returns `PERMISSION_DENIED`), which is the correct
  behaviour until the rule ships — the page never renders a zero it cannot
  justify.
- `notificationQueue` creates must be allowed for a **staff** identity with a
  `uid` target (not just `topic`): the sweep and the municipality route queue
  "your report moved" messages that way. A resident-only rule would silence
  every status notification.

### Indexes needed — **A1** (`firestore.indexes.json`)

```json
{
  "collectionGroup": "reportEvents",
  "queryScope": "COLLECTION",
  "fields": [
    { "fieldPath": "reportId", "order": "ASCENDING" },
    { "fieldPath": "createdAt", "order": "ASCENDING" }
  ]
}
```

Nothing else new: the sweep and the Scoreboard read `reports` with
`orderBy('createdAt','desc')` and the existing `userId + createdAt` and
`status + createdAt` indexes cover the rest.

---

## 4. What the committee must configure — `lib/data/wardConfig.ts`

Every blank below renders an honest empty state until it is filled in, and the
Ward page shows committee members the list as a to-do (`wardConfigGaps()`).

| Field | Why it matters |
|---|---|
| `councillor.name` | currently the placeholder "Ward 134 Councillor" |
| `councillor.phone` / `email` / `whatsApp` | **`email` is the one that matters most** — without it the sweep cannot hand a fault to the councillor automatically; it flags it and the committee forwards by hand |
| `councillor.officeHours` | optional |
| `whatsAppGroupUrl` | the Ward page's third placeholder |
| `escalationCc` | addresses copied on every escalation email (ward committee, the Association's records address) |
| `publicContactEmail` | shown on the public Scoreboard so journalists and residents can query a figure |

No phone number, email or name is invented anywhere in this code.

---

## 5. Requests to other agents

- **A2 — `app/profile/page.tsx`:** the report rows (around line 203) are plain
  `<div>`s. Please wrap each in `<Link href={`/reports/${report.id}`}>`. Without
  it the detail page is only reachable from the post-submit screen and the
  committee panel, which undoes most of the point of this work. (The user
  research line was *"show me the reference number, the due date, and when it was
  escalated"* — that page is now one link away.)
- **A1 — rules and the one index above.**
- **A4 — navigation:** a link to `/scoreboard` would be worth having in
  `DesktopNav` / the home screen; it is the page residents send to other suburbs.
  Reachable today from `/ward` and from a report's own page.
- **Integrator — `components/MunicipalityModal.tsx`** (unowned): on a non-OK
  response it toasts "Auto-email not configured". That now also covers 403 (not
  staff) and 429 (rate limited). Showing `data.error` would be kinder. The modal
  itself still works — the route accepts its legacy body shape.
- **Integrator — a 1200×630 PNG for `og:image`.** The Scoreboard has full OG
  metadata but no image: `public/` has only SVGs, and most crawlers ignore those.
  I did not generate one rather than ship a broken preview.

---

## 6. Deliberate decisions and limits

- **The notifier is injectable.** `lib/services/reportService.ts` calls
  `notifyUser` (per the contract) on the client, and the sweep swaps in
  `app/api/cron/_lib/serverNotify.ts` via `setReportNotifier` before it runs —
  because `notificationService` uses the client SDK and would silently do nothing
  from a route handler. `serverNotify` writes the same `notificationQueue`
  document: with `firebase-admin` when `FIREBASE_ADMIN_SDK_JSON_BASE64` is set,
  otherwise with the signed-in (staff) client SDK. One queue, one sender, no
  duplicates.
- **Queue `createdAt` from the server is a number, not a Timestamp.** A2's
  fan-out reads it through `toMillis()`, which handles numbers, and its drain
  query has no range filter, so this is safe. Worth tidying to a real timestamp
  in a later pass.
- **Rate limiting is Firestore-backed and advisory.** The counter lives on a
  document the user can write, because there is no service account to write it
  for them. It stops a runaway loop or a frustrated committee member; it would
  not stop a determined insider resetting their own counter.
- **No reverse geocoding.** The street field is optional and prefilled from the
  resident's profile. Turning a pin into a street name means an external
  geocoder, and the free one asks for contact details in the User-Agent — not
  something to send on a resident's behalf without being asked. The City works
  from the GPS pin and the map link.
- **`lib/server/firestoreRest.ts` is a new file in a directory my section does
  not list.** It only adds a file (A1's `verifyIdToken.ts` untouched), and both
  the municipality route and the Scoreboard needed one server-side Firestore
  reader. Flagging it rather than hiding it.
- **The sweep signs in as a committee user** rather than using the Admin SDK,
  because a service-account credential may not exist. It signs out in a `finally`
  so a warm serverless instance is not left authenticated.
- **`escalationStatus` now returns `resolved` ahead of `escalated`**, so a fault
  that was escalated and then fixed leaves the Escalations list.
- **Reward submissions** (pavement care, poster removal, greening) are excluded
  from every Scoreboard figure and never escalate. They are not faults.
- **Not done:** a map of open faults across the suburb; per-street breakdowns
  (small samples plus street names is re-identification); a dynamic OG image; an
  automatic "is it fixed?" prompt to the resident a week after escalation; and
  undoing a resolution is implemented in the service (`reopenReport`) but has no
  button yet.

---

## 7. Checks run

- `npx tsc --noEmit` — clean across the repo.
- `npx eslint` on every file in this section — clean (the one remaining error in
  the repo is in `components/feed/PostCard.tsx`, A6's).
- `/scoreboard`, `/report`, `/ward`, `/reports/<id>` all return 200 from the dev
  server on 3100; the Scoreboard server-renders its honest empty state and its OG
  tags are in the HTML head.
- Aggregation verified against a fixture via a temporary route (since removed):
  reward exclusion, within/late split, month-of-repair accounting, median floor,
  and the REST parse round-trip all behave as documented.
- No `npm install`, no build, no `firebase deploy`.
