/**
 * Community layer — the half of the app where a resident gets to say something.
 *
 * Three surfaces share these types:
 *   • the neighbourhood feed   (`posts`, `postComments`, `postReactions`)
 *   • the trades directory     (`directory`, `directoryEndorsements`)
 *   • the events engine        (`events`, `eventRsvps`)
 *
 * and one spine runs under all three:
 *   • moderation               (`postReports`, `moderationEvents`, `moderationAppeals`)
 *
 * Moderation is not a feature bolted onto posting — it is the precondition for
 * it. Nothing in here can be posted without a report button on it, a queue it
 * lands in, and a record of what the committee did.
 */

// ════════════════════════════════════════════════════════════════════════════
// FEED
// ════════════════════════════════════════════════════════════════════════════

/**
 * Deliberately narrow.
 *
 * 1 500 households already have a general-purpose channel — the suburb
 * WhatsApp group — and it is mostly politics and forwarded voice notes. Five
 * kinds, each with an obvious purpose, is the whole point: if a resident can't
 * fit what they want to say into one of these, it probably belongs in a fault
 * report, a committee e-mail, or nowhere.
 */
export type PostKind =
  | 'sighting'      // something seen: a car being tried, a gate left open
  | 'pet'           // lost or found pet
  | 'recommend'     // "the guy who fixed our geyser was excellent"
  | 'forsale'       // for sale, or free to a good home
  | 'notice';       // a neighbourly notice: road closed, water off in Lark Road

export const POST_KINDS: readonly PostKind[] = [
  'sighting',
  'pet',
  'recommend',
  'forsale',
  'notice',
] as const;

export interface PostKindDescriptor {
  kind: PostKind;
  label: string;
  /** One line shown under the label when choosing what to post. */
  hint: string;
  emoji: string;
  /** An existing token from globals.css — never a new hex value. */
  accentVar: string;
  accentBgVar: string;
}

export const POST_KIND_INFO: readonly PostKindDescriptor[] = [
  {
    kind: 'sighting',
    label: 'Something I saw',
    hint: 'A car being tried, a gate left open, someone who needs help.',
    emoji: '👀',
    accentVar: '--sx-security',
    accentBgVar: '--sx-security-bg',
  },
  {
    kind: 'pet',
    label: 'Lost or found pet',
    hint: 'A dog on the loose, a cat that turned up in your yard.',
    emoji: '🐾',
    accentVar: '--sx-maintenance',
    accentBgVar: '--sx-maintenance-bg',
  },
  {
    kind: 'recommend',
    label: 'Recommendation',
    hint: 'Someone who did good work for you. Add them to the directory too.',
    emoji: '👍',
    accentVar: '--sx-success',
    accentBgVar: '--sx-success-bg',
  },
  {
    kind: 'forsale',
    label: 'For sale or free',
    hint: 'Something you are selling or giving away.',
    emoji: '🏷️',
    accentVar: '--sx-finance',
    accentBgVar: '--sx-finance-bg',
  },
  {
    kind: 'notice',
    label: 'Neighbourly notice',
    hint: 'Water off in your road, a street party, a thank you.',
    emoji: '📣',
    accentVar: '--sx-general',
    accentBgVar: '--sx-general-bg',
  },
] as const;

export function postKindInfo(kind: PostKind): PostKindDescriptor {
  return POST_KIND_INFO.find((k) => k.kind === kind) ?? POST_KIND_INFO[4];
}

/**
 * `live` or `removed` — nothing is ever hard deleted.
 *
 * A removed post keeps its document, its author, its body and a removal
 * reason, because the committee needs to be able to answer "why did you take
 * my post down" six weeks later, and because an appeal has to be decided
 * against something.
 */
export type PostStatus = 'live' | 'removed';

