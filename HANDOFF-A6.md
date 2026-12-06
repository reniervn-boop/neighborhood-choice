# HANDOFF — A6: Community (feed, directory, events, moderation)

Branch `next-level`. Everything below is written, typed and rendering on the dev server
(`/feed`, `/feed/new`, `/feed/[id]`, `/feed/mine`, `/feed/guidelines`, `/directory`,
`/directory/new`, `/directory/[id]`, `/events` all return 200). `npx tsc --noEmit` is clean for
every file I own; ESLint is clean apart from the `react-hooks/set-state-in-effect` warnings that
every existing hook in this repo already produces.

**Nothing is seeded.** No example posts, no invented directory listings, no fake events, no
placeholder phone numbers. Every surface has a written empty state that invites the first real
entry.

---

## 1. What I built

### Moderation first (it gates everything else)

- `components/feed/ReportSheet.tsx` — the report button, on **every** resident-authored thing:
  posts, comments and directory listings.
- `components/committee/ModerationQueue.tsx` — three sections: open **reports** (oldest first,
  each flagged when it has run past the published target), **appeals** (the button is disabled for
  the committee member who did the removal), and the **action log**.
- Soft delete only. `status: 'removed'` plus `removedBy`, `removedByName`, `removedAt`,
  `removedReason`, `removedNote`. Nothing in the feed path calls `deleteDoc` except un-reacting
  (`postReactions`), where there is nothing to keep a record of.
- `moderationEvents` is an append-only audit trail: one row per human action, with the actor's
  name and role.
- **The appeal path is enforced, not promised.** `decideAppeal()` in `lib/services/postService.ts`
  returns an error if `appeal.removedBy === moderator.uid`. The queue also disables the buttons
  and says why. Please ask A1 to mirror this in `firestore.rules` (see §4).
- Removed posts render as tombstones, not gaps — including removed comments inside a thread
  ("Comment removed by the committee — reason"). A gap nobody explains reads as censorship.
- Residents see their own removals at `/feed/mine` with the reason, the name of the committee
  member, and the appeal button.
- Published rules at `/feed/guidelines`, linked from the feed header, the composer, the report
  sheet, the empty state and the queue.

### The one hard rule, enforced in the posting flow

`checkContent()` in `lib/services/postService.ts` blocks (not warns — a warning you can click
through teaches residents the rule is decorative) any text that describes a person by race or
nationality, and any slur anywhere.

It is **adjacency-based**, which is what makes it usable: a race word only counts when it sits
within three words of a word for a person. I tested it against 19 real-world phrasings:

| Allowed | Blocked |
|---|---|
| "a white Toyota parked outside number 12" | "two white males in a Toyota" |
| "black bakkie seen driving slowly down Lark Road" | "a black male walking towards the shops" |
| "the black gate was left open all night" | "coloured lady asking for work door to door" |
| "for sale: black leather couch, R800" | "male, black, wearing a red cap" |
| "lost dog, white with brown patches" | "2 BM walking down Lark Rd" |
| "found keys outside the Indian restaurant" | "swart man by die hek" |
| "a nice Portuguese bakery opened on the corner" | "Zimbabwean men knocking on doors" |

Without the adjacency test it would block half the useful sightings in the suburb and residents
would learn to work around it, which is worse than not having it. English and Afrikaans terms are
covered, plus the WhatsApp-crime-group abbreviations (`BM`, `BF`, `WM`, `WF`).

It runs on posts, comments, directory listings **and** event text — the rule is absolute, not
sighting-specific. `app/feed/new` shows a sighting-specific "before you write this one" panel
with what to write instead, and a blocked submission shows the offending words and the rewrite
advice at the top of the form.

### The feed — `app/feed/**`

- Five deliberately narrow kinds: `sighting`, `pet`, `recommend`, `forsale`, `notice`. Each with a
  label and a one-line hint in the composer, so a pothole goes to `/report` instead.
- Chronological, newest first. **No ranking.** Pinned/urgent items sit above in their own block.
- Residents may mark a sighting "this is happening right now" → pinned for 12 hours, then it drops
  back by itself (`pinnedUntil`, filtered at read, no cron needed). The committee can pin
  indefinitely (`pinnedUntil` absent).
- Street-level context (road name only — the placeholder says "no house number"), photos (8 MB
  cap, Firebase Storage under `posts/{uid}/`), comments with one level of replies, and one
  reaction ("this helped me") that is a count, never a ranking signal.
