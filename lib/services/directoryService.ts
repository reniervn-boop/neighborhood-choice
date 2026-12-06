/**
 * The trusted trades and help directory.
 *
 * The young-family persona said this was the one thing they would pay a
 * membership for, and the app did not have it: a plumber, an electrician, a
 * gardener, a domestic worker, a babysitter, with a name, a number, and
 * "recommended by 6 people in Ext 7".
 *
 * Two decisions worth knowing about before you change anything here.
 *
 * **Endorsements, not stars.** A 1 500-household suburb is too small for
 * ratings. One bad review ends a one-person business and one grudge poisons
 * it, and nobody can appeal a two-star average. A count of neighbours who are
 * prepared to put their name to someone carries the same information and none
 * of the damage.
 *
 * **The listed person comes first.** Most of the people in this directory did
 * not sign up for it. There is no address field in the data model, the
 * resident adding a listing has to confirm they asked, and one tap hides a
 * listing with no committee step in between. A directory that cannot be left
 * is a database, and a residents' association has no business running one.
 */

import { withTimeout } from '@/lib/utils/async';
import * as repo from '@/lib/repositories/directoryRepository';
import * as postRepo from '@/lib/repositories/postRepository';
import { checkContent, ModeratorIdentity, ServiceResult } from '@/lib/services/postService';
import {
  DirectoryListing,
  EndorsementSummary,
  Trade,
  TRADES,
  tradeInfo,
} from '@/lib/types/community';

/** Areas a resident can say a provider works in. Suburb's own names, no addresses. */
export const DIRECTORY_AREAS: readonly string[] = [
  'Ext 1',
  'Ext 2',
  'Ext 3',
  'Ext 4',
  'Ext 5',
  'Ext 6',
  'Ext 7',
  'Ext 8',
  'The whole suburb',
];

// ─── adding a listing ────────────────────────────────────────────────────────

export interface AddListingInput {
  trade: Trade;
  name: string;
  phone: string;
  whatsapp?: string;
  description: string;
  areas: string[];
  addedBy: string;
  addedByName: string;
  /** The resident ticking "I asked them and they are happy to be listed". */
  consentConfirmed: boolean;
  /** The resident's own area, so their automatic first endorsement counts. */
  endorserArea?: string;
}

/** SA mobile or landline: 10 digits starting 0, spaces and dashes allowed. */
function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  if (/^0\d{9}$/.test(digits)) return digits;
  if (/^\+27\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  return null;
}

export function formatPhone(phone: string): string {
  if (/^0\d{9}$/.test(phone)) return `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`;
  return phone;
}

export async function addListing(
  input: AddListingInput,
): Promise<ServiceResult<{ id: string }>> {
  const name = input.name.trim();
  const description = input.description.trim();

  if (name.length < 2) return { error: 'Who is it? A first name is enough.' };
  if (name.length > 60) return { error: 'That name is too long.' };
  if (description.length < 10) {
    return { error: 'Say in a line what they do and how they were to deal with.' };
  }
  if (description.length > 600) return { error: 'Keep it under 600 characters.' };
  if (input.areas.length === 0) return { error: 'Pick at least one area they work in.' };
  if (!input.consentConfirmed) {
    return {
      error:
        'Please ask them first. We only list someone who knows they are being listed and is happy with it.',
    };
  }

  const phone = normalisePhone(input.phone);
  if (!phone) return { error: 'That number does not look right. Use 0XX XXX XXXX.' };

  const whatsapp = input.whatsapp?.trim() ? normalisePhone(input.whatsapp) : undefined;
  if (input.whatsapp?.trim() && !whatsapp) {
    return { error: 'That WhatsApp number does not look right.' };
  }

  // Same rule as the feed: nobody gets described by race, here either.
  const check = checkContent(`${name} ${description}`);
  if (!check.ok) return { error: check.message, contentCheck: check };

  const id = await repo.createListing({
    trade: input.trade,
    name,
    phone,
    whatsapp: whatsapp ?? undefined,
    description,
    areas: input.areas,
    addedBy: input.addedBy,
    addedByName: input.addedByName,
    consentConfirmed: true,
    status: 'live',
  });

  // The resident who added them is, by definition, recommending them.
  try {
    await repo.addEndorsement(id, input.addedBy, input.endorserArea ?? 'The whole suburb');
  } catch {
    /* the listing exists; the endorsement can be added again by hand */
  }

  return { id };
}

// ─── reading and searching ───────────────────────────────────────────────────

export async function fetchDirectory(): Promise<DirectoryListing[]> {
  return withTimeout(repo.getLiveListings());
}

export async function fetchListing(id: string): Promise<DirectoryListing | null> {
  return withTimeout(repo.getListing(id));
}

export async function fetchEndorsementSummary(id: string): Promise<EndorsementSummary> {
  return withTimeout(repo.getEndorsementSummary(id));
}

export async function fetchListingsNeedingAttention(): Promise<DirectoryListing[]> {
  return withTimeout(repo.getListingsNeedingAttention());
}