export interface Post {
  id: string;
  authorId: string;
  /** Read from `publicProfiles/{uid}` at post time. Never from `users`. */
  authorName: string;
  kind: PostKind;
  title: string;
  body: string;
  /** Street name only — never a house number. Optional. */
  street?: string;
  photoUrl?: string;
  status: PostStatus;
  createdAt: number;
  commentCount: number;
  /** One reaction only: "this helped me". Count, not a ranking signal. */
  reactionCount: number;
  /**
   * Shown above the chronological feed. Residents may pin their own urgent
   * sighting for 12 hours (`pinnedUntil`); the committee may pin indefinitely
   * (`pinnedUntil` absent).
   */
  pinned: boolean;
  pinnedUntil?: number;
  /** How many open reports this post has. Drives the committee queue badge. */
  reportCount: number;
  // ── set when removed ──
  removedBy?: string;
  removedByName?: string;
  removedAt?: number;
  removedReason?: ReportReason;
  removedNote?: string;
  updatedAt?: number;
}

export interface PostComment {
  id: string;
  postId: string;
  /** Set for a reply to another comment. One level of nesting, no deeper. */
  parentId?: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: number;
  status: PostStatus;
  removedBy?: string;
  removedAt?: number;
  removedReason?: ReportReason;
}

/**
 * One reaction per resident per post, at a predictable document id
 * (`${postId}_${uid}`) so toggling is a single write and the rules can check
 * that the uid in the id matches the caller.
 */
export interface PostReaction {
  id: string;
  postId: string;
  uid: string;
  createdAt: number;
}

// ════════════════════════════════════════════════════════════════════════════
// MODERATION
// ════════════════════════════════════════════════════════════════════════════

/**
 * What a neighbour can report something for.
 *
 * Note what is *not* here: there is no "suspicious person" reason, because
 * there is no legitimate version of that report. The first reason in the list
 * is the one this suburb most needs, and it exists because the alternative —
 * a residents' association running a racial-profiling channel — ends the
 * association.
 */
export type ReportReason =
  | 'race_description'
  | 'not_true'
  | 'personal_attack'
  | 'private_details'
  | 'wrong_place'
  | 'advertising'
  | 'politics'
  | 'other';

export interface ReportReasonDescriptor {
  reason: ReportReason;
  label: string;
  hint: string;
  /** Reports of this kind are looked at inside the urgent target, not the normal one. */
  urgent: boolean;
}

export const REPORT_REASONS: readonly ReportReasonDescriptor[] = [
  {
    reason: 'race_description',
    label: 'Describes a person by race or nationality',
    hint: 'Against our rules, always. We take these down.',
    urgent: true,
  },
  {
    reason: 'personal_attack',
    label: 'Attacks a neighbour',
    hint: 'Names and shames, insults, or threatens someone.',
    urgent: true,
  },
  {
    reason: 'private_details',
    label: 'Shares private details',
    hint: "Someone's address, number, photo or workplace without their say-so.",
    urgent: true,
  },
  {
    reason: 'not_true',
    label: 'Not true',
    hint: 'A rumour, or something that did not happen the way it is told here.',
    urgent: false,
  },
  {
    reason: 'wrong_place',
    label: 'Belongs somewhere else',
    hint: 'A pothole or a water leak goes in Report a Fault, not the feed.',
    urgent: false,
  },
  {
    reason: 'advertising',
    label: 'Advertising or spam',
    hint: 'A business punting itself. Trades belong in the directory.',
    urgent: false,
  },
  {
    reason: 'politics',
    label: 'Party politics or religion',
    hint: 'We keep both out of the feed. The ward page is for ward matters.',
    urgent: false,
  },
  { reason: 'other', label: 'Something else', hint: 'Tell us in a line or two.', urgent: false },
] as const;

export function reportReasonLabel(reason: ReportReason): string {
  return REPORT_REASONS.find((r) => r.reason === reason)?.label ?? 'Something else';
}

export function isUrgentReason(reason: ReportReason): boolean {
  return REPORT_REASONS.find((r) => r.reason === reason)?.urgent ?? false;
}

/** What a report points at. */
export type ModerationTargetType = 'post' | 'comment' | 'directory';

