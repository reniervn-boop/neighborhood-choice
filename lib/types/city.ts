// ─── City layer types ─────────────────────────────────────────────────────────
// Load-shedding for this suburb's block, committee-posted outage notices, and
// the City services hub.
//
// `lib/types.ts` is shared and must not be edited, so everything the city layer
// introduces lives here (BUILD-CONTRACT rule 5).

// ═══════════════════════════════════════════════════════════════════════════
// Committee-managed city notices  →  Firestore `cityNotices/{id}`
// ═══════════════════════════════════════════════════════════════════════════

/** What the notice is about. Drives the icon and the plain-language label. */
export type CityNoticeKind = 'loadshedding' | 'power' | 'water' | 'roads';

/**
 * How loudly to shout.
 * `info`    — good to know (planned work next week)
 * `warning` — affects you today (water off until 18:00)
 * `critical`— act now (no water, tankers at the shops)
 */
export type CityNoticeSeverity = 'info' | 'warning' | 'critical';

/**
 * A notice a committee member posted, as stored.
 *
 * Timestamps are epoch milliseconds throughout — the rest of this codebase
 * stores numbers rather than Firestore Timestamps, and mixing the two is how
 * you end up with `.toMillis is not a function` in production.
 */
export interface CityNotice {
  id: string;
  kind: CityNoticeKind;
  title: string;
  body: string;
  severity: CityNoticeSeverity;
  /** When the interruption starts. */
  startsAt: number;
  /** When it is expected back. `null` means "nobody has said". */
  endsAt: number | null;
  /** Where this came from, e.g. "Joburg Water ref 12345" or "City Power SMS". */
  source: string;
  /** uid of the committee member who posted it. */
  createdBy: string;
  createdAt: number;
  /**
   * When this notice stops being shown to residents.
   *
   * Staleness is this app's existing disease: a six-month-old noticeboard is
   * why nobody comes back. Every notice therefore carries a hard expiry and
   * the reads filter on it, so nothing can linger because somebody forgot to
   * tidy up.
   */
  expiresAt: number;
  /** Which adapter produced it — `committee` for hand-posted notices. */
  feedId: string;
}

/** A notice before it has an id or server-side fields. */
export type CityNoticeDraft = Omit<CityNotice, 'id' | 'createdAt' | 'feedId'> & {
  feedId?: string;
};

