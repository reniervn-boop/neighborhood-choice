import type { MembershipStatus, UserRole } from '@/lib/types';

// ─── Role allowlists ──────────────────────────────────────────────────────────

/**
 * Every role this app recognises. Anything not in here is not a role, and must
 * be treated as "no privileges" rather than "not a resident, so probably
 * staff" — which is what the old `role !== 'resident'` check did.
 */
export const ALL_ROLES: readonly UserRole[] = [
  'resident',
  'committee',
  'admin',
  'super_admin',
];

/** Roles that may see and use the committee tooling. */
export const STAFF_ROLES: readonly UserRole[] = ['admin', 'committee', 'super_admin'];

/** Roles that may act for the committee (approve, moderate, publish). */
export const COMMITTEE_ROLES: readonly UserRole[] = ['committee', 'super_admin'];

/**
 * Explicit allowlist check.
 *
 * `role` is deliberately typed `string | undefined`: the value comes out of a
 * Firestore document, so at runtime it can be anything at all — a typo, a
 * legacy value, `null`, or a field that was never written. Every one of those
 * must answer "no".
 */
export function isStaffRole(role: string | undefined | null): boolean {
  return !!role && (STAFF_ROLES as readonly string[]).includes(role);
}

export function isCommitteeRole(role: string | undefined | null): boolean {
  return !!role && (COMMITTEE_ROLES as readonly string[]).includes(role);
}

export function isSuperAdminRole(role: string | undefined | null): boolean {
  return role === 'super_admin';
}

/** A known role, or 'resident' when the stored value is not one we recognise. */
export function normaliseRole(role: string | undefined | null): UserRole {
  return (ALL_ROLES as readonly string[]).includes(role ?? '')
    ? (role as UserRole)
    : 'resident';
}

// ─── Public profiles ──────────────────────────────────────────────────────────

/**
 * The only slice of a resident's record that any signed-in neighbour may read.
 *
 * `users/{uid}` holds an email address, a cell number, a physical address, an
 * erf number and a link to a proof-of-residency document. None of that belongs
 * on a leaderboard. The leaderboard, the community feed and the committee
 * roster read this document instead.
 *
 * Kept in sync by lib/services/userService.ts on every profile or points
 * change, and the Firestore rules refuse a write here that disagrees with
 * `users/{uid}` — so nobody can hand themselves points or a verified tick.
 */
export interface PublicProfile {
  uid: string;
  /** Display name, as the resident entered it. */
  name: string;
  /** First name only, for greetings and tight leaderboard rows. */
  firstName: string;
  points: number;
  badges: string[];
  /** True once the committee has confirmed they live in Sundowner Ext 7. */
  verified: boolean;
  updatedAt?: number;
}

/**
 * The address to show for a resident.
 *
 * New sign-ups store a street address. Everyone who joined before that has it
 * in `unitBlock`, which the signup form used to label "Unit / Block" — a field
 * that never made sense here: Sundowner Ext 7 is freestanding houses on public
 * streets, and the app's own Governance page says the association is "not a
 * homeowners' association, body corporate or estate".
 *
 * New records write both fields with the same value, so screens that still
 * read `unitBlock` keep working while they are migrated.
 */
export function addressOf(
  record: { streetAddress?: string; unitBlock?: string } | null | undefined,
): string {
  return record?.streetAddress?.trim() || record?.unitBlock?.trim() || '';
}

/** Derive a first name without ever guessing at a surname. */
export function firstNameOf(name: string | undefined | null): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return 'Resident';
  return trimmed.split(/\s+/)[0];
}

// ─── Audit log ────────────────────────────────────────────────────────────────

/**
 * A privileged change, written to `adminActions`. Append-only in the rules:
 * once it is written, nobody can edit or delete it from the app.
 */
export type AdminActionType =
  | 'role_change'
  | 'membership_status_change'
  | 'portfolio_change'
  | 'board_membership_change'
  | 'resident_verified';

export interface AdminAction {
  id?: string;
  action: AdminActionType;
  /** uid of the staff member who made the change. */
  actorId: string;
  actorName?: string;
  targetUserId: string;
  targetName?: string;
  /** Previous value, as a short display string. */
  before?: string;
  /** New value, as a short display string. */
  after?: string;
  note?: string;
  createdAt: number;
}

/** Signup/profile fields that a resident owns on their own record. */
export interface ResidentEditableProfile {
  name?: string;
  cell?: string;
  suburb?: string;
  /**
   * Street address, e.g. "14 Hornbill Street".
   *
   * Sundowner Ext 7 is freestanding houses on public streets — it is not a
   * body corporate or an estate — so there is no unit or block to give. The
   * legacy `unitBlock` field is still read for residents who signed up before
   * this changed.
   */
  streetAddress?: string;
  erfNumber?: string;
  physicalAddress?: string;
  proofOfResidency?: string;
  /** When the resident accepted the privacy notice (POPIA). */
  popiaConsentAt?: number;
}

export type { MembershipStatus, UserRole };
