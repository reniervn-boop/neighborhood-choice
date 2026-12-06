# HANDOFF — A3, City layer

Load-shedding, outage notices, and the City services hub for Sundowner Ext 7,
Randburg (Ward 134, City of Johannesburg).

---

## 1. What I built

### Files created (all within A3's ownership)

| File | What it is |
|---|---|
| `lib/types/city.ts` | All city types. `lib/types.ts` untouched, per contract rule 5. |
| `lib/data/cityConfig.ts` | Suburb, ESP block config, utility contacts, bin day, the "how to get it fixed" playbooks. **Every `TODO(client)` lives here.** |
| `lib/repositories/cityRepository.ts` | Firestore CRUD + live listener on `cityNotices`. |
| `lib/services/cityService.ts` | Orchestration, validation, the `OutageFeedAdapter` seam, plain-language problem text. |
| `lib/hooks/useCity.ts` | `useLoadShedding`, `useCityNotices`, `useNow`, `useCountdown`. |
| `app/api/city/espClient.ts` | **Server-only** EskomSePush client. Reads `ESKOMSEPUSH_API_KEY`. |
| `app/api/city/normalise.ts` | Pure ESP → view mapping. |
| `app/api/city/loadshedding/route.ts` | The resident-facing proxy. Public, heavily cached. |
| `app/api/city/areas/route.ts` | Committee block lookup. Signed-in only. |
| `components/city/CityStatusCard.tsx` | **A4's contract component.** Default export, no required props. |
| `components/city/LoadSheddingPanel.tsx` | Full load-shedding detail. |
| `components/city/CityNoticeList.tsx` | Outage notices as residents see them. |
| `components/city/UtilityContacts.tsx` | Tap-to-call / WhatsApp / email / portal. |
| `components/city/HowToGetItFixed.tsx` | The playbooks. |
| `components/city/RefuseCard.tsx` | Bin day. |
| `components/city/AreaLookupTool.tsx` | Committee tool to find the ESP block. |
| `components/city/cityFormat.ts` | SAST-explicit time formatting, severity tokens. |
| `components/committee/CityNoticeManager.tsx` | Posting form + list of what is up. |
| `app/city/page.tsx` | The City services hub. |

No files outside A3's list were touched. No new dependencies. `npx tsc --noEmit`
and `npx eslint` are clean for every file above.

### Verified working against the running dev server (port 3100)

- `/api/city/loadshedding` with no key returns `200 {"status":"problem","problem":"no-api-key", …}`
  and the UI renders "Load-shedding is not set up yet". **It never shows a stage or a time.**
- `/api/city/areas` unauthenticated returns `401`.
- `/city` renders server-side and in the browser with no console errors.
- The "ok" paths (power on with a next slot, and power off now) were driven through
  the real route and the real components with ESP's own documented example payload
  shapes, then the test hook was removed. Times, the countdown, today/tomorrow
  bucketing and the "happening now" marker all render correctly.

---

## 2. Environment variables

### `ESKOMSEPUSH_API_KEY` — **required for load-shedding** (server-side only)

Never prefix it with `NEXT_PUBLIC_`. It is read only in `app/api/city/espClient.ts`,
which is under `app/api/` so it can never be bundled into the browser. ESP's own
terms also forbid embedding the token in client-side code.

**How to get one** (verified 2026-12-06 from the live API spec at
`https://developer.sepush.co.za/business/3.1/openapi.json`):

1. Go to **https://eskomsepush.gumroad.com/l/api** — Personal and Professional
   tokens are issued automatically through Gumroad.
2. Gumroad shows a **licence key** after purchase. That value *is* the API token.
3. Put it in `.env.local` as `ESKOMSEPUSH_API_KEY=<the licence key>`.
4. Enterprise tokens go through **sales@esp.info** and are issued during account setup.
5. Each token is tied to one email address. ESP says tokens may be disabled for
   credential sharing — one token, one deployment.

**Quotas — verified, quoted from the spec:**

| Plan | Daily quota |
|---|---|
| Personal | 50 API credits/day |
| Professional | 200 API credits/day |
| Enterprise Tier 1 | 2,500/day |
| Enterprise Tier 2–4 | 10,000 / 25,000 / 50,000/day |