/** What the committee form collects. Everything else is derived. */
export interface CityNoticeInput {
  kind: CityNoticeKind;
  title: string;
  body: string;
  severity: CityNoticeSeverity;
  startsAt: number;
  endsAt: number | null;
  source: string;
  createdBy: string;
  /** Hours after `endsAt` (or after posting) before the notice disappears. */
  keepForHours?: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// Load-shedding
// ═══════════════════════════════════════════════════════════════════════════

/** One stretch of time the power is scheduled to be off. */
export interface LoadSheddingSlot {
  /** Epoch ms. */
  start: number;
  /** Epoch ms. */
  end: number;
  /** What ESP called it, e.g. "Stage 2" or "Load Reduction". */
  note: string;
}

/**
 * The block's standing pattern for one stage on one day, passed through from
 * ESP exactly as it sends it.
 *
 * This is NOT interpreted. ESP's `events` list already has the current stage
 * applied and is what drives "off now" and "next slot"; this is only the
 * reference table, labelled with ESP's own stage name, for the resident who
 * wants to see the whole week. Working out which stages are cumulative is
 * exactly the kind of guess that produces a wrong time, so we do not make it.
 */
export interface SchedulePatternStage {
  /** ESP's label, e.g. "Stage 2" or "Load Reduction". */
  stageName: string;
  slots: LoadSheddingSlot[];
}

/** One day of the block's standing pattern. */
export interface SchedulePatternDay {
  /** ISO date, e.g. "2026-12-08". */
  date: string;
  /** e.g. "Tuesday". */
  dayName: string;
  byStage: SchedulePatternStage[];
}

/** A stage reading for one authority (national Eskom, or a municipality). */
export interface StageReading {
  /** e.g. "Eskom", "Cape Town". */
  name: string;
  /** 0 means no load-shedding. */
  stage: number;
  /** Epoch ms when the stage last changed, or null if not supplied. */
  updatedAt: number | null;
}

/**
 * Why there is no schedule to show.
 *
 * This is deliberately a closed set rather than a free-text string: every
 * branch forces a specific, honest sentence in the UI. A wrong load-shedding
 * time is worse than no load-shedding time, so "we don't know" has to be as
 * easy to render as "stage 4 at 18:00".
 */
export type LoadSheddingProblem =
  /** No `ESKOMSEPUSH_API_KEY` on the server. */
  | 'no-api-key'
  /** Key present but the committee has not filled in the block yet. */
  | 'no-area-configured'
  /** The API rejected the key (expired, disabled, wrong value). */
  | 'key-rejected'
  /** Daily API credits exhausted and nothing cached to fall back on. */
  | 'quota-exhausted'
  /** Network or API failure. */
  | 'unreachable';

/** Everything the screen needs, in one shape. */
export interface LoadSheddingView {
  /**
   * `ok`      — real data, safe to show times.
   * `problem` — show the honest explanation in `problem`, never a schedule.
   */
  status: 'ok' | 'problem';
  problem: LoadSheddingProblem | null;
  /** National (Eskom) stage. */
  national: StageReading | null;
  /** Municipal override, when one is configured and present. */
  municipal: StageReading | null;
  /** The stage that actually applies here — municipal wins over national. */
  effectiveStage: number | null;
  /** ESP's name for this block's schedule, e.g. "Eskom Direct Block 10". */
  scheduleName: string | null;
  /** The slot happening right now, if the power is off. */
  offNow: LoadSheddingSlot | null;
  /** The next slot that has not started yet. */
  nextSlot: LoadSheddingSlot | null;
  /** Slots falling on today's date in South Africa. */
  today: LoadSheddingSlot[];
  /** Slots falling on tomorrow's date in South Africa. */
  tomorrow: LoadSheddingSlot[];
  /** The block's standing pattern, as ESP sends it. Reference only. */
  pattern: SchedulePatternDay[];
  /** Epoch ms the upstream data was fetched. */
  fetchedAt: number;
  /** True when served from cache because a live call was skipped or failed. */
  cached: boolean;
  /** API credits left today, from ESP's rate-limit headers. */
  quotaRemaining: number | null;
  /**
   * The municipality keys ESP returned on `/status`.
   *
   * ESP documents only `eskom` and `capetown`; the rest are discovered at
   * runtime. Surfacing them is how the committee finds the right value for
   * `LOADSHEDDING.municipalityKey` without guessing.
   */
  availableMunicipalityKeys: string[];
}

// ═══════════════════════════════════════════════════════════════════════════
// Area lookup (one-off, committee only)
// ═══════════════════════════════════════════════════════════════════════════

/** An ESP area, as returned by the search and nearby lookups. */
export interface EspArea {
  id: string;
  name: string;
  municipality: string;
  province: string;
}

/** A schedule attached to an area. */
export interface EspSchedule {
  id: string;
  /** `loadshedding` or `load_reduction`. */
  type: string;
  autoEnabled: boolean;
}

/** The result of looking an area up, with its schedules resolved. */
export interface AreaLookupResult {
  areas: EspArea[];
  /** Schedules for the area that was asked about by id, if one was. */
  schedules: EspSchedule[];
}

// ═══════════════════════════════════════════════════════════════════════════
// City services hub
// ═══════════════════════════════════════════════════════════════════════════

/** One way of reaching an entity: a phone, a WhatsApp, an email or a link. */
export interface UtilityContact {
  /** Stable key, used for React keys and analytics. */
  id: string;
  /** e.g. "City Power". */
  name: string;
  /** What they actually fix, in plain language. */
  handles: string;
  /** Display form, e.g. "011 490 7516". `null` when we have no verified number. */
  phone: string | null;
  /** Extra guidance shown under the number, e.g. "press 5 for roads". */
  phoneNote?: string;
  /** WhatsApp number in international form for wa.me, e.g. "27827791361". */
  whatsapp: string | null;
  email: string | null;
  /** Self-service portal or fault-logging page. */
  portalUrl: string | null;
  portalLabel?: string;
  /** Emoji marker — this codebase already uses emoji for category icons. */
  icon: string;