- **Real cursor pagination.** `getFeedPage()` asks for `pageSize + 1` documents so `hasMore` is a
  fact; `usePosts.useFeed` holds the opaque `QueryDocumentSnapshot` in a ref and has an in-flight
  guard. 15 per page. No `onSnapshot` anywhere in my code — I did not copy the two unbounded
  listeners.
- Author names come from `publicProfiles/{uid}` via `getPublicName()`. **Never** from `/users`.
  The only fallback is the poster's own name, passed in from their own session.
- `notifyTopic('community', …)` on publish, `notifyUser(...)` on removal, restoration and appeal
  decisions. A2's file landed and my imports resolve against it.
- Every read is bounded by `withTimeout` from `lib/utils/async.ts`; a timeout renders an honest
  "check your signal and try again" card with a retry, never a hanging spinner.

### The directory — `app/directory/**`

- Fixed trade list (17 trades) with synonyms, so **the app's first search** works without a search
  service: one bounded read (`DIRECTORY_MAX = 300`) and filtering in the browser. "geyser" finds a
  plumber, "bakkie" finds removals. Works off the Firestore cache when the signal drops.
- **Endorsements, not star ratings.** `directoryEndorsements/{listingId}_{uid}` stores the
  endorser's area, so a listing honestly says "6 people in Ext 7, 2 in Ext 3" — built from the
  real records on the detail page. The card shows only the plain count, because the card does not
  have the area data and claiming one would be inventing it.
- Committee-verified badge ("Committee checked"), with copy that says what it means — a committee
  member has spoken to this person and checked who they are — and explicitly not a guarantee of
  their work.
- **Privacy of the people being listed**, who mostly did not sign up for this:
  - there is **no address field in the data model**, so none can be published by accident;
  - the form will not submit until the resident ticks that they asked the person, with the full
    sentence about what gets published and that it can come off at any time;
  - **"Take this listing off"** is on every listing detail page, available to anyone signed in. It
    hides the listing *immediately* (`status: 'hidden'`) with no committee step — the person whose
    number is on it usually has no account, so whoever is holding the phone gets to act. It is
    hidden rather than removed so the committee can see it happened and put it back if somebody
    did it out of spite. Hidden first, discussed second.
  - phone numbers are visible only to signed-in residents (existing auth gate).

### The events engine — `app/events/page.tsx`

Replaced the hardcoded `EVENTS` constant — one entry, "Monster Walk", `status: 'active'`,
subtitle "Halloween 2025", still badged **LIVE** in December 2026 — with a real model. **No stored
"active"/"live" flag exists anywhere.** `eventPhase()` derives `upcoming | on_now | past` from
`startsAt`/`endsAt`, so an event that is over reads as over without anybody remembering.

- Sections: "On now & coming up", committee proposals queue, "Already happened", and the Monster
  Walk pages linked honestly as **"Halloween 2025 · past event, pages still work"**.
- RSVP with household **and** head counts (`rsvpCount` households, `rsvpGuestCount` people), so
  the committee knows what to order. Counters move by the difference when someone changes their
  answer. Committee gets a guest list with names and notes; residents see only totals.
- Residents propose (`status: 'proposed'`), a committee member approves or declines with a reason
  the resident is told. A committee member's own event goes straight on the calendar.
- `href` lets an event with its own built pages (like `/events/halloween`) link there; everything
  else renders from the fields. The next Monster Walk is a form, not a rebuild.
- Cancel-with-reason notifies the `events` topic.
- `formatWhen` / `formatSpan` / `formatRelative` are SA date order, plain language ("Tomorrow",
  "Happening now", "3 weeks ago"). No American dates, no library.

**I did not create an event document for the Monster Walk.** That would be fabricating a record.
The committee creates the next real one and it appears at the top.

---

## 2. The event model — **A4 needs this**

`CommunityEvent` in `lib/types/community.ts`. For the home screen, call:

```ts
import { fetchNextEvent, formatWhen, formatRelative } from '@/lib/services/eventService';
import { eventPhase, eventKindInfo } from '@/lib/types/community';

const event = await fetchNextEvent(); // CommunityEvent | null
```

`fetchNextEvent()` never throws and never hangs (it is wrapped in `withTimeout` and catches). It
returns **`null` when there is genuinely nothing on** — please render an honest empty state for
that rather than anything evergreen. There is also the `useEvents()` hook, which exposes
`nextEvent`, `upcoming`, `past`, `loading`, `error`, `refresh`.

