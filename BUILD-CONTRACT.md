# BUILD CONTRACT — "next-level" parallel build

Six agents are building in this repo **at the same time**, on branch `next-level`.
This file is the coordination mechanism. The integrator (parent session) owns this file — **do not edit it.**

---

## THE RULES (non-negotiable)

1. **Only edit files your section lists.** If you need a change in a file you do not own, write the request at the bottom of your own `HANDOFF-<agent>.md` in the repo root. Do not edit it yourself. Not even a one-liner. Not even an import.
2. **No new dependencies.** `npm install` is forbidden. Everything you need is already installed: `firebase`, `firebase-admin`, `leaflet`, `react-hot-toast`, `resend`, `next`, `react`. Only agent A1 may edit `package.json`, and only to remove unused packages.
3. **Never run `npm run build`, `npm run dev`, or any deploy command.** A dev server is already running on port 3100. Running a build will fight it and corrupt `.next`.
4. **Never run `firebase deploy`.** Rules changes are code-only in this round. The integrator decides when they ship.
5. **Do not edit `lib/types.ts`.** It is shared. Put your new types in a new file under `lib/types/` (e.g. `lib/types/city.ts`) and import from there.
6. You may run `npx tsc --noEmit` to check your own work, but **ignore errors in files you do not own** — other agents are mid-edit. The integrator runs the final typecheck.
7. **Never invent data and present it as real.** No fake load-shedding schedules, no fake outage feeds, no fake incident numbers, no placeholder phone numbers that look real. If a real data source needs an API key or a committee input, build the integration, read the key from an env var, and render an honest empty/unconfigured state. Add the env var name to `HANDOFF-<agent>.md`.
8. **Keep the existing architecture:** repository (`lib/repositories`) → service (`lib/services`) → hook (`lib/hooks`) → page (`app/`). Strip `undefined` before Firestore writes.
9. Write real, working, typed code. No `any`. No `@ts-ignore`. No stubs that `throw new Error('not implemented')`. If you cannot finish something, ship the smaller thing that works and note the rest in your handoff.
10. When you finish, write `HANDOFF-<agent>.md` in the repo root: what you built, every new env var, every new Firestore collection you read/write, anything you need another agent to do, and anything you deliberately left out.

---

## SHARED CONTRACTS (agreed interfaces — build to these exactly)

### Firestore collections introduced this round
Agent **A1** writes the security rules for all of these. The owning agent writes the code.

| Collection | Owner | Shape |
|---|---|---|
| `publicProfiles/{uid}` | A1 | `{ name, firstName, points, badges, verified }` — safe to read by any signed-in user. The leaderboard and feed read this, never `users`. |
| `pushTokens/{uid}` | A2 | `{ uid, tokens: string[], topics: string[], updatedAt }` |
| `cityNotices/{id}` | A3 | `{ kind: 'loadshedding'\|'power'\|'water'\|'roads', title, body, severity, startsAt, endsAt, source, createdBy, createdAt }` |
| `reportEvents/{id}` | A5 | `{ reportId, type, note, actorRole, councilReference?, createdAt }` — the append-only timeline a resident sees on their own report |
| `posts/{id}` | A6 | `{ authorId, authorName, kind, title, body, street?, photoUrl?, status: 'live'\|'removed', createdAt, commentCount }` |
| `postComments/{id}` | A6 | `{ postId, authorId, authorName, body, createdAt, status }` |
| `postReports/{id}` | A6 | `{ postId, reporterId, reason, createdAt, resolved }` |
| `directory/{id}` | A6 | `{ trade, name, phone, whatsapp?, description, endorsedBy: string[], addedBy, status, createdAt }` |

### Function signatures other agents may call

Agent **A2** creates `lib/services/notificationService.ts` **first**, exporting exactly:

```ts
export type NotifyTopic = 'alerts' | 'reports' | 'city' | 'community' | 'events';

/** Queue a push/in-app notification to everyone subscribed to a topic. Safe to call from client code. */
export async function notifyTopic(
  topic: NotifyTopic,
  payload: { title: string; body: string; url?: string },
): Promise<void>;

/** Notify a single resident (e.g. their report changed status). */
export async function notifyUser(
  uid: string,
  payload: { title: string; body: string; url?: string },
): Promise<void>;
```

A5 and A6 may import and call these. They must never throw — swallow and log internally, so a failed notification never fails the write that triggered it.

> **Superseded 2026-12-06.** `CityStatusCard.tsx`, `WaterStatusCard.tsx` and
> `NetworkStatusCard.tsx` were deleted. The home screen now renders
> `components/home/UtilityStatusList.tsx`, which shares its row and its
> wording with `/city` via `components/city/StatusRow.tsx` and
> `components/city/blockSummary.ts`. The contract below is kept as a record
> of the original build; do not go looking for those three files.