export interface PostReport {
  id: string;
  targetType: ModerationTargetType;
  targetId: string;
  /**
   * The post the reported content sits under, so the queue can show the
   * thread. For a comment this is its post; for a post and for a directory
   * listing it is the same as `targetId`.
   */
  postId: string;
  reporterId: string;
  reporterName: string;
  reason: ReportReason;
  note?: string;
  createdAt: number;
  resolved: boolean;
  resolvedBy?: string;
  resolvedByName?: string;
  resolvedAt?: number;
  outcome?: ModerationOutcome;
}

export type ModerationOutcome = 'removed' | 'kept';

/**
 * The audit trail. Append-only; one row per thing a human did.
 *
 * This is what makes the committee answerable rather than arbitrary: every
 * removal names the committee member who did it, and every appeal decision
 * names someone else.
 */
export type ModerationAction =
  | 'reported'
  | 'removed'
  | 'kept'
  | 'restored'
  | 'pinned'
  | 'unpinned'
  | 'hidden'
  | 'verified'
  | 'unverified'
  | 'appeal_opened'
  | 'appeal_upheld'
  | 'appeal_declined';

export interface ModerationEvent {
  id: string;
  targetType: ModerationTargetType;
  targetId: string;
  action: ModerationAction;
  reason?: ReportReason;
  note?: string;
  /** Who did it. For `reported`, the neighbour who reported. */
  actorId: string;
  actorName: string;
  actorRole: 'resident' | 'committee';
  reportId?: string;
  createdAt: number;
}

export type AppealStatus = 'open' | 'upheld' | 'declined';

export interface ModerationAppeal {
  id: string;
  targetType: ModerationTargetType;
  targetId: string;
  /** The resident whose content was taken down. */
  authorId: string;
  authorName: string;
  body: string;
  /** The committee member who removed it — barred from deciding the appeal. */
  removedBy: string;
  status: AppealStatus;
  createdAt: number;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: number;
  decisionNote?: string;
}

/**
 * What the committee tells residents it will do, published on the rules page
 * and measured in the queue.
 *
 * These are a commitment, not a measurement — the queue shows which reports
 * have run past them so the promise is checkable.
 */
export const MODERATION_TARGET = {
  /** Anything about someone's safety, or a race description. */
  urgentHours: 2,
  /** Everything else. */
  normalHours: 24,
} as const;

export function reportTargetHours(reason: ReportReason): number {
  return isUrgentReason(reason) ? MODERATION_TARGET.urgentHours : MODERATION_TARGET.normalHours;
}

/** True when a report has sat longer than the committee said it would. */
export function isPastTarget(report: PostReport, now: number = Date.now()): boolean {
  if (report.resolved) return false;
  return now - report.createdAt > reportTargetHours(report.reason) * 3600_000;
}

// ── The posted rules ────────────────────────────────────────────────────────
// One source of truth, read by the guidelines page, the composer and the
// report sheet, so a resident is never told two different things.

export interface ContentRule {
  id: string;
  heading: string;
  body: string;
  /** Rules we enforce in the posting flow itself, not only after the fact. */
  enforced: boolean;
}

export const CONTENT_RULES: readonly ContentRule[] = [
  {
    id: 'no-race',
    heading: 'Never describe a person by race or nationality',
    body:
      'Not in a sighting, not in a comment, not once. "A man in a blue overall, walking towards ' +
      'the shops" is useful. A race is not — it describes thousands of your neighbours and ' +
      'nothing about the person you saw. Posts that do it are blocked when you write them and ' +
      'removed if they get through. Besides the harm, it exposes you and the association to a ' +
      'defamation claim and to the Equality Court.',
    enforced: true,
  },
  {
    id: 'describe-useful',
    heading: 'Describe what actually helps',
    body:
      'Clothing, build, height, what they were carrying, which way they went, the vehicle and ' +
      'its registration, and the time. That is what security and the police can act on.',
    enforced: false,
  },
  {
    id: 'no-accusations',
    heading: 'Do not accuse by name',
    body:
      'Say what you saw, not who you think did it. No names, no house numbers, no photos of ' +
      'people who have not agreed to be photographed. If you know who it is, that goes to the ' +
      'police and to security, not to 1 500 households.',
    enforced: false,
  },
  {
    id: 'no-politics',
    heading: 'No party politics, no religion',
    body:
      'There are other places for both. Ward matters that affect the suburb belong on the Ward ' +
      'page, where the councillor can see them.',
    enforced: false,
  },
  {
    id: 'faults-elsewhere',
    heading: 'Potholes and water leaks go to Report a Fault',
    body:
      'Report a Fault logs it with the City and chases it. The feed does not. Posting a fault ' +
      'here means nobody fixes it.',
    enforced: false,
  },
  {
    id: 'own-words',
    heading: 'Only post what you saw yourself',
    body:
      'No forwards, no "someone told me", no screenshots from other groups. If you did not see ' +
      'it, you cannot stand behind it.',
    enforced: false,
  },
  {
    id: 'trades-directory',
    heading: 'Traders: ask before you list someone',
    body:
      'The directory carries real people’s names and numbers, many of them domestic workers ' +
      'and one-person businesses. Ask them first. Anyone listed can have their entry hidden ' +
      'immediately, no questions asked.',
    enforced: true,
  },
] as const;