```ts
interface CommunityEvent {
  id: string;
  title: string;
  summary: string;          // one line, ≤140 chars — this is the card line
  description: string;      // the full detail, plain text, newlines kept
  kind: EventKind;          // 'braai'|'market'|'kids'|'cleanup'|'meeting'|'sport'|'seasonal'|'other'
  startsAt: number;         // ms epoch
  endsAt: number;           // ms epoch — this is what makes it expire by itself
  location: string;         // plain words, e.g. "the park on Lark Road"
  status: EventStatus;      // 'proposed'|'approved'|'cancelled'|'removed'
  href?: string;            // in-app route for an event with its own pages
  photoUrl?: string;
  emoji?: string;           // falls back to eventKindInfo(kind).emoji
  rsvpEnabled: boolean;
  rsvpCount: number;        // households
  rsvpGuestCount: number;   // heads
  rsvpClosesAt?: number;    // defaults to startsAt
  proposedBy: string;
  proposedByName: string;
  createdAt: number;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: number;
  declinedReason?: string;
  cancelledReason?: string;
  decidedBy?: string;       // who declined or cancelled
  decidedByName?: string;
  updatedAt?: number;
}

// Derived, never stored:
eventPhase(event): 'upcoming' | 'on_now' | 'past'
rsvpOpen(event): boolean
```

Helpers for display: `eventKindInfo(kind)` gives `{ label, emoji, accentVar }` where `accentVar`
is an existing `--sx-*` token name. `formatSpan(startsAt, endsAt)` collapses a same-day event to
one date.

Three things worth knowing: `fetchNextEvent()` ranges on `endsAt`, so a braai that started an hour
ago is still "next" (it is `on_now`) — which is exactly when the home screen should show it. Use
`event.href` for the card link if it is set, otherwise link to `/events`. `approvedByName` is the
organiser; `proposedByName` is who suggested it, and they differ when a resident's idea was taken
up.

---

## 3. Firestore collections — **A1**

Ten collections. Four are the contracted ones; six are new and listed with why.

| Collection | Contract | Notes |
|---|---|---|
| `posts/{id}` | yes | Contract fields plus `reactionCount`, `pinned`, `pinnedUntil?`, `reportCount`, `removedBy?`, `removedByName?`, `removedAt?`, `removedReason?`, `removedNote?`, `updatedAt?` |
| `postComments/{id}` | yes | Plus `parentId?` (one level of replies), `removedBy?`, `removedAt?`, `removedReason?` |
| `postReports/{id}` | yes | Plus `targetType: 'post'\|'comment'\|'directory'`, `targetId`, `reporterName`, `note?`, `resolvedBy?`, `resolvedByName?`, `resolvedAt?`, `outcome?`. `postId` is kept as the thread anchor per the contract — for a post or a directory listing it equals `targetId` |
| `directory/{id}` | yes | Plus `areas: string[]`, `endorsementCount`, `verified`/`verifiedBy?`/`verifiedByName?`/`verifiedAt?`, `addedByName`, `consentConfirmed`, `hiddenAt?`/`hiddenReason?`/`hiddenNote?`, `removedBy?`/`removedAt?`. `status` is `'live'\|'hidden'\|'removed'`. **No address field, deliberately** |
| `postReactions/{postId}_{uid}` | **new** | `{ postId, uid, createdAt }`. Deterministic id so toggling is one write and the rules can check the uid in the id |
| `directoryEndorsements/{listingId}_{uid}` | **new** | `{ listingId, uid, area, createdAt }`. The area is what makes "6 people in Ext 7" true rather than guessed |
| `moderationEvents/{id}` | **new** | The audit trail. `{ targetType, targetId, action, reason?, note?, actorId, actorName, actorRole, reportId?, createdAt }`. Append-only |
| `moderationAppeals/{id}` | **new** | `{ targetType, targetId, authorId, authorName, body, removedBy, status, createdAt, decidedBy?, decidedByName?, decidedAt?, decisionNote? }` |
| `events/{id}` | **new** | `CommunityEvent` above |
| `eventRsvps/{eventId}_{uid}` | **new** | `{ eventId, uid, name, status, adults, kids, note?, createdAt, updatedAt? }` |

### Composite indexes — paste into `firestore.indexes.json`