Agent **A3** creates `components/city/CityStatusCard.tsx` with a **default export taking no required props**. A4 imports it into the home screen as `import CityStatusCard from '@/components/city/CityStatusCard';`. It must render something sensible when nothing is configured (an honest "not set up yet" state), never a spinner that hangs and never fabricated data.

Agent **A4** creates `components/ui/` primitives and `components/icons/`. **In this round only A4 uses them** — other agents keep using existing patterns, so nobody's build depends on a file that may not exist yet. Migration happens in a later pass.

### Design tokens
`app/globals.css` already defines ~110 tokens. A4 is exposing them to Tailwind via `@theme`. Until that lands, keep using what the file around you uses. **Do not add new hardcoded hex values** — if you need a colour, use an existing `var(--sx-*)` or `var(--primary)` token.

### Tone
South African English. "Neighbourhood", "colour", "organise". Plain language — this app is used by a 47-year-old diesel mechanic on a cracked phone and a 58-year-old retired bookkeeper. No jargon in UI copy: not "escalation" but "chasing the City"; not "Prospectus" but "About our suburb". Currency is `R` with no decimals for whole rands.

---

## FILE OWNERSHIP

### A1 — Security, auth and platform hardening
`firestore.rules`, `storage.rules`, `firestore.indexes.json`, `package.json`,
`app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx`, `app/loading.tsx`,
`app/auth/signup/page.tsx`, `app/auth/login/page.tsx`, `app/auth/forgot-password/page.tsx`,
`lib/hooks/useAuth.tsx`, `lib/services/userService.ts`, `lib/server/verifyIdToken.ts`,
`components/finance/PaymentMethodSheet.tsx`, `app/events/halloween/admin/page.tsx`,
`app/api/payments/initiate/route.ts`, `app/api/seed/route.ts`,
`lib/types/auth.ts` (new), `next.config.ts`, deletion of `*.bak` and Next starter SVGs in `public/`.

### A2 — Notification spine and PWA
`public/manifest.json`, `public/sw.js`, `public/firebase-messaging-sw.js`, `public/icons/**`,
`lib/firebase/config.ts`, `lib/services/notificationService.ts`, `lib/hooks/useNotifications.ts`,
`app/profile/page.tsx`, `app/layout.tsx`, `app/providers.tsx`,
`components/InstallPrompt.tsx`, `components/NotificationPermissionCard.tsx`,
`app/api/notify/**`, `lib/types/notifications.ts`.

### A3 — City layer (load-shedding, outages, city services)
`app/city/page.tsx`, `components/city/**`, `lib/services/cityService.ts`,
`lib/repositories/cityRepository.ts`, `lib/hooks/useCity.ts`, `lib/data/cityConfig.ts`,
`app/api/city/**`, `lib/types/city.ts`, `components/committee/CityNoticeManager.tsx`.

### A4 — Home feed, navigation, design system
`app/page.tsx`, `app/globals.css`, `components/BottomNav.tsx`, `components/DesktopNav.tsx`,
`components/AppHeader.tsx`, `components/LoadingScreen.tsx`, `components/ui/**`,
`components/icons/**`, `components/home/**`, `components/JoburgSkyline.tsx`.

### A5 — Fault lifecycle and the public Scoreboard
`app/report/page.tsx`, `app/reports/**` (new), `app/ward/page.tsx`, `app/scoreboard/**` (new),
`lib/services/reportService.ts`, `lib/services/slaService.ts`, `lib/services/municipalityService.ts`,
`lib/services/submissionService.ts`, `lib/data/wardConfig.ts`,
`app/api/cron/**`, `app/api/submit-to-municipality/route.ts`, `vercel.json` (new),
`components/map/**`, `components/report/**`, `components/scoreboard/**`,
`components/committee/FaultReportsManager.tsx`, `components/committee/EscalationsManager.tsx`,
`lib/types/reports.ts`.

### A6 — Community: feed, directory, moderation
`app/feed/**` (new), `app/directory/**` (new), `app/events/page.tsx`,
`lib/services/postService.ts`, `lib/services/directoryService.ts`, `lib/services/eventService.ts`,
`lib/repositories/postRepository.ts`, `lib/repositories/directoryRepository.ts`,
`lib/repositories/eventRepository.ts`, `lib/hooks/usePosts.ts`, `lib/hooks/useDirectory.ts`,
`lib/hooks/useEvents.ts`, `components/feed/**`, `components/directory/**`,
`components/committee/ModerationQueue.tsx`, `lib/types/community.ts`.

**Nobody owns** `app/committee/page.tsx`. If you need a tab added there, say so in your handoff and the integrator will add it.