/**
 * The app's first search box.
 *
 * There is no search anywhere else in this codebase and no search service in
 * the stack, so this filters the one bounded read of live listings in the
 * browser. At this suburb's size that is not a compromise — it is instant,
 * works offline off the Firestore cache, and matches on the trade's synonyms
 * so "geyser" finds a plumber and "bakkie" finds removals.
 */
export function searchListings(
  listings: DirectoryListing[],
  term: string,
  trade?: Trade,
): DirectoryListing[] {
  const scoped = trade ? listings.filter((l) => l.trade === trade) : listings;
  const needle = term.trim().toLowerCase();
  if (!needle) return scoped;

  return scoped.filter((listing) => {
    const info = tradeInfo(listing.trade);
    const haystack = [
      listing.name,
      listing.description,
      info.label,
      ...info.synonyms,
      ...listing.areas,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

/** Which trades actually have someone in them — used for the filter chips. */
export function tradesPresent(listings: DirectoryListing[]): Trade[] {
  const present = new Set(listings.map((l) => l.trade));
  return TRADES.filter((t) => present.has(t.trade)).map((t) => t.trade);
}

// ─── endorsing ───────────────────────────────────────────────────────────────

export async function endorse(
  listing: DirectoryListing,
  uid: string,
  area: string,
): Promise<ServiceResult<{ ok: true }>> {
  if (listing.addedBy === uid && listing.endorsedBy.includes(uid)) {
    return { error: 'You added this listing, so your recommendation is already counted.' };
  }
  if (listing.endorsedBy.includes(uid)) {
    return { error: 'You have already recommended them.' };
  }
  await repo.addEndorsement(listing.id, uid, area);
  return { ok: true };
}

export async function withdrawEndorsement(
  listing: DirectoryListing,
  uid: string,
): Promise<void> {
  if (!listing.endorsedBy.includes(uid)) return;
  await repo.removeEndorsement(listing.id, uid);
}

// ─── the removal path ────────────────────────────────────────────────────────

/**
 * Hides a listing immediately, on anybody's word.
 *
 * No committee approval, no waiting, no form. The person whose number is on
 * the listing may well not have an account here, so whoever is holding the
 * phone gets to act: a plumber standing in a resident's kitchen saying "please
 * take me off that app" has to be able to see it happen.
 *
 * It is hidden rather than removed, so if it turns out to be somebody being
 * spiteful the committee can see what happened and put it back. Hidden first,
 * discussed second — never the other way round.
 */
export async function requestRemoval(args: {
  listing: DirectoryListing;
  requestedBy: string;
  requestedByName: string;
  note?: string;
}): Promise<void> {
  const { listing, requestedBy, requestedByName, note } = args;

  await repo.updateListing(listing.id, {
    status: 'hidden',
    hiddenAt: Date.now(),
    hiddenReason: 'removal_requested',
    hiddenNote: note?.trim() || undefined,
  });

  await postRepo.logModerationEvent({
    targetType: 'directory',
    targetId: listing.id,
    action: 'hidden',
    note: note?.trim() || 'Removal requested — hidden straight away.',
    actorId: requestedBy,
    actorName: requestedByName,
    actorRole: 'resident',
  });
}

// ─── committee actions ───────────────────────────────────────────────────────

/**
 * The committee-verified badge.
 *
 * It means a committee member has actually spoken to this person and checked
 * they are who the listing says — not that the committee vouches for the work.
 * The UI says so in those words, because a badge residents misread is worse
 * than no badge.
 */
export async function setVerified(
  listing: DirectoryListing,
  moderator: ModeratorIdentity,
  verified: boolean,
): Promise<void> {
  await repo.updateListing(listing.id, {
    verified,
    verifiedBy: verified ? moderator.uid : null,
    verifiedByName: verified ? moderator.name : null,
    verifiedAt: verified ? Date.now() : null,
  });
  await postRepo.logModerationEvent({
    targetType: 'directory',
    targetId: listing.id,
    action: verified ? 'verified' : 'unverified',
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
}

/** Takes a hidden listing off for good. Still a status change — the record stays. */
export async function confirmRemoval(
  listing: DirectoryListing,
  moderator: ModeratorIdentity,
  note?: string,
): Promise<void> {
  await repo.updateListing(listing.id, {
    status: 'removed',
    removedBy: moderator.uid,
    removedAt: Date.now(),
  });
  await postRepo.logModerationEvent({
    targetType: 'directory',
    targetId: listing.id,
    action: 'removed',
    note: note?.trim() || undefined,
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
}

/** Puts a listing hidden in bad faith back. */
export async function restoreListing(
  listing: DirectoryListing,
  moderator: ModeratorIdentity,
  note?: string,
): Promise<void> {
  await repo.updateListing(listing.id, {
    status: 'live',
    hiddenAt: null,
    hiddenReason: null,
    hiddenNote: null,
  });
  await postRepo.logModerationEvent({
    targetType: 'directory',
    targetId: listing.id,
    action: 'restored',
    note: note?.trim() || undefined,
    actorId: moderator.uid,
    actorName: moderator.name,
    actorRole: 'committee',
  });
}