```json
{ "collectionGroup": "posts", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "posts", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "kind", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "posts", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "pinned", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "posts", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "authorId", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "postComments", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "postId", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "ASCENDING" } ] },
{ "collectionGroup": "postReports", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "resolved", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "ASCENDING" } ] },
{ "collectionGroup": "postReports", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "resolved", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "moderationEvents", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "targetId", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "ASCENDING" } ] },
{ "collectionGroup": "moderationAppeals", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "ASCENDING" } ] },
{ "collectionGroup": "directory", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "endorsementCount", "order": "DESCENDING" } ] },
{ "collectionGroup": "directory", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "hiddenAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "events", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "endsAt", "order": "ASCENDING" } ] },
{ "collectionGroup": "events", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "endsAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "events", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "status", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "DESCENDING" } ] },
{ "collectionGroup": "eventRsvps", "queryScope": "COLLECTION", "fields": [
  { "fieldPath": "eventId", "order": "ASCENDING" },
  { "fieldPath": "createdAt", "order": "ASCENDING" } ] }
```

Equality-only queries (`postReports` by `targetId`+`reporterId`, `moderationAppeals` by
`targetId`, `directoryEndorsements` by `listingId`) run off single-field indexes and need nothing
added.

---

## 4. Security rules I am relying on — **A1**

Shapes of the writes, so the rules let the product work:

- **`posts`** — create when `authorId == request.auth.uid` and `status == 'live'`. A signed-in
  resident must be able to update **only** `commentCount`, `reactionCount` and `reportCount` on
  somebody else's post (the contract's `commentCount` already implies this). Committee only for
  `status`, `pinned`, `pinnedUntil` and the `removed*` fields. **Never allow delete.**
- **`postComments`** — create when `authorId == uid`. `status` and `removed*` committee only.
  Never delete.
- **`postReactions/{id}`** — create and delete only when `id == postId + '_' + uid` and
  `uid == request.auth.uid`. This is the one place a delete is correct.
- **`postReports`** — create when `reporterId == uid`. Read: committee, **plus** the reporter's own
  (`resource.data.reporterId == uid`) — the double-report check queries for it. `resolved`,
  `resolvedBy`, `outcome` committee only.
- **`directory`** — create when `addedBy == uid` **and** `consentConfirmed == true` (please enforce
  it in the rules too, not just the form). **Any signed-in user** must be able to set
  `status: 'hidden'` with `hiddenAt`/`hiddenReason`/`hiddenNote` — that is the removal path and it
  must not need the committee. `verified*`, `status: 'live'|'removed'` and `removed*` committee
  only.
- **`directoryEndorsements/{id}`** — create/delete when `id == listingId + '_' + uid`. Any
  signed-in user may update `endorsedBy` and `endorsementCount` on the listing.
- **`moderationEvents`** — create when `actorId == uid`; a resident may only create with
  `actorRole == 'resident'` and `action in ['reported','hidden']`. Read committee. No update, no
  delete — it is the audit trail.
- **`moderationAppeals`** — create when `authorId == uid`. Read: own + committee. Update committee
  only, and **please enforce `request.auth.uid != resource.data.removedBy`** on the update. The
  service already refuses it; in the rules it becomes structural.
- **`events`** — create when `proposedBy == uid`; a resident may only create `status: 'proposed'`,
  committee may create `status: 'approved'`. Any signed-in user may update `rsvpCount` and
  `rsvpGuestCount`. Everything else committee only.
- **`eventRsvps/{id}`** — write when `id == eventId + '_' + uid`. Read own + committee (the guest
  list carries names).
- **`publicProfiles/{uid}`** — readable by any signed-in user. The feed depends on it and reads
  nothing from `/users`.

**Storage** (`storage.rules`): post photos go to `posts/{uid}/{timestamp}_{name}` — write by that
uid, read by any signed-in user. 8 MB is enforced client-side; a rules-side size cap would be
better.

---

## 5. Committee tabs — for the integrator (`app/committee/page.tsx`)

Nobody owns that file. One tab needed:

```tsx
import ModerationQueue from '@/components/committee/ModerationQueue';

// add to the Tab union:          | 'moderation'
// add to TABS:                   { id: 'moderation', label: 'Moderation', icon: '🛡️' },
// add to the body:
{tab === 'moderation' && <ModerationQueue userId={user.uid} userName={user.name} />}
```

Put it near the front of `TABS` — it is the one with a time commitment attached.

Event approvals and directory admin deliberately do **not** need tabs: a committee member sees the
proposals queue inline on `/events` and the hidden-listings queue inline on `/directory`, which is
where the context is. If you would rather they were tabs, say so and I will extract them.

---

## 6. Requests to other agents

- **A4 (navigation)** — `BottomNav.tsx` and `DesktopNav.tsx` do not link to `/feed` or
  `/directory`, so right now both are unreachable except by typing the URL. The feed is the
  highest-traffic screen in the product; please give it a slot. My suggestion: `/feed` replaces or
  sits beside `/noticeboard` (committee → resident) and `/directory` goes in the desktop nav and
  the "more" area on mobile.