// ════════════════════════════════════════════════════════════════════════════
// DIRECTORY
// ════════════════════════════════════════════════════════════════════════════

/**
 * A fixed trade list rather than free text, so search works without a search
 * service and so "plumber", "Plumber" and "plumbing" are one thing.
 */
export type Trade =
  | 'plumber'
  | 'electrician'
  | 'gardener'
  | 'domestic'
  | 'childcare'
  | 'handyman'
  | 'builder'
  | 'painter'
  | 'locksmith'
  | 'appliance'
  | 'motor'
  | 'pool'
  | 'tutor'
  | 'petcare'
  | 'security'
  | 'removals'
  | 'other';

export interface TradeDescriptor {
  trade: Trade;
  label: string;
  emoji: string;
  /** Extra words that should match this trade when someone searches. */
  synonyms: readonly string[];
}

export const TRADES: readonly TradeDescriptor[] = [
  { trade: 'plumber', label: 'Plumber', emoji: '🔧', synonyms: ['plumbing', 'geyser', 'leak', 'drain', 'toilet', 'tap'] },
  { trade: 'electrician', label: 'Electrician', emoji: '⚡', synonyms: ['electrical', 'wiring', 'db board', 'sparky', 'inverter', 'solar'] },
  { trade: 'gardener', label: 'Gardener', emoji: '🌿', synonyms: ['garden', 'lawn', 'tree felling', 'landscaping', 'refuse'] },
  { trade: 'domestic', label: 'Domestic worker', emoji: '🧹', synonyms: ['cleaner', 'cleaning', 'housekeeper', 'char', 'ironing'] },
  { trade: 'childcare', label: 'Babysitter or au pair', emoji: '🧒', synonyms: ['babysitting', 'nanny', 'au pair', 'child minder', 'lifts'] },
  { trade: 'handyman', label: 'Handyman', emoji: '🔨', synonyms: ['odd jobs', 'repairs', 'maintenance', 'shelves'] },
  { trade: 'builder', label: 'Builder', emoji: '🧱', synonyms: ['building', 'paving', 'brickwork', 'plastering', 'roof', 'waterproofing'] },
  { trade: 'painter', label: 'Painter', emoji: '🖌️', synonyms: ['painting', 'paint'] },
  { trade: 'locksmith', label: 'Locksmith', emoji: '🔑', synonyms: ['locks', 'keys', 'gate motor'] },
  { trade: 'appliance', label: 'Appliance repairs', emoji: '🔌', synonyms: ['fridge', 'washing machine', 'tumble dryer', 'tv', 'microwave'] },
  { trade: 'motor', label: 'Motor mechanic', emoji: '🚗', synonyms: ['car', 'mechanic', 'panel beater', 'tyres', 'service'] },
  { trade: 'pool', label: 'Pool service', emoji: '🏊', synonyms: ['swimming pool', 'pump', 'chlorine'] },
  { trade: 'tutor', label: 'Tutor', emoji: '📚', synonyms: ['tutoring', 'extra lessons', 'maths', 'homework'] },
  { trade: 'petcare', label: 'Pet care', emoji: '🐕', synonyms: ['dog walker', 'grooming', 'kennels', 'vet'] },
  { trade: 'security', label: 'Security or alarms', emoji: '🛡️', synonyms: ['alarm', 'cctv', 'electric fence', 'armed response'] },
  { trade: 'removals', label: 'Removals and transport', emoji: '🚚', synonyms: ['bakkie', 'moving', 'delivery', 'rubble'] },
  { trade: 'other', label: 'Something else', emoji: '🧰', synonyms: [] },
] as const;