- Most endpoints cost **1 credit**. Daily quotas reset at **00:00 UTC**.
- `/schedule?test=current` and `?test=future` return sample data and **cost nothing** —
  useful for checking the plumbing without burning quota.
- Every response carries `x-ratelimit-limit`, `-remaining`, `-used`, `-reset`.
  The app reads `-remaining` and shows it to committee members on `/city`.

**Pricing: I did not verify the rand amounts.** The spec says current pricing is
shown on Gumroad at the link above. I did not open the checkout.

### ⚠️ LICENCE PROBLEM THE COMMITTEE MUST DECIDE ON — please read this

This is the one thing I would not ship without the committee seeing it first.

From **https://esp.info/license-agreement**, the *Additional Terms of Use for Free
Users* say a Free account agrees:

> - To only use our data for non-commercial use, and you don't share our data with
>   any third parties without our explicit written permission
> - To only use the data for your home residence, which we might verify is located
>   in a residential area, and for which we may ask you for proof of residence

And from **https://esp.info/business-api**:

> Customer-facing displays, public dashboards, redistribution or resale require
> written commercial approval from ESP.

**Showing ESP's schedule to every resident of the suburb is not "your home
residence", and it is sharing the data with third parties.** A free token does
not cover this app. Realistically the committee needs either a paid plan plus
**written commercial approval** (ask `sales@esp.info`, there is a pre-filled
enquiry link on the business-api page), or an explicit "yes, residents' association
use is fine" in writing from ESP.

I built the integration properly either way — it is one env var away from working
the moment the licensing is sorted. But the app should not go live showing ESP data
to residents on a free token.

### `ESKOMSEPUSH_STATUS_TTL_SECONDS` — optional (default `600`)
### `ESKOMSEPUSH_SCHEDULE_TTL_SECONDS` — optional (default `21600`)

These are a **quota budget**, not a preference. Calls per day = `86400 / ttl`.

- Defaults: status every 10 min (144/day) + schedule every 6 h (4/day) = **~148/day**,
  which fits **Professional (200/day)** with headroom.
- On a **Personal** token (50/day) set `ESKOMSEPUSH_STATUS_TTL_SECONDS=2400` and
  `ESKOMSEPUSH_SCHEDULE_TTL_SECONDS=43200` — about 38/day.
- Values below 60 are ignored and the default is kept, so a typo cannot empty the
  quota.

There is also a hard floor: when ESP reports 5 or fewer credits remaining, the app
stops calling and serves its cached copy. Without that, one bad loop takes the card
dark for the whole suburb until midnight UTC.

### Nothing else

No other env var was added. `.env.local.example` is not in A3's file list — **could
the integrator please add these three to it?** Suggested block:

```
# EskomSePush load-shedding (server-side only — never NEXT_PUBLIC_)
# Licence key from https://eskomsepush.gumroad.com/l/api
# See HANDOFF-A3.md for the licensing caveat before going live.
ESKOMSEPUSH_API_KEY=
# Optional cache TTLs in seconds. Defaults 600 / 21600 suit a 200/day plan.
# ESKOMSEPUSH_STATUS_TTL_SECONDS=600
# ESKOMSEPUSH_SCHEDULE_TTL_SECONDS=21600
```

---

## 3. `cityConfig.ts` — what the committee must fill in

All of it is in `lib/data/cityConfig.ts` with full instructions inline.

### `LOADSHEDDING.areaId` and `LOADSHEDDING.scheduleId` — **blank, blocks the feature**

Until `scheduleId` is set the app makes **no** API calls and says so honestly.

Easiest route: get the key, sign in as a committee member, open `/city`, scroll to
**"Find our load-shedding block"**, search `Sundowner`. It lists each match with its
municipality and its schedule ids, tap-to-copy. Pick the one whose municipality is
**City of Johannesburg** — there are same-named areas under other municipalities and
the wrong one gives you somebody else's times.

By hand instead:

```
curl -H "token: $ESKOMSEPUSH_API_KEY" \
  "https://developer.sepush.co.za/business/3.1/areas_search?text=Sundowner&lat=-26.0755556&lon=27.9372222"
curl -H "token: $ESKOMSEPUSH_API_KEY" \
  "https://developer.sepush.co.za/business/3.1/area?id=<AREA_ID>"
```