- **A4 (home screen)** — §2 above. Also worth a home-screen entry point to the feed: it is where
  residents will come back for.
- **A1** — §3 (indexes) and §4 (rules).
- **A2** — `notifyTopic`/`notifyUser` are called as contracted and nothing depends on them
  succeeding. One gap: there is no committee-targeted topic, so a new report does not push to
  anyone — the committee only sees it when they open the queue. If you add a `committee` topic or a
  role-targeted notify, tell me and I will call it from `reportContent()`.

---

## 7. The content rules I wrote

Source of truth is `CONTENT_RULES` in `lib/types/community.ts`, rendered at `/feed/guidelines`, so
the words a resident reads are the words the code enforces.

1. **Never describe a person by race or nationality.** Not in a sighting, not in a comment, not
   once. Blocked when you write it, removed if it gets through. The rules page shows a worked
   example of a useful description next to it.
2. **Describe what actually helps** — clothing, build, height, what they carried, direction, the
   vehicle and its registration, the time.
3. **Do not accuse by name** — no names, no house numbers, no photos of people who have not agreed.
4. **No party politics, no religion** — ward matters go to the Ward page.
5. **Potholes and water leaks go to Report a Fault** — the feed does not get them fixed.
6. **Only post what you saw yourself** — no forwards, no screenshots from other groups.
7. **Traders: ask before you list someone** — and anyone listed can have their entry hidden
   immediately.

Report reasons offered (in this order): describes a person by race or nationality · attacks a
neighbour · shares private details · not true · belongs somewhere else · advertising or spam ·
party politics or religion · something else. The first three are flagged urgent. **There is no
"suspicious person" option, and the rules page says there will not be one** — what a report form
offers is what residents learn to look for.

**Response-time target** (`MODERATION_TARGET`): 2 hours for anything about someone's safety, 24
hours for everything else. The queue counts how many reports have run past it and says so at the
top. These numbers are my proposal — **the committee should confirm them before this ships**,
because the rules page states them as a commitment to residents.

---

## 8. Left undone, deliberately or otherwise

- **No push to the committee on a new report.** Needs a committee/role-targeted notify from A2
  (see §6). Today the queue is pull-only.
- **The word lists live in code.** `RACE_TERMS`, `NATIONALITY_TERMS`, `SLURS` and `PERSON_NOUNS`
  are constants in `lib/services/postService.ts`, so the committee cannot extend them without a
  deploy. They should move to a Firestore config document in a later pass. The adjacency logic
  should stay in code.
- **No editing** of a post, a directory listing or an event from the UI. `editEvent()` exists in
  the service and is wired to nothing; posts and listings are add / report / remove / hide only.
  Editing needs an edit history or it becomes a moderation hole.
- **Appeals only cover posts and comments in the UI.** `openAppeal()` accepts
  `targetType: 'directory'` and the service handles it, but there is no screen for a listing
  appeal.
- **No committee UI to restore a removed comment** directly. `restoreComment()` exists and runs
  when an appeal is upheld; there is no button.
- **Event photos.** `photoUrl` is in the model and rendered nowhere; there is no upload in the
  event form (posts do have photo upload). Low cost to add later.
- **Directory and events are bounded reads, not paginated** — 300 listings and 10 events. Correct
  at this suburb's size, wrong at 10×. The feed is the one that pages.
- **`pinned` stays `true` in the document after a resident's 12-hour urgent pin expires.** It is
  filtered at read time by `pinnedUntil`, so nothing shows wrongly and no cron is needed, but the
  field is stale. If A5's cron work has a convenient sweep, clearing expired pins would tidy it.
- **No points for posting.** `gamificationService.ts` is not mine and only awards on report
  approval. Posting, endorsing and hosting an event are all plausible point triggers.
- **One file-placement compromise:** the events UI (card, form, RSVP sheet, guest list) is inline
  in `app/events/page.tsx` because `components/events/` is not in my ownership list and I was not
  going to put event components under `components/feed/`. It should be extracted when somebody
  owns that directory.
- **No automated tests**, because the repo has no test runner. I verified `checkContent()` against
  19 phrasings by transpiling the function out and running it under node — all 19 behaved as
  intended. That check is worth keeping as a real test the moment a runner exists; it is the one
  piece of logic in this app where a regression has legal consequences.

**No new environment variables. No new dependencies.**