  // ─── Added 2026-12-06, from the committee's circulated CoJ contact sheet ───
  // The City publishes more than one number per entity and they are not
  // interchangeable: an illegal-dumping hotline is not the call centre, and a
  // bin-replacement line will not take a missed-collection report. Collapsing
  // them into one `phone` was losing the distinction, and a resident who rings
  // the wrong one is told to ring back tomorrow.
  /** Further numbers, each labelled with what it is actually for. */
  extraNumbers?: { label: string; phone: string }[];
  /** Additional addresses beyond `email`, each labelled. */
  extraEmails?: { label: string; email: string }[];
  /** SMS short code, e.g. Joburg Water's "45201". */
  sms?: string | null;
  /** Public X/Twitter handle, including the leading @. */
  xHandle?: string | null;
  /** When the line is actually answered. */
  hours?: string;
  /** Walk-in customer service address, where one is published. */
  walkIn?: string;
  /** What to send on WhatsApp for it to be actioned. */
  whatsappNote?: string;
}

/** One step in the "how to actually get this fixed" playbook. */
export interface FixItStep {
  heading: string;
  body: string;
}

/** The playbook for one kind of fault. */
export interface FixItPlaybook {
  id: string;
  /** e.g. "No power and it is not load-shedding". */
  title: string;
  icon: string;
  steps: FixItStep[];
  /**
   * What the City says it should take. `null` where we have not been able to
   * verify an official commitment — we do not make one up.
   */
  expected: string | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Internet / network status (Instatus-backed status pages)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ── Why this is not just "show the status page's own badge" ─────────────────
 *
 * Atomic's status page reported `ONEPARTIALOUTAGE` on the day this was built.
 * Read literally, that is a red banner telling the whole suburb their internet
 * is broken. It was not. Every fibre network (Octotel, Frogfoot, Vumatel,
 * Openserve), every upstream NAP and the Atomic core were all OPERATIONAL. The
 * one degraded component was Atomic's own support *chat*, and the one open
 * incident — "Whatsapp Outage" — had been sitting in INVESTIGATING since
 * 10 September, nearly three months.
 *
 * So the page-level badge conflates two questions a resident never confuses:
 *
 *   "Is my internet down?"            → connectivity components
 *   "Can I reach them to complain?"   → support components
 *
 * The first decides whether somebody reboots their router at 6am. The second
 * only matters once they already know something is wrong. This module keeps
 * them apart, and derives the headline from the connectivity components rather
 * than from `page.status`, which is the field that was wrong.
 */
export type NetworkHealth =
  | 'operational'
  | 'degraded'
  | 'partial-outage'
  | 'major-outage'
  | 'maintenance'
  | 'unknown';

export type NetworkProblem =
  /** No providers configured in cityConfig. */
  | 'not-configured'
  /** The status page could not be reached at all. */
  | 'unreachable'
  /** Reached it, but the payload was not the shape we understand. */
  | 'malformed';

/**
 * Where a component sits on the path from the house to the internet.
 *
 * This exists so the card can be a chain rather than a list of eighteen rows
 * that all say "Working". A resident does not want an inventory; they want to
 * know which link in the path is broken — and when every link is fine, that
 * the fault is therefore inside their own house.
 *
 *   house → fibre → core → upstream
 */
export type NetworkSegment = 'fibre' | 'core' | 'upstream' | 'support';

/** One component on a provider's status page. */
export interface NetworkComponent {
  id: string;
  /** Display name, decorative leading emoji removed. */
  name: string;
  status: NetworkHealth;
  /** Parent component's name when this one is nested, else null. */
  group: string | null;
  segment: NetworkSegment;
}

/** A roll-up of one link in the chain, for the diagram. */
export interface NetworkSegmentSummary {
  segment: NetworkSegment;
  status: NetworkHealth;
  /** How many components in this segment are reported healthy. */
  okCount: number;
  total: number;
  /** Names of anything not operational, for the subtitle. */
  troubled: string[];
}

/** An open incident or scheduled maintenance. */
export interface NetworkIncident {
  id: string;
  name: string;
  /** How bad the provider says it is. */
  impact: NetworkHealth;
  /** Provider's own workflow state, e.g. INVESTIGATING, MONITORING. */
  stage: string | null;
  startedAt: number;
  updatedAt: number | null;
  /** The most recent update text the provider posted, if any. */
  lastMessage: string | null;
  url: string | null;
  kind: 'incident' | 'maintenance';
}

/** One provider's status, already split into the two questions above. */
export interface NetworkProviderView {
  id: string;
  name: string;
  statusPageUrl: string;
  /** 'line' answers "is my internet down"; 'internet' never does. */
  audience: 'line' | 'internet';
  /** One line saying what this provider actually covers. */
  covers: string;
  /** The provider's own words for its overall state, when it publishes them. */
  summaryText: string | null;
  /**
   * Worst status across components that affect getting online. This is the
   * headline. Derived from components, never from the page-level badge.
   */
  connectivity: NetworkHealth;
  /** Worst status across the provider's own help channels. Secondary. */
  support: NetworkHealth;
  connectivityComponents: NetworkComponent[];
  supportComponents: NetworkComponent[];
  /** Ordered house-outwards: fibre, core, upstream. Drives the chain diagram. */
  chain: NetworkSegmentSummary[];
  incidents: NetworkIncident[];
  /** True when this provider's fetch failed and nothing could be read. */
  failed: boolean;
}

/** Everything the network card needs, in one shape. */
export interface NetworkStatusView {
  status: 'ok' | 'problem';
  problem: NetworkProblem | null;
  providers: NetworkProviderView[];
  /** Epoch ms the upstream data was fetched. */
  fetchedAt: number;
  /** True when served from the in-process cache rather than a live call. */
  cached: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// Community outage reports (EskomSePush /reports)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Neighbours pressing "it's off" in their own app, counted per half hour.
 *
 * This is the first thing in the app that can answer "is the water off, or is
 * it just my house?" without waiting for a committee member to post a notice.
 * It is also the first data here that is other people's opinion rather than an
 * authority's statement, and the UI has to say so: a count of reports is
 * evidence, not a fact about the pipe.
 */
export type ReportsHealth = 'healthy' | 'degraded' | 'critical' | 'unknown';

/** One half-hour bucket, as ESP sends them. */
export interface ReportBucket {
  /** Epoch ms of the bucket's start. */
  start: number;
  /** Neighbours reporting the service is DOWN in that half hour. */
  off: number;
  /** Neighbours reporting it is working. */
  on: number;
}

/** A community note ESP surfaced for this area. Other people's words. */
export interface ReportChat {
  body: string;
  createdAt: number | null;
  activeAt: number | null;
}

export interface CommunityReportsView {
  status: 'ok' | 'problem';
  problem: LoadSheddingProblem | null;
  category: 'water' | 'electricity' | 'internet';
  health: ReportsHealth;
  /** Reports inside ESP's current window — the "right now" number. */
  currentReports: number;
  windowMinutes: number | null;
  /** Newest first. Used for the trend, not the headline. */
  buckets: ReportBucket[];
  chats: ReportChat[];
  fetchedAt: number;
  cached: boolean;
  quotaRemaining: number | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// Johannesburg Water official notices
// ═══════════════════════════════════════════════════════════════════════════

/**
 * What kind of notice this is, inferred from its wording.
 *
 * Inference is a guess and is treated as one: `other` is the default, the
 * original title is always shown, and every notice links to the real post.
 * The classification orders the list and nothing more — it never replaces
 * what Johannesburg Water actually wrote.
 */
export type WaterNoticeKind =
  | 'planned'
  | 'burst'
  | 'restriction'
  | 'restored'
  | 'update'
  | 'other';

/**
 * How a notice relates to this suburb.
 *
 * `unknown` is load-bearing and is the common case. Johannesburg Water's daily
 * bulletins arrive in the feed as a title and a link with **no body text** —
 * the actual list of affected suburbs is a set of WhatsApp screenshots pasted
 * into the post as JPEGs with empty alt text. There is nothing to match on, so
 * the app says it does not know instead of quietly deciding the notice is
 * about somewhere else. `elsewhere` is only ever used when there was real text
 * to read and this suburb was not in it.
 */
export type WaterRelevance = 'local' | 'city-wide' | 'elsewhere' | 'unknown';

export interface WaterNotice {
  id: string;
  title: string;
  /** Plain text, HTML stripped, trimmed to something readable on a phone. */
  summary: string;
  publishedAt: number;
  url: string;
  kind: WaterNoticeKind;
  relevance: WaterRelevance;
  /** Suburb names found in the text, for the "affects" line. */
  matchedAreas: string[];
  /** Johannesburg Water's own post categories, e.g. "System Updates 2026". */
  categories: string[];
  /**
   * False when the feed gave us only a headline — so the UI can send the
   * resident to the post instead of implying the card holds the answer.
   */
  hasDetail: boolean;
}

export interface WaterNoticesView {
  status: 'ok' | 'problem';
  /** 'unreachable' when the feed could not be read or parsed. */
  problem: 'unreachable' | null;
  notices: WaterNotice[];
  /** Epoch ms of the newest notice, for the honest staleness line. */
  newestAt: number | null;
  /** How many of the returned notices had no readable body. */
  headlineOnlyCount: number;
  fetchedAt: number;
  sourceUrl: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// Road closures
// ═══════════════════════════════════════════════════════════════════════════

/** What this does to a resident trying to drive somewhere. */
export type RoadImpact = 'closed' | 'lane-closed' | 'works' | 'flooding' | 'other';

export interface RoadIncident {
  id: string;
  impact: RoadImpact;
  /** TomTom's own description, in English. Shown as written. */
  description: string;
  /** "Malibongwe Drive" — null when the feed does not name the road. */
  road: string | null;
  from: string | null;
  to: string | null;
  /** Metres of road affected, when given. */
  lengthM: number | null;
  /** Delay in seconds. Never calculated for a full closure. */
  delaySeconds: number | null;
  startsAt: number | null;
  endsAt: number | null;
  /** True when this has not started yet — a planned closure. */
  planned: boolean;
  /** Representative point, for a future map. [lat, lon]. */
  point: { lat: number; lon: number } | null;
}

export interface RoadClosuresView {
  status: 'ok' | 'problem';
  problem: 'no-api-key' | 'unreachable' | null;
  /** Happening now, worst first. */
  current: RoadIncident[];
  /** Announced but not yet started. */
  planned: RoadIncident[];
  /** How far around the suburb centre this covers. */
  radiusKm: number;
  fetchedAt: number;
  cached: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════
// The WhatsApp inbox
// ═══════════════════════════════════════════════════════════════════════════

/**
 * A message somebody forwarded to the app's WhatsApp number, parsed into
 * something a committee member can approve in one tap.
 *
 * `pending` is the only state the webhook can create. Nothing here reaches a
 * resident until a human moves it to `published`; see lib/server/
 * whatsappNotice.ts for the three separate reasons that is not negotiable.
 */
export type InboxStatus = 'pending' | 'published' | 'discarded';

export interface InboxItem {
  id: string;
  status: InboxStatus;
  /** The message as forwarded, cleaned of invisible characters only. */
  text: string;
  /** Who forwarded it, as a display name. Never the raw phone number. */
  fromLabel: string;
  /**
   * SHA-256 of the sender's number, salted with the app secret.
   *
   * Stored instead of the number itself so the allowlist can be checked and
   * repeat senders recognised without the committee panel becoming a list of
   * residents' phone numbers that anyone with Firestore access can read.
   */
  fromHash: string;
  receivedAt: number;
  /** What the parser made of it. All of it is editable before publishing. */
  suggested: {
    kind: CityNoticeKind;
    severity: CityNoticeSeverity;
    title: string;
    reference: string | null;
    areas: string[];
    endsAt: number | null;
    warnings: string[];
  };
  /** Set when a committee member acts on it. */
  handledBy: string | null;
  handledAt: number | null;
  /** The notice this became, when it was published. */
  noticeId: string | null;
  /** Hard expiry — an un-actioned forward is deleted, not kept forever. */
  expiresAt: number;
}