Area ids use underscores (`za_gt_jhb_…`); schedule ids use hyphens (`citypower-7`).
**Check one slot against the schedule the committee already circulates before
shipping it.** A wrong block is worse than no block.

### `LOADSHEDDING.municipalityKey` — blank on purpose

ESP's `/status` returns a map of authorities. The docs name only `eskom` (national)
and `capetown` for certain. Johannesburg's key, if it has one, is **not documented**,
so I did not guess it. With it blank the app uses the national stage.

The `/city` page shows committee members **every key ESP actually returned on that
call**. If one of them is clearly Johannesburg, put it here.

### `REFUSE.day` — `null`, not guessed

Bin day is not published per-street anywhere I could verify, and a wrong day means a
bin on the verge all weekend. Until it is set the card says "Not confirmed yet" and
offers a Phone / WhatsApp button for Pikitup.

To confirm: Pikitup on 0860 562 874 or WhatsApp 082 779 1361, or just note which
morning the truck comes and have two committee members agree.

### `JRA_DEPOT` — `null`

jra.org.za/contact-us lists depots by region. Region B is **Strydom Park, Malibongwe
Road — 011 699 5300**, which is the right side of town, but the page does not list
Sundowner by name, so I did not assert it. Phone Joburg Connect with a reference and
ask which depot has it, then fill it in.

### `WARD.councillor` (in `lib/data/wardConfig.ts`, A5's file — not edited)

Still placeholders. The City page renders the councillor row with an honest
"the committee has not captured the councillor's details yet" and no dead buttons.
It lights up automatically once A5's config is filled in.

---

## 4. ⚠️ The contacts-page duplicate number — and a second conflict

### The duplicate (asked about in the brief)

`app/contacts/page.tsx` lists both **Johannesburg Water** and **Joburg Roads Agency
(JRA)** as `0860 562 874`.

**It is probably not a copy/paste error.** `0860 562 874` is **Joburg Connect**, the
City of Johannesburg's single call centre. pikitup.co.za's own header carries it too
(`Call: 0860 562874 / 011 375 5555 / 010 055 5990`). It is one switchboard that
several entities sit behind, which is why it appears more than once.

It is still misleading to label it "the JRA number", so in `cityConfig.ts` I listed
it **once, as Joburg Connect**, described as "the City's one call centre — use it
when nobody else answers", with a note to pick the service from the menu. JRA and
Joburg Water each got their own distinct number instead (sources below). **I did not
change `app/contacts/page.tsx` — it is not A3's file.** Someone should decide whether
to relabel it there too.

### The second conflict — nobody asked, but it matters more

Two files in this repo give **different City Power fault numbers**:

- `app/contacts/page.tsx` → **011 490 7516**
- `lib/services/municipalityService.ts` → **011 490 7484** (comment: `(011) 490-7484`)

One of these is wrong and a resident will phone it with sparking cables. I used the
contacts-page number (**011 490 7516**) because the brief said to reuse those, and I
could not verify either against citypower.co.za (their contact page is
JavaScript-rendered and returned no numbers to a plain fetch). **Please have somebody
phone both and delete the dead one.**

### Where every number in `cityConfig.ts` came from

Each entry carries its source inline. Summary:

| Entity | Number used | Source |
|---|---|---|
| City Power | 011 490 7516 | `app/contacts/page.tsx` — **conflicts, see above** |
| Johannesburg Water | 011 688 1400, `fault@jwater.co.za` | `lib/services/municipalityService.ts` |
| JRA | 011 375 5555, `hotline@jra.org.za` | `app/contacts/page.tsx` + `municipalityService.ts` |
| Pikitup | 011 712 5000 | `app/contacts/page.tsx` |
| Pikitup WhatsApp | 082 779 1361 | **verified on pikitup.co.za, 2026-12-06** |
| Joburg Connect | 0860 562 874 | all three sources |

Portal URLs (citypower.mobi, the Joburg Water Forcelink portal, jra.org.za,
pikitup.co.za, eservices.joburg.org.za) each returned HTTP 200 on 2026-12-06.

**WhatsApp:** only Pikitup has a number I could verify. The others render **no**
WhatsApp button rather than a guessed one.

**Turnaround times:** every playbook's `expected` field is `null`. I could not verify
an official City service standard for any of these, and inventing one would set
residents up to quote a number at a call centre that has never heard of it. The UI
simply says nothing where there is nothing to say. If the committee has the real
SLAs, fill `expected` in.