export function tradeInfo(trade: Trade): TradeDescriptor {
  return TRADES.find((t) => t.trade === trade) ?? TRADES[TRADES.length - 1];
}

/**
 * `hidden` is the important one.
 *
 * Most of the people in this directory are not app users and did not put
 * themselves here. One tap on "Ask to be removed" takes a listing out of
 * sight immediately and puts it in the committee queue — the listing is
 * hidden first and discussed afterwards, never the other way round.
 */
export type DirectoryStatus = 'live' | 'hidden' | 'removed';

export interface DirectoryListing {
  id: string;
  trade: Trade;
  /** The provider's name as they give it. No surnames required. */
  name: string;
  phone: string;
  whatsapp?: string;
  description: string;
  /**
   * Which parts of the suburb they work in — the suburb's own area names, free
   * text from a short list the resident picks. Never an address.
   */
  areas: string[];
  /** uids of residents who have endorsed. Used for the count and "have I?". */
  endorsedBy: string[];
  endorsementCount: number;
  /** Set by the committee after they have actually spoken to the provider. */
  verified: boolean;
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: number;
  /** The resident who added the listing, and confirmed the provider agreed. */
  addedBy: string;
  addedByName: string;
  /** False blocks the write — see directoryService. */
  consentConfirmed: boolean;
  status: DirectoryStatus;
  createdAt: number;
  updatedAt?: number;
  // ── set when hidden or removed ──
  hiddenAt?: number;
  hiddenReason?: 'removal_requested' | 'reported' | 'committee';
  hiddenNote?: string;
  removedBy?: string;
  removedAt?: number;
}

/**
 * One endorsement per resident per listing, at `${listingId}_${uid}`.
 *
 * Endorsements, not stars. A 1 500-household suburb is too small for ratings:
 * one bad review ends a one-person business, and one grudge poisons it. The
 * area is stored so a listing can honestly say "recommended by 6 people in
 * Ext 7" — which is the thing a neighbour actually wants to know.
 */
export interface DirectoryEndorsement {
  id: string;
  listingId: string;
  uid: string;
  /** The endorser's area, e.g. "Ext 7". Shown aggregated, never per person. */
  area: string;
  createdAt: number;
}

/** "Recommended by 6 people in Ext 7" — built from the endorsements. */
export interface EndorsementSummary {
  total: number;
  byArea: { area: string; count: number }[];
}

// ════════════════════════════════════════════════════════════════════════════
// EVENTS
// ════════════════════════════════════════════════════════════════════════════

export type EventKind =
  | 'braai'
  | 'market'
  | 'kids'
  | 'cleanup'
  | 'meeting'
  | 'sport'
  | 'seasonal'
  | 'other';

export interface EventKindDescriptor {
  kind: EventKind;
  label: string;
  emoji: string;
  accentVar: string;
}

export const EVENT_KINDS: readonly EventKindDescriptor[] = [
  { kind: 'braai', label: 'Braai or street party', emoji: '🔥', accentVar: '--sx-maintenance' },
  { kind: 'market', label: 'Market day', emoji: '🛍️', accentVar: '--sx-finance' },
  { kind: 'kids', label: "Kids' morning", emoji: '🎈', accentVar: '--sx-event' },
  { kind: 'cleanup', label: 'Clean-up or planting', emoji: '🌳', accentVar: '--sx-success' },
  { kind: 'meeting', label: 'Meeting', emoji: '🪑', accentVar: '--sx-governance' },
  { kind: 'sport', label: 'Sport or walk', emoji: '🏃', accentVar: '--sx-security' },
  { kind: 'seasonal', label: 'Seasonal event', emoji: '🎃', accentVar: '--sx-halloween' },
  { kind: 'other', label: 'Something else', emoji: '📅', accentVar: '--sx-general' },
] as const;

