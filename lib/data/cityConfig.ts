// ─── City layer configuration ─────────────────────────────────────────────────
// Sundowner Extension 7, Randburg — Ward 134, City of Johannesburg.
//
// Everything in this file is either verified or clearly marked TODO(client).
// Nothing here may be a plausible-looking guess: a wrong load-shedding block or
// a wrong fault number costs a resident an evening, and costs the app their
// trust the first time it is wrong.

import type { FixItPlaybook, UtilityContact } from '@/lib/types/city';

// ═══════════════════════════════════════════════════════════════════════════
// The suburb
// ═══════════════════════════════════════════════════════════════════════════

export const SUBURB = {
  name: 'Sundowner Ext 7',
  fullName: 'Sundowner Extension 7, Randburg',
  city: 'Johannesburg',
  municipality: 'City of Johannesburg',
  province: 'Gauteng',
  ward: 134,
  /**
   * Suburb centre. Same values the Halloween map already defaults to
   * (components/halloween/MapView.tsx), so there is one notion of "here".
   * Used only to pre-fill the ESP area lookup — never shown to residents.
   */
  centre: { lat: -26.0755556, lon: 27.9372222 },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// Load-shedding — EskomSePush (ESP) Business API
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ═══ TODO(client) — FILL THESE IN BEFORE LOAD-SHEDDING WILL SHOW ANYTHING ═══
 *
 * Until `scheduleId` is set, the card and the City page say so honestly and no
 * API calls are made. They never invent a schedule.
 *
 * HOW TO FIND SUNDOWNER EXT 7's BLOCK
 *
 * 1. Get an ESP API token first (see HANDOFF-A3.md) and put it in
 *    `.env.local` as `ESKOMSEPUSH_API_KEY`.
 *
 * 2. Sign in to the app as a committee member and open
 *    `/city` → "Find our block" (the lookup tool at the bottom of the page).
 *    Search "Sundowner". It calls ESP's area search for you and shows each
 *    match's area id, municipality, and the schedule ids attached to it.
 *
 *    Equivalent by hand, if you would rather use a terminal:
 *      curl -H "token: $ESKOMSEPUSH_API_KEY" \
 *        "https://developer.sepush.co.za/business/3.1/areas_search?text=Sundowner&lat=-26.0755556&lon=27.9372222"
 *      curl -H "token: $ESKOMSEPUSH_API_KEY" \
 *        "https://developer.sepush.co.za/business/3.1/area?id=<THE_AREA_ID>"
 *
 * 3. Pick the match whose `municipality` is "City of Johannesburg" — there are
 *    same-named areas under other municipalities and picking the wrong one
 *    gives you somebody else's times.
 *
 * 4. Copy its `id` into `areaId` below (underscores, e.g.
 *    `za_gt_jhb_sundowner_xxxx`) and the `loadshedding` schedule's `id` into
 *    `scheduleId` (hyphens, e.g. `citypower-7`).
 *
 * 5. CHECK IT. Compare one slot against the City Power schedule the committee
 *    already circulates, or against the EskomSePush app on a phone in the
 *    suburb. If they disagree, you have the wrong block — do not ship it.
 *
 * WHY TWO IDS: ESP separated areas from schedules in API 3.1. The area id
 * tells you where you are; the schedule id is what actually has the times on
 * it. Storing the schedule id means the app needs two cheap calls at runtime
 * (`/status` + `/schedule`) instead of three.
 */
export const LOADSHEDDING = {
  /**
   * ESP area id, underscores.
   *
   * Resolved 2026-12-06 against the live API. `areas_search?text=Sundowner`
   * returns two City of Johannesburg matches, and the choice between them is
   * not a coin toss:
   *
   *   za_gt_jhb_sundowner_iq47     "Sundowner"      3 schedules
   *                                   jhbcitypower3-6, -10, -11
   *   za_gt_jhb_sundownerext_9br6  "Sundowner Ext"  1 schedule
   *                                   jhbcitypower3-6 (auto_enabled)
   *
   * "Sundowner Ext" is both the name match for Sundowner Ext 7 and the
   * unambiguous one — a single auto-enabled schedule, so there is no guess
   * about which of three blocks a resident is in.
   */
  areaId: 'za_gt_jhb_sundownerext_9br6',

  /**
   * ESP schedule id for this block, hyphens.
   *
   * `schedule?id=jhbcitypower3-6` returns `name: "JHB City Power Block 6"`,
   * seven days of slots, eight stages per day. Verified 2026-12-06.
   *
   * ⚠️ STILL NEEDS A HUMAN CHECK IN THE SUBURB. This says ESP believes
   * Sundowner Ext sits on City Power Block 6. Nobody has yet compared one of
   * its slots against the City Power schedule the committee circulates, or
   * against the EskomSePush phone app standing in Sundowner Ext 7. Until
   * somebody does, treat the times as ESP's claim rather than as confirmed —
   * and if they disagree, the block is wrong and this must change, because
   * showing a neighbour the wrong block's times is worse than showing none.
   */
  scheduleId: 'jhbcitypower3-6',

  /**
   * Optional municipal override key on ESP's `/status` response.
   *
   * RESOLVED 2026-12-06 — deliberately left empty, and this is now a finding
   * rather than a TODO. The live `/status` response contains exactly two keys:
   *
   *   { "capetown": {...}, "eskom": {...} }
   *
   * There is no Johannesburg key. ESP publishes a municipal stage only for
   * Cape Town, so Johannesburg's stage *is* the national Eskom stage and the
   * app is right to use it. Do not invent a key here: an unmatched key makes
   * the card fall back silently, and a wrong one would report somebody else's
   * stage as ours.
   */
  municipalityKey: '',

  /**
   * Human label for the block, shown to residents.
   *
   * ESP calls it "JHB City Power Block 6". Dropping the "JHB" because every
   * reader of this app is in Johannesburg and the prefix only adds noise.
   */
  blockLabel: 'City Power Block 6',
} as const;

/** True once the committee has actually configured a block. */
export function isLoadSheddingConfigured(): boolean {
  return LOADSHEDDING.scheduleId.trim().length > 0;
}

// ─── ESP API constants (verified against the live OpenAPI spec) ──────────────

/**
 * Base URL for ESP Business API 3.1.
 *
 * Verified 2026-12-06 from https://developer.sepush.co.za/business/3.1/openapi.json
 * (paths are `/business/3.1/...`, auth is an apiKey in the `token` header).
 * API 2.0 is marked DEPRECATED; 3.1 is marked BETA.
 */
export const ESP_BASE_URL = 'https://developer.sepush.co.za/business/3.1';

/** ESP sends the licence key in this header. Not `Authorization`. */
export const ESP_TOKEN_HEADER = 'token';

/**
 * How long the app may serve a cached copy before calling ESP again.
 *
 * THIS IS A QUOTA BUDGET, NOT A PREFERENCE. ESP charges API credits per call
 * and the plans (verified from the spec, 2026-12-06) are:
 *
 *   Personal       50 credits/day   (personal use only — see HANDOFF-A3.md)
 *   Professional  200 credits/day
 *   Enterprise    2 500+/day
 *
 * Most calls cost 1 credit. Calls per day = 86400 / ttl.
 *
 *   status  @ 600s  →  144/day
 *   schedule@21600s →    4/day
 *                      ─────────
 *                      148/day   ← fits Professional (200) with headroom
 *
 * On a Personal token (50/day) raise `statusSeconds` to at least 2400 (36/day)
 * and `scheduleSeconds` to 43200 (2/day) — 38/day total. Override without
 * touching this file via `ESKOMSEPUSH_STATUS_TTL_SECONDS` and
 * `ESKOMSEPUSH_SCHEDULE_TTL_SECONDS`.
 *
 * The asymmetry is deliberate: the national stage changes a few times a day at
 * most, and a block's schedule almost never changes.
 */
/**
 * EskomSePush community outage reports.
 *
 * ── Why this exists ─────────────────────────────────────────────────────────
 * Until now the app could not answer "is the water off?" at all. Water
 * outages appeared only when a committee member happened to post a notice,
 * which is hours after the street already knows. ESP's `/reports` endpoint is
 * crowd-sourced — neighbours in this area pressing "water is off" in their own
 * app — and it covers `water`, `electricity` and `internet`.
 *
 * ── The credit maths, which is the whole design constraint ──────────────────
 * `/reports` costs **2 credits a call**, against a 50-a-day licence. The daily
 * budget therefore has to be shared:
 *
 *   schedule       6h TTL    4 calls    4 credits
 *   status        90m TTL   16 calls   16 credits
 *   water reports  2h TTL   12 calls   24 credits
 *   ─────────────────────────────────────────────
 *   total                              44 of 50
 *
 * That leaves six credits of headroom and `quotaFloor` as the backstop. It is
 * also why only ONE category is polled by default. Electricity is already
 * answered by the load-shedding schedule, and `reports_nearby` — which would
 * cover neighbouring suburbs — costs 5 credits a call and is out of reach
 * entirely on this plan.
 *
 * On a larger ESP plan, add categories here and drop the TTL.
 */
/**
 * Johannesburg Water's official notices, read from their WordPress feed.
 *
 * ── Which feed, and why it is not the obvious one ───────────────────────────
 * The URL everybody reaches for is the interruptions category:
 *
 *   /blog/category/interruptions/feed/   newest item 19 April 2023
 *   /category/interruptions/feed/        zero items
 *   /feed/                               current — this is the live one
 *
 * The interruptions category was abandoned nearly four years ago. Ingesting it
 * would have produced a water tracker permanently displaying 2023 notices,
 * which is the same quiet-staleness failure the network card's 48-hour rule
 * exists to prevent. Verified against the live site on 2026-12-06.
 *
 * ── What this source is and is not ──────────────────────────────────────────
 * It is authoritative: planned Rand Water shutdowns, restriction levels,
 * customer notices, the daily "System Updates" bulletin. It is NOT real time —
 * posts arrive on their schedule, not when a pipe bursts. Live "is the water
 * off right now" comes from ESP_REPORTS above, which is neighbours reporting
 * in the last half hour. The two answer different questions and the card shows
 * both separately.
 */
export const WATER_NOTICES = {
  feedUrl: 'https://www.johannesburgwater.co.za/feed/',
  siteUrl: 'https://www.johannesburgwater.co.za/',
  /** Their posts are bulletins, not bursts; an hour is plenty. */
  ttlSeconds: 3600,
  /** Most notices to carry. The feed itself only returns ten. */
  maxItems: 8,
  /**
   * Names that mean "this concerns us".
   *
   * Deliberately wider than Sundowner Ext 7: Johannesburg Water writes at
   * reservoir and region level, and a notice naming Randburg or the Northern
   * suburbs affects this street without ever saying "Sundowner". Matching is
   * case-insensitive substring on the title and body.
   */
  localTerms: [
    'sundowner',
    'randburg',
    'ward 134',
    'northern',
    'north west',
    'north-west',
    'honeydew',
    'ferndale',
    'bromhof',
    'olivedale',
    'northgate',
    'blackheath',
    'linden',
    'cresta',
    'northcliff',
  ],
  /**
   * Terms that mean the notice is about everybody, including us — a city-wide
   * restriction level or a Rand Water shutdown is relevant whether or not it
   * names this suburb.
   */
  cityWideTerms: [
    'city of johannesburg',
    'citywide',
    'city-wide',
    'all areas',
    'rand water',
    'water restrictions',
    'level 1',
    'level 2',
    'level 3',
  ],
} as const;

export const ESP_REPORTS = {
  /** Categories to poll. Each one costs 2 credits per refresh. */
  categories: ['water'] as const,
  /**
   * Two hours. See the ESP_CACHE budget below before lowering this: at 2
   * credits a call this one endpoint is 24 of the 50 daily credits.
   *
   * Override with `ESKOMSEPUSH_REPORTS_TTL_SECONDS` rather than editing here,
   * so the licence can change without a deploy. Raising it to 14400 is the
   * single cheapest way to buy quota headroom back.
   */
  ttlSeconds: 7200,
  /**
   * ESP buckets reports per half hour. Anything older than this is history
   * rather than "right now", and is used only for the trend line.
   */
  currentWindowMs: 90 * 60 * 1000,
} as const;

export type EspReportCategory = (typeof ESP_REPORTS.categories)[number] | 'electricity' | 'internet';

export const ESP_CACHE = {
  /**
   * How long a stage reading is reused before ESP is asked again.
   *
   * 90 minutes, and the number is set by the licence rather than by taste.
   * The live `x-ratelimit-limit` header on this association's key reads **50
   * credits a day**, resetting at midnight UTC. Work the budget backwards:
   *
   *   schedule    4/day   (6h TTL, below)
   *   status     16/day   (90min TTL — 86400 / 5400)
   *   water      12/day   (2h TTL, 2 credits each — see ESP_REPORTS)
   *   ──────────────────
   *   total      44/day,  leaving 6 of the 50-a-day licence as headroom
   *
   * This was 45 minutes until community water reports were added. Those cost
   * 2 credits a call and had to be funded from somewhere; the stage number is
   * the cheapest thing to let age, since it has read 0 nationally since May
   * 2025 and the times a resident plans around come from the schedule.
   *
   * This was 600 seconds, which is 144 status calls a day — nearly three
   * times the whole allowance. It would not have failed loudly: `quotaFloor`
   * below would have stopped the calls around 45 credits and served the last
   * saved copy, so the card would simply have frozen part-way through every
   * afternoon and quietly shown stale times until midnight UTC.
   *
   * The cost of 45 minutes is that the stage number can lag by that much.
   * That is the right thing to trade: the *times* come from the schedule,
   * which is cached for six hours anyway and is what a resident actually
   * plans around, and a stage that lags beats a card that stops.
   *
   * On a larger ESP plan, lower this with `ESKOMSEPUSH_STATUS_TTL_SECONDS`
   * rather than editing here — the override exists so the licence can change
   * without a deploy.
   */
  statusSeconds: 5400,
  scheduleSeconds: 21600,
  /**
   * Stop calling ESP when this few credits are left, and serve the cached copy
   * instead. Without a floor, a bug in a loop burns the whole day's quota and
   * the card goes dark for everyone until midnight UTC.
   */
  quotaFloor: 5,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// Refuse collection
// ═══════════════════════════════════════════════════════════════════════════

/**
 * TODO(client) — set `day` to the weekday Pikitup collects in Sundowner Ext 7.
 *
 * Not filled in here because it is not published per-street anywhere we can
 * verify, and a wrong bin day means a bin standing out all weekend. Until it is
 * set, the City page says it has not been confirmed and points at Pikitup.
 *
 * How to confirm: ask Pikitup on 0860 562 874 or WhatsApp 082 779 1361 for the
 * Sundowner Ext 7 collection day, or simply note which morning the truck comes
 * and have two committee members agree before putting it here.
 *
 * 0 = Sunday … 6 = Saturday, matching `Date.prototype.getDay()`.
 */
export const REFUSE: {
  day: 0 | 1 | 2 | 3 | 4 | 5 | 6 | null;
  /** Anything else residents should know, e.g. "bins out by 06:00". */
  note: string;
} = {
  day: null,
  note: 'Bins out the night before — the truck can come early.',
};

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** "Thursday", or null when the committee has not confirmed the day. */
export function refuseDayName(): string | null {
  return REFUSE.day === null ? null : WEEKDAY_NAMES[REFUSE.day];
}

// ═══════════════════════════════════════════════════════════════════════════
// Who to phone
// ═══════════════════════════════════════════════════════════════════════════
//
// SOURCES — nothing below is invented:
//   (a) app/contacts/page.tsx          — already live in the app
//   (b) lib/services/municipalityService.ts — already used to submit faults
//   (c) verified from the entity's own site on 2026-12-06 (marked inline)
//   (d) the committee's circulated "IMPORTANT CITY OF JOBURG CONTACTS"
//       sheet, supplied by Renier on 2026-12-06. Where (d) disagreed with a
//       number already here, (d) wins and the old value is named in a
//       comment so the change is reviewable rather than silent.
//
// 0860 562 874 is Joburg Connect, the City of Johannesburg's single call
// centre. It is listed on pikitup.co.za alongside 011 375 5555, which is why
// the same number appears against several entities — it is one switchboard, not
// a per-entity line. It is listed once here, as Joburg Connect, rather than
// repeated under every entity as if each had its own number.
//
// The City Power number conflict A3 flagged is now resolved: City Power's own
// public channels give 011 490 7484 for logging faults, plus the toll-free
// 0800 202 925. The 011 490 7516 that was in app/contacts/page.tsx appears on
// no official City Power channel and has been removed from the app.
// (0800 003 156 is a separate line for following up a fault already logged,
// 06h00-18h00 daily, and is deliberately not listed as a reporting number.)

export const UTILITIES: UtilityContact[] = [
  {
    id: 'city-power',
    name: 'City Power',
    handles: 'Power off, sparking poles, meter problems, street lights',
    phone: '011 490 7484', // (c) + (d)
    phoneNote:
      'Have your meter or account number ready — they ask first. Ask for a reference before you hang up.',
    extraNumbers: [
      { label: 'Joburg Connect (alternative)', phone: '0860 562 874' },
      // Deliberately listed, unlike before. The old comment called this
      // "not a reporting number" and left it out entirely, so a resident
      // whose fault had gone quiet had nowhere to escalate to.
      { label: 'Escalation — a fault already logged', phone: '0800 003 156' },
    ],
    whatsapp: null,
    email: null,
    portalUrl: 'https://citypower.mobi/login', // verified 200 on 2026-12-06
    portalLabel: 'Log a fault on citypower.mobi',
    xHandle: '@CityPowerJhb', // (d)
    icon: '⚡',
  },
  {
    id: 'joburg-water',
    name: 'Johannesburg Water',
    handles: 'No water, burst pipes, leaking meters, sewer overflows',
    phone: '011 688 1699', // (d) — replaces 011 688 1400, see note below
    phoneNote:
      'A sewer overflow is an emergency — say so in the first sentence.',
    extraNumbers: [{ label: 'Joburg Connect (alternative)', phone: '0860 562 874' }],
    sms: '45201', // (d)
    whatsapp: null,
    email: 'fault@jwater.co.za', // (b) + (d)
    // The committee's sheet gives jwfaultlogging.jwater.co.za. That host is a
    // CNAME for za2.forcelink.net — the same Forcelink system this already
    // points at — but it fails the TLS handshake outright (checked
    // 2026-12-06), so it cannot be opened over https. The working entrance to
    // the same system is kept instead.
    portalUrl: 'https://customer.forcelink.net/joburg_water/login',
    portalLabel: 'Log a fault on the Joburg Water portal',
    xHandle: '@jhbwater', // (d)
    icon: '💧',
  },
  {
    id: 'jra',
    name: 'Joburg Roads Agency (JRA)',
    handles: 'Potholes, traffic lights out, missing signs, blocked storm drains',
    phone: '0800 562 874', // (d) — toll-free, listed first for that reason
    phoneNote: 'Toll-free. Or use Joburg Connect below and ask for roads.',
    extraNumbers: [{ label: 'Joburg Connect', phone: '011 375 5555' }],
    whatsapp: null,
    email: 'hotline@jra.org.za', // (b) + (d)
    extraEmails: [{ label: 'Joburg Connect', email: 'joburgconnect@joburg.org.za' }],
    portalUrl: 'https://www.jra.org.za/', // verified 200
    portalLabel: 'JRA website and depot list',
    xHandle: '@myjra', // (d)
    icon: '🛣️',
  },
  {
    id: 'traffic-signals',
    name: 'Traffic signals (provincial roads)',
    handles:
      'Traffic lights on a provincial road. Lights on a City road are JRA — if you are not sure, report to both',
    phone: null,
    whatsapp: null,
    email: 'TrafficSignals@gauteng.gov.za', // (d)
    portalUrl: null,
    icon: '🚦',
  },
  {
    id: 'pikitup',
    name: 'Pikitup',
    handles: 'Bins not collected, illegal dumping, skips, damaged or stolen bins',
    phone: '010 055 5990', // (d) — replaces 011 712 5000, which is on no current sheet
    extraNumbers: [
      { label: 'Call centre (alternative)', phone: '011 375 5555' },
      { label: 'Illegal dumping hotline', phone: '080 0873 343' },
      { label: 'Replace a damaged or stolen bin', phone: '087 357 1068' },
    ],
    // The 082 779 1361 that used to sit here is JMPD's illegal-dumping
    // WhatsApp, not Pikitup's — see the JMPD entry below. Pikitup publishes
    // no WhatsApp number on the committee's sheet, so this is null rather
    // than a number that reaches the wrong department.
    whatsapp: null,
    email: 'info@pikitup.co.za', // (d)
    portalUrl: 'https://pikitup.co.za/', // verified 200
    portalLabel: 'Pikitup website',
    xHandle: '@CleanerJoburg', // (d)
    hours: 'Monday to Friday, 08h00–16h30',
    icon: '♻️',
  },
  {
    id: 'jmpd',
    name: 'JMPD',
    handles: 'By-law enforcement, illegal dumping caught in the act, traffic policing',
    phone: '011 375 5911', // (d)
    whatsapp: '27827791361', // (d) — 082 779 1361, JMPD's illegal-dumping line
    whatsappNote: 'Illegal dumping — send the address and a photo.',
    email: null,
    portalUrl: null,
    icon: '🚓',
  },
  {
    id: 'city-parks',
    name: 'Joburg City Parks and Zoo',
    handles: 'Trees down or overhanging, parks, verges, cemeteries',
    phone: '011 375 5555', // (d)
    extraNumbers: [{ label: 'Joburg Connect — choose option 0', phone: '0860 562 874' }],
    whatsapp: '27828030748', // (d) — 082 803 0748
    whatsappNote: 'Send the address and a photo.',
    email: 'trees@jhbcityparks.com', // (d)
    extraEmails: [{ label: 'Joburg Connect', email: 'joburgconnect@joburg.org.za' }],
    portalUrl: null,
    xHandle: '@JoburgParksZoo', // (d)
    icon: '🌳',
  },
  {
    id: 'joburg-connect',
    name: 'Joburg Connect',
    handles: "The City's one call centre — use it when nobody else answers",
    phone: '0860 562 874', // (a) + (b) + (c) + (d)
    phoneNote:
      'Choose the service you need from the menu. Ask for a reference number before you hang up.',
    extraNumbers: [{ label: 'Alternative', phone: '011 375 5555' }],
    whatsapp: null,
    email: 'joburgconnect@joburg.org.za', // (d)
    portalUrl: 'https://eservices.joburg.org.za/', // verified 200
    portalLabel: 'Joburg e-Services',
    icon: '🏙️',
  },
  {
    id: 'billing',
    name: 'City of Joburg billing',
    handles: 'Account queries, wrong readings, disputed amounts',
    phone: '0860 562 874', // (d)
    phoneNote: 'Choose option 1 for billing.',
    whatsapp: null,
    email: 'regionFrevenue@joburg.org.za', // (d) — Region F covers this suburb
    portalUrl: 'https://eservices.joburg.org.za/',
    portalLabel: 'Joburg e-Services',
    walkIn: 'Thuso House Customer Service Centre, 61 Jorrison Street, Braamfontein',
    icon: '🧾',
  },
];

/**
 * TODO(client) — the JRA depot that covers the Randburg side.
 *
 * jra.org.za/contact-us lists depots by region (Region B is Strydom Park, on
 * Malibongwe Road, which is the right side of town) but the page does not list
 * Sundowner by name, so the depot is not asserted here. Phone Joburg Connect,
 * give them your reference, and ask which depot it went to — then fill it in.
 */
export const JRA_DEPOT: { name: string; phone: string } | null = null;

// ═══════════════════════════════════════════════════════════════════════════
// How to actually get this fixed
// ═══════════════════════════════════════════════════════════════════════════
//
// Written from the process, not from an invented service standard. Where the
// City's official turnaround time could not be verified, `expected` is null and
// the UI says nothing rather than making a promise on the City's behalf.

export const FIX_IT_PLAYBOOKS: FixItPlaybook[] = [
  {
    id: 'power-off',
    title: 'Power is off and it is not load-shedding',
    icon: '⚡',
    expected: null,
    steps: [
      {
        heading: 'Check it is not just your house',
        body:
          'Look at your trip switch and at your neighbours. If their lights are on, it is your side of the meter and City Power will not come out.',
      },
      {
        heading: 'Check the load-shedding card first',
        body:
          'If the app says the block is off, it is off on schedule. Phoning does not bring it back sooner.',
      },
      {
        heading: 'Phone City Power and get a reference',
        body:
          'Give the street and the nearest pole or meter number. Do not put the phone down without a reference number — without one there is no record that you phoned.',
      },
      {
        heading: 'Log it on the app as well',
        body:
          'Report it under Faults so the committee can see how many houses are affected. Several reports with the same reference get taken more seriously than one.',
      },
      {
        heading: 'Nothing after a day',
        body:
          'Phone back, quote the reference, and ask for it to be escalated and for the depot name. Then tell the committee — they take the reference to the ward councillor.',
      },
    ],
  },
  {
    id: 'no-water',
    title: 'No water, or water running down the street',
    icon: '💧',
    expected: null,
    steps: [
      {
        heading: 'Look for a committee notice first',
        body:
          'Planned work and known bursts are posted on the home screen. If there is a notice, the reference and the time it is expected back are already on it.',
      },
      {
        heading: 'Phone Johannesburg Water',
        body:
          'Say whether it is no water or a burst, and give the street and the nearest house number. A burst that is flooding the road is an emergency — use that word.',
      },
      {
        heading: 'Write the reference down',
        body:
          'Everything after this depends on it. Send it to the committee so one person can chase on behalf of the whole street.',
      },
      {
        heading: 'Sewer overflow is different',
        body:
          'Standing sewage is a health matter. Say "sewer overflow" and that there are children in the street, and ask for it to be logged as an emergency.',
      },
      {
        heading: 'Still nothing',
        body:
          'Phone Joburg Connect, quote the reference, and ask them to escalate. Then give the reference to the committee for the councillor.',
      },
    ],
  },
  {
    id: 'pothole',
    title: 'Pothole, dead traffic light or blocked drain',
    icon: '🛣️',
    expected: null,
    steps: [
      {
        heading: 'Report it in the app with a photo and a pin',
        body:
          'A photo with a GPS pin is the one thing that stops "we could not find it". Use Report a fault — the app sends it to the JRA for you.',
      },
      {
        heading: 'A dead traffic light is urgent',
        body:
          'Say it is a traffic signal and name both roads at the intersection. Signals are handled separately from potholes and move faster.',
      },
      {
        heading: 'Get the reference',
        body:
          'If you phone instead of using the app, ask for the reference and send it to the committee.',
      },
      {
        heading: 'Nothing after a week',
        body:
          'Quote the reference to Joburg Connect and ask which depot has it. The committee escalates to the ward councillor with the reference and the photo.',
      },
    ],
  },
  {
    id: 'refuse',
    title: 'Bin not collected, or dumping on the verge',
    icon: '♻️',
    expected: null,
    steps: [
      {
        heading: 'Leave the bin out',
        body:
          'Pikitup sometimes comes back the same day. Taking it in means the next truck has nothing to collect and the record says you were not out.',
      },
      {
        heading: 'Report it the same day',
        body:
          'Phone Pikitup or send a WhatsApp with a photo. A missed collection reported two days later usually goes nowhere.',
      },
      {
        heading: 'Dumping: photograph it before it grows',
        body:
          'A photo with the date is what gets a skip sent. Report the spot, not just the street — "the verge at the corner" is enough.',
      },
      {
        heading: 'It keeps happening',
        body:
          'Tell the committee. A street with a pattern of missed collections is a different conversation with the depot than one house phoning each week.',
      },
    ],
  },
  {
    id: 'nobody-answers',
    title: 'Nobody is answering, or nothing is happening',
    icon: '📣',
    expected: null,
    steps: [
      {
        heading: 'Reference number, every time',
        body:
          'Nothing can be chased without one. If you were not given a reference, the call did not create a job — phone again and ask for it specifically.',
      },
      {
        heading: 'Ask for the depot',
        body:
          'Every fault sits with a regional depot. Once you know which one has yours, the committee can phone it directly instead of going through the call centre again.',
      },
      {
        heading: 'Put it on the app',
        body:
          'One resident phoning is a complaint. Fifteen reports with references is a pattern, and the committee can take the pattern to the ward councillor.',
      },
      {
        heading: 'Then the councillor',
        body:
          `The Ward ${SUBURB.ward} councillor can push a reference that has gone cold. Go through the committee so it arrives as one list rather than fifteen separate messages.`,
      },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// Notice defaults
// ═══════════════════════════════════════════════════════════════════════════

/** How long a notice stays up after it ends, unless the committee says otherwise. */
export const NOTICE_KEEP_FOR_HOURS = 6;

/** Hard ceiling on a notice's life, so an open-ended one still expires. */
export const NOTICE_MAX_HOURS = 24 * 14;

/** Plain-language labels for notice kinds — no jargon in the UI. */
export const NOTICE_KIND_LABELS: Record<string, string> = {
  loadshedding: 'Load-shedding',
  power: 'Power',
  water: 'Water',
  roads: 'Roads',
};

export const NOTICE_KIND_ICONS: Record<string, string> = {
  loadshedding: '🔌',
  power: '⚡',
  water: '💧',
  roads: '🛣️',
};

// ─── Internet / network status pages ────────────────────────────────────────

/**
 * Which ISPs' status pages the City screen reads.
 *
 * Atomic publishes an Instatus v3 feed, which is a documented public format
 * with no key and no quota — two endpoints, `summary.json` for incidents and
 * `components.json` for the per-component health. Several other South African
 * ISPs publish the same format, so this is a list rather than one hardcoded
 * provider: adding a neighbour's ISP is a config entry, not code.
 *
 * `supportMatchers` is the important field. Instatus has no notion of "this
 * component is the help desk rather than the network", so without it the card
 * would tell residents their internet is down whenever the ISP's live chat is
 * having a bad day — which is exactly what Atomic's page said on the day this
 * was written. Match on the component's own name or its parent group's name,
 * lower-cased, substring.
 */
/**
 * How a provider's status is published. One adapter per value.
 *
 *  instatus    Instatus v3  — /v3/summary.json + /v3/components.json
 *  statuspage  Atlassian v2 — /api/v2/summary.json (everything in one call)
 *  aws-rss     An RSS feed of service events, no component list at all
 */
export type NetworkProviderKind = 'instatus' | 'statuspage' | 'aws-rss';

/**
 * Who the provider's status actually answers for.
 *
 *  line      The path to this house. Drives the headline and the chain.
 *  internet  Services the apps on your phone depend on. These do NOT mean
 *            your line is down — but when Cloudflare is having a bad day,
 *            half the web breaks and people reasonably conclude their fibre
 *            is broken. Showing them separately is what prevents an hour of
 *            rebooting a router that was never the problem.
 */
export type NetworkAudience = 'line' | 'internet';

export interface NetworkProviderConfig {
  id: string;
  name: string;
  kind: NetworkProviderKind;
  audience: NetworkAudience;
  /** One line saying what this provider covers, shown under its name. */
  covers: string;
  /** Primary feed. Instatus: summary.json. Statuspage: summary.json. AWS: the RSS. */
  summaryUrl: string;
  /** Instatus only — its components live at a second URL. */
  componentsUrl?: string;
  /** Where to send somebody who wants the provider's own page. */
  statusPageUrl: string;
  /** Lower-cased substrings marking a component as help desk, not network. */
  supportMatchers?: readonly string[];
  /**
   * Substrings marking the last-mile fibre network (the FNO), as opposed to
   * the ISP's own core. This is the link a resident's line physically sits on,
   * and the one whose indicator lights step 6 of the troubleshooter reads.
   */
  fibreMatchers?: readonly string[];
  /**
   * Substrings marking the links between the ISP and the wider internet —
   * peering points, exchanges, transit. Everything connectivity-related that
   * matches neither this nor `fibreMatchers` is treated as the ISP's core.
   */
  upstreamMatchers?: readonly string[];
}

/**
 * Which status pages the app reads.
 *
 * ── On the two audiences ────────────────────────────────────────────────────
 * Only `line` providers can answer "is my internet down". Everything under
 * `internet` is deliberately kept out of that headline and shown separately,
 * because a Cloudflare incident is not a fault on anybody's fibre and must
 * never be rendered as one.
 *
 * ── On payload size ─────────────────────────────────────────────────────────
 * Cloudflare's summary is 224 KB and carries 487 components; DigitalOcean's is
 * 98 KB with 295. None of that may reach a phone on mobile data. The
 * statuspage adapter keeps only group-level components and unresolved
 * incidents, which is 8 and 19 rows respectively.
 */
export const NETWORK_PROVIDERS: readonly NetworkProviderConfig[] = [
  {
    id: 'atomic',
    name: 'Atomic Network',
    kind: 'instatus',
    audience: 'line',
    covers: 'This suburb’s fibre — Octotel, Frogfoot, Vumatel and Openserve',
    summaryUrl: 'https://status.atomic.co.za/v3/summary.json',
    componentsUrl: 'https://status.atomic.co.za/v3/components.json',
    statusPageUrl: 'https://status.atomic.co.za',
    supportMatchers: [
      'atomic systems',
      'phone',
      'chat',
      'website',
      'email',
      'ticket',
      'portal',
      'billing',
    ],
    /** Atomic names each FNO explicitly, e.g. "🐙 Octotel Fibre". */
    fibreMatchers: ['fibre', 'octotel', 'frogfoot', 'vumatel', 'openserve'],
    /** Atomic groups these under "Upstream Networks" (NAPs, CINX, IP transit). */
    upstreamMatchers: ['upstream', 'nap ', 'cinx', 'transit', 'peering', 'exchange'],
  },
  {
    id: 'networkplatforms',
    name: 'Network Platforms',
    kind: 'instatus',
    audience: 'line',
    covers:
      'National backbone and the undersea cables — the links every SA provider rides on',
    summaryUrl: 'https://status.networkplatforms.co.za/v3/summary.json',
    componentsUrl: 'https://status.networkplatforms.co.za/v3/components.json',
    statusPageUrl: 'https://status.networkplatforms.co.za',
    supportMatchers: [
      'monitoring',
      'general',
      'web hosting',
      'virtual hosting',
      'microsoft 365',
      'voice and pbx',
    ],
    fibreMatchers: ['fttb', 'microwave'],
    /**
     * This page is mostly backbone, and backbone is exactly what a resident
     * never sees until it breaks: WACS and Equano are the undersea cables, and
     * a cut on either slows the entire country regardless of ISP.
     */
    upstreamMatchers: [
      'ip transit',
      'peering',
      'long distance',
      'wacs',
      'equano',
      'core network',
    ],
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    kind: 'statuspage',
    audience: 'internet',
    covers: 'Sits in front of a large share of the web, including many SA sites',
    summaryUrl: 'https://www.cloudflarestatus.com/api/v2/summary.json',
    statusPageUrl: 'https://www.cloudflarestatus.com',
  },
  {
    id: 'digitalocean',
    name: 'DigitalOcean',
    kind: 'statuspage',
    audience: 'internet',
    covers: 'Hosting that a lot of smaller apps and sites run on',
    summaryUrl: 'https://status.digitalocean.com/api/v2/summary.json',
    statusPageUrl: 'https://status.digitalocean.com',
  },
  {
    id: 'aws',
    name: 'Amazon Web Services',
    kind: 'aws-rss',
    audience: 'internet',
    covers: 'Hosting behind many banking, retail and streaming apps',
    summaryUrl: 'https://status.aws.amazon.com/rss/all.rss',
    statusPageUrl: 'https://health.aws.amazon.com/health/status',
  },
];

export const NETWORK_CACHE = {
  /**
   * Five minutes.
   *
   * Unlike EskomSePush this costs nothing — no key, no credits — so the limit
   * is politeness rather than quota. Atomic's own responses carry
   * `max-age=120`, so refreshing faster than that cannot produce newer data
   * anyway; 300 sits just above it and keeps a suburb-wide 06:00 rush off
   * their origin.
   */
  seconds: 300,
  /** Give up on a slow status page rather than hanging the City screen. */
  timeoutMs: 6000,
  /**
   * How far back an AWS RSS item counts as current.
   *
   * The feed is a history, not a list of open problems — the first item in it
   * was three months old when this was written. Without a window the card
   * would permanently display an incident that ended in September.
   */
  awsRecentMs: 24 * 60 * 60 * 1000,
  /**
   * Most incidents we will carry for any one provider.
   *
   * Cloudflare returned 26 open items on the day this was written, 25 of them
   * scheduled data-centre maintenance in cities like Atlanta and Toronto.
   * Nobody in Sundowner Ext 7 needs that calendar, and shipping it is most of
   * the response body.
   */
  maxIncidents: 5,
} as const;

/**
 * How long an incident can sit open before the card stops calling it news.
 *
 * Status pages accumulate incidents nobody closed. Atomic's "Whatsapp Outage"
 * was open and INVESTIGATING for nearly three months. Presenting that as
 * something happening right now trains residents to ignore the card, so past
 * this age it is shown with its real age and visually demoted instead.
 */
export const NETWORK_STALE_INCIDENT_MS = 48 * 60 * 60 * 1000;

// ═══════════════════════════════════════════════════════════════════════════
// Road closures — TomTom Traffic Incident Details v5
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ═══ WHY TOMTOM AND NOT THE CITY ═══════════════════════════════════════════
 *
 * There is no official Johannesburg road-closure feed. Checked on 2026-12-06,
 * not assumed:
 *
 *   - jra.org.za runs WordPress and exposes a live REST API at
 *     /wp-json/wp/v2/posts. It is press releases: the newest operational post
 *     is 8 October 2024, and the category list (Announcements, Campaign,
 *     Current Projects, Featured, Media Centre, World) has nothing for
 *     closures. Useless for "is Hornbill Road open".
 *   - citypower.co.za is an Angular shell that makes no API calls at all —
 *     every page is static assets and images. Its own load-shedding page
 *     tells residents to follow @CityPowerJhb on X for updates.
 *
 * TomTom's incident feed covers South Africa, is documented, versioned, and
 * returns real geometry. It needs a key, which is the trade.
 *
 * ⚠️ NEEDS A KEY: set TOMTOM_API_KEY in the environment. Until it is set this
 * reports `no-api-key` and makes no network calls — the same honest-unknown
 * contract as load-shedding, never an invented empty "no closures".
 */

/** How far around the suburb centre to look, in kilometres. */
const ROAD_RADIUS_KM = 3;

/** Degrees of latitude per kilometre. Constant enough anywhere on Earth. */
const KM_PER_DEG_LAT = 110.574;

/**
 * The bounding box, as TomTom wants it: minLon,minLat,maxLon,maxLat.
 *
 * Longitude degrees shrink with latitude, so the longitude span is divided by
 * cos(latitude) — at Johannesburg's -26° that is a ~11% widening. Getting this
 * backwards gives a box that is too narrow east-to-west and silently misses
 * closures on Malibongwe.
 */
function suburbBbox(radiusKm: number): string {
  const latDelta = radiusKm / KM_PER_DEG_LAT;
  const lonDelta =
    radiusKm / (KM_PER_DEG_LAT * Math.cos((SUBURB.centre.lat * Math.PI) / 180));
  const { lat, lon } = SUBURB.centre;
  return [lon - lonDelta, lat - latDelta, lon + lonDelta, lat + latDelta]
    .map((n) => n.toFixed(6))
    .join(',');
}

export const ROAD_CLOSURES = {
  baseUrl: 'https://api.tomtom.com/traffic/services/5/incidentDetails',
  bbox: suburbBbox(ROAD_RADIUS_KM),
  radiusKm: ROAD_RADIUS_KM,
  /**
   * Only the categories that change whether you can get home.
   *   7  Lane closed
   *   8  Road closed
   *   9  Road works
   *   11 Flooding  — Johannesburg summer; a flooded low-water bridge closes
   *      a route as completely as a barricade does.
   * Jams (6) are deliberately excluded: Google Maps does congestion better
   * than this app ever will, and a permanent amber "traffic" row would train
   * residents to ignore the card.
   */
  categoryFilter: '7,8,9,11',
  /** `future` catches planned closures, which is half the value of this. */
  timeValidityFilter: 'present,future',
  /** Server-side cache. The free tier is metered, and roads move slowly. */
  ttlSeconds: 600,
  timeoutMs: 8000,
  /** Most closures to carry into the payload. */
  maxIncidents: 12,
} as const;

/** TomTom's `iconCategory` integers, as documented for v5. */
export const ROAD_ICON_CATEGORIES: Record<number, string> = {
  0: 'Unknown',
  1: 'Accident',
  2: 'Fog',
  3: 'Dangerous conditions',
  4: 'Rain',
  5: 'Ice',
  6: 'Traffic jam',
  7: 'Lane closed',
  8: 'Road closed',
  9: 'Road works',
  10: 'Wind',
  11: 'Flooding',
  14: 'Broken-down vehicle',
};