---

## 5. Deliberate deviation: the cache is not in Firestore

The brief asked for the ESP responses to be cached in Firestore. **They are not, and
here is why.**

A route handler in this project cannot write to Firestore. There is no service-account
credential — `lib/server/verifyIdToken.ts` says so explicitly and works around it —
and the client SDK called from a route handler writes *unauthenticated*, so rules
reject it. Letting the browser write the cache instead would mean any signed-in
resident could poison the schedule, which is the exact failure mode ("a wrong
load-shedding time is worse than none") the whole feature is built to avoid.

So the quota protection is three server-side layers instead, in
`app/api/city/espClient.ts`:

1. **Module memory** — one serverless instance serving many residents.
2. **Next's Data Cache** (`fetch(…, { next: { revalidate } })`) — shared across
   instances and cold starts on Vercel.
3. **`Cache-Control: s-maxage` on the route response** — the CDN answers most
   residents without invoking the function at all.

Net effect is the same or better: a suburb-wide 06:00 rush costs roughly one upstream
call per TTL window, not one per resident. Plus the quota floor described above.

**If a service account ever lands**, adding Firestore as a fourth, durable layer is a
small change confined to `espClient.ts` — the `espGet` function already has the
cache-get / cache-put seams.

*Note added late:* A5 has since landed `lib/server/firestoreRest.ts`, which reaches
Firestore from the server over REST. It does not change the above — it works either
by passing the *caller's* ID token (there is no caller when a cache is being filled)
or by reading a world-readable document (a cache has to be *written*). Writing the
ESP cache that way would still need a rule permitting unauthenticated writes, which
is the tamper hole this avoids. Worth revisiting only alongside a real service
account.

---

## 6. Firestore

### Collection written: `cityNotices/{id}`

Contract shape, plus two fields A3 added:

```ts
{
  kind: 'loadshedding' | 'power' | 'water' | 'roads',
  title: string,
  body: string,
  severity: 'info' | 'warning' | 'critical',
  startsAt: number,          // epoch ms
  endsAt: number | null,     // epoch ms, null = "nobody said"
  source: string,            // "Joburg Water ref 12345"
  createdBy: string,         // uid
  createdAt: Timestamp,      // serverTimestamp()
  expiresAt: number,         // ← ADDED: epoch ms, hard auto-expiry
  feedId: string             // ← ADDED: 'committee' today
}
```

`expiresAt` is not optional. Staleness is this app's existing disease, so every
notice expires on its own; a document with no `expiresAt` is treated as **already
expired**, not as immortal. `feedId` is for the adapter seam (section 7).

No other collection is read or written. **No new Firestore index is needed** — reads
order by `createdAt desc` with a limit and drop expired ones in memory, matching
`alertRepository`'s existing pattern deliberately so nothing has to be deployed
before this works.

### → **A1: rules needed for `cityNotices`**

Suggested shape — read by any signed-in user, write by committee only:

```
match /cityNotices/{noticeId} {
  allow read: if isSignedIn();
  allow create: if isCommittee()
                && request.resource.data.createdBy == request.auth.uid
                && request.resource.data.expiresAt is number;
  allow update, delete: if isCommittee();
}
```

Please use whatever `isCommittee()` helper the rest of the file settled on. The
`expiresAt is number` check is the one I would most like kept — it is what stops a
notice becoming permanent.

---

## 7. What a real outage feed would need

`lib/services/cityService.ts` exports `OutageFeedAdapter` and `registerOutageFeed()`.
Today there is exactly one implementation, `committeeFeed`, reading Firestore. Nothing
above the service layer knows where a notice came from, so a real feed drops in
without touching any screen.

To add one:

1. Implement `OutageFeedAdapter`: `id`, `label`, `isAvailable()`, `pull(limit)`.
2. **`pull()` must never throw** — return `[]` and log. A feed that is down must not
   take the home screen down with it. `committeeFeed` shows the pattern (`withTimeout`
   + swallow).
3. If it needs a key, put the network call behind a new route under `app/api/city/`
   and model it on `espClient.ts`. Keys do not go in the browser.
4. `registerOutageFeed(myAdapter)` once at module load.
5. Set a real `expiresAt` on everything it produces. A feed that stops updating must
   not leave a six-month-old outage on the home screen.

**What such a feed does not exist yet.** I checked: there is no public, documented,
stable API for City Power or Johannesburg Water outages. There are pages that render
some of it. Scraping them would work for a while and then quietly start lying, and
"the water is back at 18:00" being quietly wrong is worse than saying nothing — so I
did not build one and I would push back on anyone who wants to.

Realistic candidates, roughly in order of how likely they are to survive contact with
reality:

- **ESP's own `/business/3.1/reports` and `/reports_nearby`** — community outage
  reports for an area, which is real signal about whether a street is actually off.
  Costs 2 and 5 credits per call respectively, so it needs a bigger plan, and showing
  it to residents needs the same written commercial approval as section 2. This is the
  closest thing to a drop-in.
- A **City Power or Joburg Water webhook or email feed**, if the councillor can get
  the committee onto a notification list — parse the email, post a notice.
- The **committee's own WhatsApp group**, piped in through a bot.

Until then, the committee *is* the feed, and the posting form is built so that takes
about forty seconds.

---

## 8. Requests of other agents

### → A4 (home screen)
`components/city/CityStatusCard.tsx` is ready, exactly to contract:
```tsx
import CityStatusCard from '@/components/city/CityStatusCard';
…
<CityStatusCard />
```
Default export, no required props. Optional `className` (for your grid) and
`showNotice` (set `false` to hide the outage strip in a tight slot). It renders a dark
brand-black card — it expects to sit on the paper background and is designed to be the
first thing below the header. It handles its own loading, its own honest empty state,
and links to `/city`. It will never hang on a spinner.

It uses only existing `--sx-*` tokens from `app/globals.css`; no new hex values. If
your `@theme` pass renames any token, the card uses: `--sx-black`, `--sx-red-dark`,
`--on-brand`, `--on-brand-muted`, `--shadow-brand`, `--text-*` sizes, the three
`--sx-alert-*` pairs, and `--tracking-eyebrow`.

Also: `/city` wants a nav entry. There is no "City" item in `BottomNav`/`DesktopNav`.
Your call where it goes — I would argue it earns a primary slot, since it is the one
screen with a daily reason to open the app.

### → Integrator (`app/committee/page.tsx`, which nobody owns)
Please add a tab:
```tsx
{ id: 'city', label: 'City notices', icon: '💧' },
…
{tab === 'city' && <CityNoticeManager />}
```
`import CityNoticeManager from '@/components/committee/CityNoticeManager';`

It needs **no props** (it reads `useAuth` itself), but accepts an optional
`authorId` if you would rather pass `user.uid` for consistency with the other
managers.

### → Integrator (`.env.local.example`)
See the block in section 2.

### → A1
The `cityNotices` rules in section 6.

### → A2
I call `notifyTopic('city', { title, body, url: '/city' })` from
`cityService.postCityNotice`. Wrapped in try/catch on my side as well, so a failed
push never makes the committee think the notice did not post. Nothing else needed.

---

## 9. Deliberately left out

- **A Joburg-specific municipal stage key.** Not documented, not guessed. The app
  surfaces the real keys to committee members so it can be filled in from evidence.
- **Deriving "off now" from ESP's raw `schedule.days` pattern.** Only ESP's `events`
  list drives "off now", "next slot", "today" and "tomorrow", because ESP documents
  that list as already having the current stage applied. Working out which stages are
  cumulative from the raw pattern would be a guess, and a guess there tells somebody
  their power is on when it is not. The raw pattern is shown separately as a
  reference table, labelled with ESP's own stage names, clearly marked as "what
  actually applies depends on the stage announced on the day". See the comment at the
  top of `app/api/city/normalise.ts`.
- **A `load_reduction` schedule.** An area can have one (`area.schedules[].type`).
  The config holds a single schedule id, so load reduction is not shown. Worth adding
  once a real block is configured and we can see whether this one has it.
- **Any official City turnaround time.** `expected: null` everywhere — see section 4.
- **Editing a posted notice in place.** `correctCityNotice()` exists in the service
  and the repository supports it; the committee UI only offers "take it down" and
  "delete". Take-down plus repost is two taps and cannot half-apply, which felt like
  the right first version.
- **Changing `app/contacts/page.tsx`.** Not A3's file. See section 4.