export function eventKindInfo(kind: EventKind): EventKindDescriptor {
  return EVENT_KINDS.find((k) => k.kind === kind) ?? EVENT_KINDS[EVENT_KINDS.length - 1];
}

/**
 * `proposed` is how a resident gets an event onto the calendar: they fill the
 * same form the committee does, it lands as a proposal, and a committee member
 * approves it. Nothing a resident writes goes live unreviewed.
 */
export type EventStatus = 'proposed' | 'approved' | 'cancelled' | 'removed';

/**
 * Where an event sits relative to now. Derived from `startsAt`/`endsAt`, never
 * stored — which is the whole reason the old hardcoded Monster Walk was still
 * badged LIVE thirteen months after it happened.
 */
export type EventPhase = 'upcoming' | 'on_now' | 'past';

export interface CommunityEvent {
  id: string;
  title: string;
  /** One line for the card. */
  summary: string;
  /** The full description. Plain text, newlines kept. */
  description: string;
  kind: EventKind;
  /** ms since epoch. */
  startsAt: number;
  /** ms since epoch. Must be after `startsAt`. Drives expiry — no manual status. */
  endsAt: number;
  /** Plain words: "The park on Lark Road", "Outside 14 Sering Avenue". */
  location: string;
  status: EventStatus;
  /**
   * An in-app route for an event that has its own built pages, e.g.
   * `/events/halloween`. Absent for an ordinary event, which renders from
   * these fields alone.
   */
  href?: string;
  photoUrl?: string;
  /** Falls back to the kind's emoji. */
  emoji?: string;
  rsvpEnabled: boolean;
  /** Households who said yes. Incremented on RSVP. */
  rsvpCount: number;
  /** Heads pledged across those households — what the braai order is based on. */
  rsvpGuestCount: number;
  /** Optional cut-off for RSVPs. Defaults to `startsAt`. */
  rsvpClosesAt?: number;
  proposedBy: string;
  proposedByName: string;
  createdAt: number;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: number;
  declinedReason?: string;
  cancelledReason?: string;
  /** The committee member who declined or cancelled it. */
  decidedBy?: string;
  decidedByName?: string;
  updatedAt?: number;
}

/** Derive the phase. Everything in the UI that says "past" or "on now" uses this. */
export function eventPhase(event: CommunityEvent, now: number = Date.now()): EventPhase {
  if (now > event.endsAt) return 'past';
  if (now >= event.startsAt) return 'on_now';
  return 'upcoming';
}

export function rsvpOpen(event: CommunityEvent, now: number = Date.now()): boolean {
  if (!event.rsvpEnabled || event.status !== 'approved') return false;
  return now < (event.rsvpClosesAt ?? event.startsAt);
}

export type RsvpStatus = 'going' | 'maybe' | 'not_going';

export interface EventRsvp {
  id: string;
  eventId: string;
  uid: string;
  name: string;
  status: RsvpStatus;
  /** Heads, so the committee can order food. */
  adults: number;
  kids: number;
  /** e.g. "bringing a salad", "can help set up". */
  note?: string;
  createdAt: number;
  updatedAt?: number;
}

// ════════════════════════════════════════════════════════════════════════════
// PAGINATION
// ════════════════════════════════════════════════════════════════════════════

/**
 * A page of results with a real cursor.
 *
 * There is no pagination anywhere else in this codebase, and two hooks open
 * unbounded `onSnapshot` listeners that pull every document in a collection on
 * every navigation. The feed will be the largest collection in the app, so it
 * pages properly: `cursor` is the opaque Firestore document snapshot the next
 * query starts after, and `hasMore` is honest about whether there is one.
 */
export interface Page<T> {
  items: T[];
  /** Pass straight back into the same repository function. Opaque. */
  cursor: unknown | null;
  hasMore: boolean;
}

/** Posts per page in the feed. Small enough for a cracked phone on mobile data. */
export const FEED_PAGE_SIZE = 15;
