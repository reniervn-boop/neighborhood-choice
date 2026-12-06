# HANDOFF — A4: Home feed, navigation and design system

Branch `next-level`. No new dependencies. No `package.json` change. No Firestore
writes added. No new env vars.

Checked in a browser against the running dev server, signed in: the feed, the
relative timestamps, the stale-noticeboard note ("Nothing new in 6 months — the
committee has not posted in a while"), the two empty states, the More sheet, the
bottom bar's active states and the desktop sidebar all render as intended.
`npx tsc --noEmit` and `npx eslint` are clean across every file I own.

---

## 1. What changed, in one paragraph

`app/page.tsx` was a table of contents — three stat tiles that read `0`, `0` and
`!`, thirteen navigation tiles, a hardcoded "Halloween Monster Walk is LIVE →"
with no date check, and zero pieces of community content. It is now a feed: the
resident's name and anything urgent, then power and water, then an active alert,
an open AGM deadline, the latest announcements, **the resident's own fault
reports with live status**, the next real event, and only then a compact way
through to everything else. The emoji icon set is replaced by a hand-authored
24px stroke family, the navigation is one shared catalogue instead of three
disagreeing copies, and the ~110 design tokens in `globals.css` are now actual
Tailwind utilities.

---

## 2. Files I own and touched

| File | What happened |
|---|---|
| `app/page.tsx` | Rewritten as a feed. Landing (signed-out) kept, retokenised. |
| `app/globals.css` | `@theme` bridge, accessibility tokens, scrollbar fix, focus ring, reduced motion, skeleton + sheet keyframes. |
| `components/BottomNav.tsx` | Rewritten: new tab set, no fill-on-active, real active state, More sheet. |
| `components/DesktopNav.tsx` | Rewritten: reads the shared catalogue, icons instead of emoji. |
| `components/AppHeader.tsx` | Retokenised, 44px back button, `sr-only` h1 in brand mode, notification bell. |
| `components/LoadingScreen.tsx` | Same props, now a page-shaped skeleton instead of a full-screen spinner. |
| `components/icons/index.tsx` | **New** — 52 icons. |
| `components/ui/**` | **New** — 8 primitives + relative-time helpers. |
| `components/home/**` | **New** — the feed's sections, its data hook, the navigation catalogue. |
| `components/JoburgSkyline.tsx` | Untouched (it was already clean). |

Nothing outside this list was edited.

---

## 3. `components/ui` — the API

`import { Card, Button, Chip, Sheet, EmptyState, SectionHeader, Skeleton, StatTile } from '@/components/ui';`

Only A4 uses these this round, by contract. Migrate at leisure — they are
additive and nothing breaks if you don't.

### House rules for anything built on them
- **No inline `style`.** The one sanctioned exception is a colour that genuinely
  comes from data (`Card`'s `stripe`).
- **No hex values.** Add a token in `globals.css` and expose it through
  `@theme`.
- Anything tappable gets `min-h-tap` (and `min-w-tap` if it is icon-only).
- Icon-only controls get an `aria-label`. Always.

### `Button`
```ts
<Button
  variant?="primary" | "secondary" | "ghost" | "danger" | "on-brand"   // default primary
  size?="sm" | "md" | "lg"                                            // default md, all ≥44px
  block?={false}
  leading?={<PlusIcon className="w-4 h-4" />}
  trailing?={<ChevronRightIcon className="w-4 h-4" />}
  href?="/report"          // renders a next/link instead of a <button>
  external?={false}        // with href: new tab + rel
  ...buttonProps           // onClick, disabled, type, aria-* when there is no href
/>
```
`on-brand` is a white outline for use on brand black — never red-on-black (see
contrast note below).

### `Card`
```ts
<Card
  href?="/city"                   // whole card becomes a link, with press feedback
  tone?="default" | "brand" | "critical" | "warn" | "good" | "quiet"
  flush?={false}                  // drop the p-4 for edge-to-edge media
  stripe?="#FF6B00"               // 6px rule across the top; use once per screen
  aria-label?="…"
/>
```

### `Chip`
```ts
<Chip tone?="neutral" | "brand" | "info" | "warn" | "critical" | "good" | "on-brand"
      leading?={<PinIcon className="w-3.5 h-3.5" />}
      onClick?={fn} selected?={bool} />   // with onClick it is a 44px toggle with aria-pressed
```
A chip says what something *is*. It never competes with the heading above it.

### `Sheet`
```ts
<Sheet open={bool} onClose={fn} title="Everything in the app"
       hideTitle?={false} footer?={<Button block>Save</Button>}>
  …
</Sheet>
```
Escape closes, body scroll is locked, focus moves into the panel, `sheet-safe`
handles the home indicator, and it animates only when motion is allowed.
`lg:hidden` — it is a phone pattern.

### `EmptyState`
```ts
<EmptyState icon={<MegaphoneIcon className="w-5 h-5" />}
            title="No announcements yet"
            body="When the committee posts something, it appears here first."
            staleNote?="Nothing new in 2 months"
            action?={<Button href="/report">Report a fault</Button>}
            compact?={false} />
```
`staleNote` is the empty-vs-stale distinction. Use it.

### `SectionHeader`
```ts
<SectionHeader title="From the committee"
               note?="3 new since Tuesday"     // ← where the screen gets an opinion
               count?={3}                      // 0 renders nothing; never show a zero badge
               href?="/noticeboard" linkLabel?="See all"
               icon?={<MegaphoneIcon className="w-4 h-4" />} />
```

### `Skeleton`
```ts
<Skeleton className="h-20 rounded-card" onBrand?={false} />
<SkeletonText lines={2} onBrand?={false} />
<SkeletonCard lines={2} />
<LoadingAnnouncement what="your neighbourhood" />   // sr-only role=status, pair with any skeleton
```
A skeleton must be roughly the size of the real content. Raw classes
`.sx-skeleton` / `.sx-skeleton-dark` are in `globals.css` if you need a shape
the component does not cover.

### `StatTile`
```ts
<StatTile label="Open faults" value={3} sub?="since Tuesday"
          tone?="card" | "on-brand" href?="/reports"
          valueTone?="default" | "good" | "warn" | "critical" icon?={…} />
```
Rule: a stat tile earns its place only if the number moves.

### Relative time (`@/components/ui`)
```ts
relativeTime(ts, now?)      // "Just now" · "20 minutes ago" · "Yesterday" · "2 months ago"
timeUntil(ts, now?)         // "in 20 minutes" · "tomorrow" · "on Friday" · "in 3 weeks"
shortDate(ts, now?)         // "4 Mar" · "4 Mar 2025"
clockTime(ts)               // "14:30" — 24-hour, SA reading
dayName(ts)                 // "Tuesday"
isRecent(ts, hours=72, now?)
stalenessNote(newest, { staleAfterDays = 30, now })   // "Nothing new in 2 months" | undefined
newSinceNote(timestamps, { withinHours = 168, now })  // "3 new since Tuesday" | undefined
```
All timestamps are epoch ms. **Pass `now` explicitly from a data hook** — see
the React Compiler note in §8.

---

## 4. `components/icons` — the API

`import { HomeIcon, BoltIcon, ChevronRightIcon } from '@/components/icons';`

```ts
<AnyIcon className?="w-6 h-6" strokeWidth?={1.75} title?="…" />
```
24×24, `currentColor`, `fill="none"`, geometry inside 3–21 so glyphs share an
optical margin, `aria-hidden` unless you pass `title`. **Do not vary
`strokeWidth` except for a deliberate active state** (the navigation uses 1.75 →
2.25) — a mixed weight is exactly what made the old home grid look assembled
from three different apps.

Available (52):

- **Navigation** — `HomeIcon` `MegaphoneIcon` `ClipboardIcon` `GridIcon`
  `PlusIcon` `PlusCircleIcon`
- **People** — `UserIcon` `UsersIcon` `ChatIcon` `HandshakeIcon`
- **Association** — `DocumentIcon` `FolderIcon` `ScrollIcon` `BallotIcon`
  `LandmarkIcon` `RandIcon` `CreditCardIcon` `NewspaperIcon` `ChartIcon`
  `TrophyIcon` `FlagIcon` `BookIcon`
- **Faults, city, safety** — `PotholeIcon` `BoltIcon` `DropletIcon` `ConeIcon`
  `CityIcon` `LightbulbIcon` `ShieldIcon` `ShieldCheckIcon` `LockIcon`
  `SearchIcon` `MapPinIcon` `PhoneIcon` `MailIcon` `HousesIcon`
- **Status** — `BellIcon` `AlertTriangleIcon` `InfoIcon` `CheckIcon`
  `CheckCircleIcon` `CloseIcon` `ClockIcon` `CalendarIcon` `PinIcon`
  `SparkIcon` `RefreshIcon` `SettingsIcon` `ExternalLinkIcon`
- **Direction** — `ChevronRightIcon` `ChevronLeftIcon` `ChevronDownIcon`
  `ChevronUpIcon` `ArrowRightIcon`

`RandIcon` is a Rand symbol in a circle — use it for money rather than a dollar
sign or 💰.

---

## 5. Design tokens — what is now a utility

`app/globals.css` has two theme blocks. **Colours must stay in the plain
`@theme`, not `@theme inline`** — see §8 for the trap.

| Namespace | Utilities |
|---|---|
| Brand | `bg/text/border-primary`, `-primary-press`, `-primary-light`, `-primary-bg`, `-primary-tint`, `-primary-tint-strong`, `-brand-black`, `-brand-black-soft` |
| Surfaces | `bg-surface-card`, `-surface-page`, `-surface-brand`, `-surface-sunken`, `bg-scrim` |
| Text | `text-strong`, `text-body`, `text-muted`, `text-on-brand`, `text-on-brand-muted`, `text-on-black-red` |
| Lines | `border-hairline`, `border-info-line`, `border-warn-line`, `border-critical-line`, `border-good-line` |
| Severity | `text/bg-info`, `-warn`, `-critical`, `-good` and each `-bg` |
| Category | `text/bg-cat-security`, `-cat-maintenance`, `-cat-event`, `-cat-finance`, `-cat-general`, `-cat-governance` and each `-bg` |
| Seasonal | `bg-halloween`, `bg-halloween-ground` |
| Radii | `rounded-tile` (0.75rem) `rounded-card` (1rem) `rounded-field` (0.75rem) `rounded-sheet` (1.5rem) `rounded-chip` (pill) |
| Spacing | `p/m/gap-gutter` (1rem), `min-h-tap` / `min-w-tap` (2.75rem ≈ 44px) |
| Type | `text-2xs` (0.625rem), `text-display` (2.75rem) |
| Elevation | `shadow-card` `shadow-raised` `shadow-lifted` `shadow-brand` `shadow-fab` |
| Motion | `ease-emphasis` |
| Layout | `max-w-content` |

**Tailwind's own scale is untouched.** `rounded-lg`, `shadow-sm`, `text-sm`,
`ease-out`, `bg-white`, `text-gray-400` all behave exactly as before, so nothing
in any other agent's file changed appearance. That is why the radii are named
`card`/`tile` rather than `lg`/`md`.

### Renamed tokens (only my own files referenced them)
`--radius-sheet` → `--sx-radius-sheet`, `--text-2xs` → `--sx-text-2xs`,
`--text-display` → `--sx-text-display`, `--shadow-brand` → `--sx-shadow-brand`,
`--shadow-fab` → `--sx-shadow-fab`. The old names are kept as aliases, so
`var(--shadow-fab)` still works; the rename exists so `@theme` can reference a
token without defining a Tailwind variable of the same name.

---

## 6. Defects fixed

| Defect | Fix |
|---|---|
| `::-webkit-scrollbar { width: 4px }` with no `height` → a default-thickness brand-red bar under every horizontal scroller | `height: 4px` added; thumb is now `--sx-gray-300` so a scrollbar reads as chrome, not as an alert. `scrollbar-width`/`scrollbar-color` added for Firefox, plus a `.no-scrollbar` helper for chip rails. |
| 29 controls with `focus:outline-none` and no replacement | Global `:focus-visible` ring, `--focus-ring` / `--focus-ring-width` / `--focus-ring-gap`. **Uses `!important`** because Tailwind's `outline-none` is a class and outranks any element selector — it is the only thing that reaches those 29 controls without editing five other agents' files. Remove the `!important` once `focus:outline-none` is gone from the codebase. |
| Brand red on brand black = 3.90:1 | `--on-black-red: var(--sx-red-light)` (#E8353C) = **4.80:1**. No new hex entered the palette. Use `text-on-black-red` for any red text or icon on brand black. `--primary` stays for red on white (4.19:1 — fine for the large bold display type and icons it is used on). |
| Zero skeletons, 15 routes gated on a full-screen spinner | `Skeleton` primitives, `.sx-skeleton`, and `LoadingScreen` rewritten as a page-shaped skeleton with the same props — so all 15 routes improved without touching a file I don't own. |
| `prefers-reduced-motion` ignored | Global reduce block; skeleton sheen and sheet animation both opt out. |
| `{user?.verified ? '✓' : '!'}` in a numeric stat slot | Gone. Verification is an action, so it is a tappable row with words, shown only when there is something to do. |
| `rgba(204,18,18,0.2)` hardcoded where `--sx-red-tint-20` exists | `bg-primary-tint-strong`. |
| Hardcoded "Halloween Monster Walk is LIVE →" (13 months stale) | Gone. `EventSection` derives `upcoming`/`on-now`/`past` from real dates every render. Renders nothing when there are no events. |
| Active nav icons rendered as solid red blobs | No `fill` on outline paths. Active state is colour + `strokeWidth` 1.75→2.25 + a marker dot. |
| Report tab had no active state (`highlight` branch never computed `isActive`) | `isTabActive()` is shared and applies to every tab including the raised one. |
| Back button ~26px touchable | `min-h-tap min-w-tap`. |
| Brand-mode `AppHeader` had no page heading | `<h1 className="sr-only">`. |
| `.prose` hardcoded `#374151` | `var(--sx-gray-700)`. |

Kept as found, deliberately: the `-webkit-text-size-adjust` block, the
`clamp(16px, 4.21vw, 20px)` root ramp, the `@media (pointer: coarse)` 16px form
floor, and the safe-area helpers. The comments explain why; `min-h-tap` is in
`rem` precisely so it rides that ramp.

---

## 7. Navigation

One source of truth: **`components/home/destinations.tsx`**. The bottom bar, the
More sheet, the desktop sidebar and the home screen's "Everything else" all read
it. Add a route there and it appears in all four.

```ts
TABS: Tab[]                                   // the phone's bottom bar
DESTINATIONS: Destination[]                   // everything, with group + sub-label
visibleDestinations({ isCommittee, isAdmin })
groupedDestinations({ isCommittee, isAdmin }) // [{ group, label, items }]
isTabActive(tab, pathname)
GROUP_LABELS                                  // you | neighbourhood | association | manage
```

### Phone tabs — the final set

**Home · Neighbours · [Report] · Power · More**

Six routes wanted five slots. The full reasoning is written into
`components/home/destinations.tsx` above `TABS` so it is argued once; the short
version:

| In the bar | Why |
|---|---|
| **Home** | The feed. |
| **Neighbours** `/feed` | The only place residents can say anything to each other — the thing the app was actually missing. |
| **Report** | The raised centre action. The app's purpose. |
| **Power** `/city` | Load-shedding for this block. Checked two or three times a day in Johannesburg; nothing else here is a daily habit in the same way. |
| **More** | Everything else, grouped and labelled in a sheet. The only slot that can absorb a new route without another argument like this one. |

| Not in the bar | Where it went |
|---|---|
| **Points and badges** `/leaderboard` | Dropped outright. A podium on which every resident has zero points, holding a slot the daily-habit screen needed. Now a "Your points" tile in the home header, and under *You* in the sheet. |
| **My faults** `/reports` | The closest call. It is no longer buried, and what replaced the tab is arguably better: the home header's **first stat tile shows the number of open faults without a tap**, and the feed gives the faults their own section with live status and a see-all. A tab shows a label; the header shows the count. |
| **Noticeboard** | The home feed's second content section *is* the noticeboard — latest three, "3 new since Tuesday", see-all. The one candidate whose content Home already shows. |
| **Who to call** `/directory` | The app's only search, and genuinely useful — but nobody opens a trades directory out of habit. First shortcut on the home "Everything else" grid; under *Our neighbourhood* in the sheet. |
| **Events** | Was a tab and should not have been: an association runs a handful of events a year. The feed shows the next one with real dates. |
| **Profile** | Was a tab. The avatar in the home header and the bell in every header cover it; first row under *You*. |

**The rule for whoever comes next:** five slots is the ceiling, and a sixth is
not a compromise — it is how you get a bar nobody can read at a glance. Adding a
route means taking one out, and the test is *habit*, not importance: how often
does a resident open this **without** being sent there by something else?

Swapping `/noticeboard` back in for `/city` is a one-line change in `TABS` if
the committee pushes back.

`/city` also gets the **first content slot on the home screen**, under a named
"Power and water" heading with a *More* link — an icon-only card is not a
signpost, a resident needs to see the words. It is never hidden conditionally:
with no `ESKOMSEPUSH_API_KEY`, A3's card and page render their own honest
unconfigured state, which is the right thing for a resident to see. Confirmed in
the browser: it reads "Load-shedding is not set up yet", not "broken".

### Home "Everything else" grid — pruned, not grown
Four shortcuts, and only four: `/directory`, `/noticeboard`, `/crime`,
`/contacts`. These are the frequently-wanted screens with no bar slot. The other
nine tiles that used to live here are in the sheet, which is sorted and
labelled. The old grid's thirteen tiles were the reason the home screen was a
table of contents.

### Labels — jargon removed
`Board` → `Notices` · `Scores` → `Points and badges` · `Prospectus` → `About our
suburb` · `Governance` → `Rules and constitution` · `Scoreboard` → `How the City
is doing` · `Finance` → `Money` · `Directory` → `Who to call` · `Feed` →
`Neighbours` · `Crime` → `Crime in the area` · `Contacts` → `Important numbers`.

### Routes I link to that other agents own
`/reports/{id}` and `/scoreboard` (A5) · `/feed` and `/directory` (A6) ·
`/city` (A3) · `/notifications` (A2). All verified 200 on the dev server.

**One gap, and it needs picking up: there is no `/reports` index.** A5 built
`app/reports/[id]/page.tsx` — excellent, and the home screen's fault rows link
straight to it — but `app/reports` has no `page.tsx`, so `/reports` returns
**404**. Three links wanted it: the home header's open-faults tile, the feed's
see-all, and the My faults row in the sheet and sidebar. They are parked on
`/profile`, where the full list lives today, behind a single constant:

```ts
// components/home/destinations.tsx
export const MY_FAULTS_HREF = '/profile';   // ← change to '/reports' when the index exists
```

**A5 / integrator:** build `app/reports/page.tsx` and flip that one line. Until
then, "My faults" lands a resident on their profile — not wrong, but it is the
burial this whole rebuild was undoing.

---

## 8. Two traps that cost me real time — please read before you migrate

**1. Never put a colour in `@theme inline`.** `inline` resolves the token to its
text at build time, and when that text is a `var(...)` Tailwind cannot do alpha
arithmetic on it — so it **silently drops the opacity modifier**.
`bg-brand-black/60` compiled to a fully opaque black and turned the bottom
sheet's scrim into a blank black page. Only the three font families are inline
now.

**2. An opacity modifier on a var-valued theme colour is dropped even without
`inline`** (Tailwind 4.2.4): `border-warn/25` emits `border-color:
var(--color-warn)` at full strength, no warning. Any token meant to be used at
partial opacity must carry that opacity itself — hence `--color-scrim` and the
four `*-line` tokens. `bg-white/10` and `text-white/55` are fine, because
Tailwind's `white` is a literal hex.

**3. React Compiler purity.** `Date.now()` in a component body is an ESLint
*error* in this repo (`Cannot call impure function during render`). `useHomeFeed`
returns `now` — the clock reading the feed was built against — and every section
takes it as a prop. Two benefits beyond the lint: sections rendering in the same
pass cannot disagree about what "now" is, and a stale-time string cannot shift
mid-render.

---

## 9. Data: what the home screen reads

`components/home/useHomeFeed.ts`, one hook, one-shot reads, all bounded by
`withTimeout`, all `Promise.allSettled` so one denied read cannot blank the
screen.

| Read | Source | Was |
|---|---|---|
| Active alerts | `fetchActiveAlerts()` | same |
| Announcements | `fetchAnnouncements(6)`, 3 rendered | `useNoticeboard()` — **two permanent `onSnapshot` listeners and 25 documents, with the announcements thrown away unrendered** |
| The resident's reports | `getUserReports(uid)` | not on the home screen at all |
| Current AGM | `fetchLatestAGM()` | not on the home screen at all |
| Next event | `fetchNextEvent()` (A6) | a hardcoded string badged LIVE, 13 months stale |

No new collections. No writes. `localStorage` key `sx7ra:home:last-seen` drives
the "new since your last visit" markers — no backend needed, and it degrades to
a 72-hour window when the store is blocked (Safari private mode).

### Requests

- **A5** — **`app/reports/page.tsx` (the index) does not exist; `/reports`
  404s.** See §7 for the three links parked on `/profile` and the one constant
  to flip. Separately: `getUserReports(userId)` has no limit. A resident with 60 reports
  pulls 60 documents to render 3. Please add
  `getUserReports(userId, limitCount = 20)`; the home screen will pass a limit
  the day it exists. `MyReportsSection` rows already deep-link to
  `/reports/{id}`. `components/home/reportStatus.ts` is the home screen's plain-language
  translation of your statuses ("With the councillor", "Overdue at the City",
  "Logged with the City") — if you build an equivalent, delete mine and export
  yours.
- **A6** — wired to your real model: `fetchNextEvent()`, `eventPhase()`,
  `eventKindInfo()`, `formatSpan()`, `formatRelative()`. The card shows title,
  summary, span, location, the kind's `accentVar` as its stripe, and the
  household RSVP count when RSVPs are on; it links to `event.href ?? '/events'`.
  `null` renders an honest "Nothing on the calendar" empty state, as you asked.
  My earlier schema-tolerant reader is deleted. Thank you for deriving the
  phase rather than storing it — a stored `status: 'active'` is exactly what
  advertised a 2025 Halloween event as live for thirteen months.
- **A2** — two things:
  1. `InstallPrompt.tsx` is positioned at `bottom: calc(env(safe-area-inset-bottom) + 72px)`.
     The bottom bar is about **104px** tall including its safe-area padding, so
     the prompt currently sits partly under it. I added
     `--bottom-nav-height: 6.5rem` and a `.above-bottom-nav` class in
     `globals.css` — swapping that inline style for `className="… above-bottom-nav"`
     fixes it in one line and keeps working if the bar ever changes height.
  2. `useNotifications(uid)` does not load the inbox by itself — it only stores
     `refreshInbox` in a ref — so `unreadCount` stays 0 until someone calls
     `refreshInbox()`. `NotificationBell` calls it on mount. It would be worth
     exposing a light `useInboxBadge(uid)` that reads only the inbox and
     last-seen: mounting the full hook in the header also refreshes the FCM
     token and opens a foreground-message listener on **every** route, which is
     more than a badge needs.
- **Nobody owns `app/committee/page.tsx`** — no change needed from me.

---

## 10. Notification inbox (added mid-round)

`components/home/NotificationBell.tsx` — bell + unread badge → `/notifications`.

Mounted in **`AppHeader`** (so it is on every inner route, furthest right, with
the page's own action to its left) and in **`HomeHeader`** next to the avatar.
Deliberately **not** in `BottomNav`: the header appears once per screen, so
exactly one `useNotifications` instance is ever live. Two would double the token
refresh and the foreground-message listener.

- `AppHeader` takes a new optional `hideNotifications?: boolean`. **A2 — pass it
  on `/notifications` itself**, where a bell linking to the current page is noise.
- `/notifications` is also under *You* in the sheet and the sidebar.
- The badge is `bg-primary` with white text (5.17:1) and caps at `9+`; the
  accessible name always carries the real count, and the count is announced once
  via `role="status"`.

Rationale for the prominence: on iOS, Web Push exists only for a PWA added to
the home screen on 16.4+. For every iPhone resident who has not installed it,
this inbox is the **only** way they ever learn that something happened. A link on
the profile screen is not a channel.

**Known console noise until A1's rules ship.** Because the bell is now in every
header, `getInbox`, `getLastSeenAt` and `getPushSettings` log
`Missing or insufficient permissions` on every route against the current
deployed rules, where before they only did so on `/profile`. Nothing breaks —
the badge simply stays hidden, which is the correct degraded state — but it is
loud in the console. **A1**: the `notifications`, `notificationReads` and
`pushTokens` reads need rules.

---

## 11. Emoji still in the codebase

**368** emoji literals across **60** files. I removed every one in a file I own
(`app/page.tsx` 15, `components/DesktopNav.tsx` 11). The rest, by owner, for a
later pass:

**A5** — `components/committee/FaultReportsManager.tsx` 22 ·
`app/report/page.tsx` 19 · `components/committee/EscalationsManager.tsx` 11 ·
`app/ward/page.tsx` 8 · `lib/services/municipalityService.ts` 7 ·
`lib/data/wardConfig.ts` 1

**A6** — the `emoji` field on `EventKindDescriptor` (🔥 🛍️ 🎈 🌳 🪑 🏃 🎃 📅) and
`POST_KIND_INFO`. The home screen's event card ignores `emoji` and uses
`HandshakeIcon` plus your `accentVar`, so the two sets do not sit side by side
there — but they will on `/events` and `/feed`. `components/icons` has
`HandshakeIcon`, `UsersIcon`, `ChatIcon`, `CalendarIcon`, `ConeIcon` and
`SparkIcon` if you want to swap.

**A2** — `app/profile/page.tsx` 3 · `components/profile/MembershipStatus.tsx` 8 ·
`components/profile/MembershipActions.tsx` 7 ·
`components/finance/PaymentMethodSheet.tsx` 6 · `lib/types/notifications.ts` 5 ·
`app/events/halloween/admin/page.tsx` 10 · the 🚨/🔔 toast icons in
`lib/hooks/useNotifications.ts`

**A3** — `NOTICE_KIND_ICONS` in `lib/data/cityConfig.ts` and the `⚠️` fallback in
`CityStatusCard.tsx`'s notice strip (`BoltIcon`, `DropletIcon`, `ConeIcon` and
`AlertTriangleIcon` are in `components/icons` for exactly these four kinds)

**Unowned, for the integrator** — `app/committee/page.tsx` 15 ·
`app/contacts/page.tsx` 10 · `app/admin/page.tsx` 10 ·
`components/finance/ProjectCard.tsx` 10 · `app/prospectus/page.tsx` 9 ·
`app/documents/page.tsx` 9 · `app/crime/page.tsx` 9 ·
`components/MunicipalityModal.tsx` 9 · `lib/data/governance/roles.ts` 8 ·
`app/noticeboard/page.tsx` 7 · `components/committee/RequestsManager.tsx` 7 ·
`app/security/page.tsx` 6 · `app/governance/page.tsx` 6 ·
`app/agm/vote/page.tsx` 5 · `components/committee/AnnouncementForm.tsx` 5 ·
`lib/services/gamificationService.ts` 5 · `app/agm/page.tsx` 4 ·
`components/committee/NewsletterManager.tsx` 4 ·
`components/agm/AGMStatusBanner.tsx` 4 · `lib/constitution.ts` 4 ·
`components/committee/DocumentManager.tsx` 3 ·
`components/committee/AlertForm.tsx` 3 · plus ~20 files with one or two each
(`app/leaderboard`, `app/finance`, `app/constitution`, `components/noticeboard/*`,
`components/agm/NominationCard`, `lib/data/membershipConfig`,
`lib/data/securityConfig`, `lib/repositories/voteRepository`, …)

**Keep the Halloween emoji.** Everything under `app/events/halloween/**`,
`components/halloween/**` and `lib/halloween/monsters.ts` (~70 literals) is a
deliberately playful seasonal skin. Leave it alone.

`components/noticeboard/AlertsTicker.tsx` is no longer used by the home screen
(`AlertBanner` replaced it — a ticker that rotates every five seconds slides an
alert away mid-sentence). It is still used by `/noticeboard`. Whoever picks that
page up should consider deleting it.

---

## 12. Deliberately left out

- **No pull-to-refresh.** A visible *Refresh* button at the foot of the feed
  instead. Pull-to-refresh needs touch plumbing that fights iOS Safari's own
  overscroll, and it is invisible to anyone who does not already know it exists.
- **No "N unread" counts on announcements beyond the "New" chip.** There is no
  per-item read state in Firestore; `last-seen` in `localStorage` is honest about
  being per-device, and a server-side read model is a bigger piece of work.
- **No migration of other agents' files to `components/ui`.** Per the contract.
  499 inline `style` props and 432 hardcoded hex values remain outside my files —
  the utilities they need now exist.
- **`LoadingScreen` was not deleted**, only rewritten. Fifteen routes owned by
  five agents import it. Each should eventually grow its own skeleton.
- **No `useEvents()` on the home screen.** `fetchNextEvent()` is one document;
  the hook fetches upcoming and past as well, which the home screen does not
  render.
