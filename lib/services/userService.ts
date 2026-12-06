import { auth, db } from '@/lib/firebase/config';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  addDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from 'firebase/firestore';
import { User } from '@/lib/types';
import {
  AdminAction,
  AdminActionType,
  PublicProfile,
  ResidentEditableProfile,
  firstNameOf,
} from '@/lib/types/auth';

const USERS = 'users';
const PUBLIC_PROFILES = 'publicProfiles';
const ADMIN_ACTIONS = 'adminActions';

/** Firestore rejects `undefined`; drop those keys before every write. */
function defined(data: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}

// ═══════════════════════════════════════════════════════════════════════════════
// Public profiles
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Build the public slice of a resident's record.
 *
 * Note what is NOT here: email, cell, street address, erf number,
 * proof-of-residency URL, role, membership status. The leaderboard and the
 * community feed only ever need a name and a score.
 */
function toPublicProfile(uid: string, source: Partial<User>): PublicProfile {
  const name = source.name ?? '';
  return {
    uid,
    name,
    firstName: firstNameOf(name),
    points: source.points ?? 0,
    badges: source.badges ?? [],
    verified: source.verified ?? false,
    updatedAt: Date.now(),
  };
}

/**
 * Mirror `users/{uid}` into `publicProfiles/{uid}`.
 *
 * Backfill-safe in both directions: it re-reads the private record rather than
 * trusting whatever the caller had in hand, and it creates the public document
 * if it was never written (which is every resident who signed up before this
 * collection existed). The Firestore rules refuse a write here that disagrees
 * with `users/{uid}`, so this is the only way the document can be kept honest.
 *
 * Never throws. A leaderboard row that is a minute stale is not worth failing
 * a profile save over — but it is worth a console error, because a mirror that
 * silently stops updating is a bug someone needs to see.
 */
export async function syncPublicProfile(
  userId: string,
  known?: Partial<User>,
): Promise<void> {
  try {
    let source = known;
    if (!source || source.name === undefined || source.points === undefined) {
      const snapshot = await getDoc(doc(db, USERS, userId));
      if (!snapshot.exists()) return;
      source = snapshot.data() as Partial<User>;
    }
    await setDoc(doc(db, PUBLIC_PROFILES, userId), toPublicProfile(userId, source));
  } catch (err) {
    console.error(`Could not update publicProfiles/${userId}:`, err);
  }
}

export async function getPublicProfile(userId: string): Promise<PublicProfile | null> {
  const snapshot = await getDoc(doc(db, PUBLIC_PROFILES, userId));
  if (!snapshot.exists()) return null;
  return { uid: snapshot.id, ...(snapshot.data() as Omit<PublicProfile, 'uid'>) };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Audit log
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Record a privileged change in `adminActions`.
 *
 * The collection is append-only in the rules: staff can add an entry and read
 * the log, but nobody can edit or remove an entry from the app. Before this,
 * `allow write: if isStaff()` let the people the log exists to hold
 * accountable rewrite it.
 *
 * Deliberately does not throw. The change it describes has already been
 * written; failing the caller now would tell a committee member their action
 * did not happen when it did. A failure here is loud in the console instead,
 * and almost always means the actor is not actually staff — in which case the
 * change itself was rejected too.
 */
async function logAdminAction(
  entry: Omit<AdminAction, 'id' | 'actorId' | 'createdAt'> & { actorId?: string },
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) {
    console.error('Audit entry skipped — no signed-in actor:', entry.action);
    return;
  }
  try {
    await addDoc(
      collection(db, ADMIN_ACTIONS),
      defined({
        action: entry.action,
        actorId: actor.uid,
        actorName: actor.displayName ?? actor.email ?? undefined,
        targetUserId: entry.targetUserId,
        targetName: entry.targetName,
        before: entry.before,
        after: entry.after,
        note: entry.note,
        createdAt: Date.now(),
      }),
    );
  } catch (err) {
    console.error(`Audit write failed for ${entry.action} on ${entry.targetUserId}:`, err);
  }
}

/** The audit trail, newest first. Staff only — the rules enforce it. */
export async function getAdminActions(limitCount = 200): Promise<AdminAction[]> {
  const snapshot = await getDocs(
    query(collection(db, ADMIN_ACTIONS), orderBy('createdAt', 'desc'), limit(limitCount)),
  );
  return snapshot.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAction, 'id'>) }));
}

// ═══════════════════════════════════════════════════════════════════════════════
// Users
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * What the signup form hands us.
 *
 * `ResidentEditableProfile` is mixed in because `streetAddress` and
 * `popiaConsentAt` are new this round and `lib/types.ts` is shared — no single
 * agent may edit it. See HANDOFF-A1.md: both fields should move onto `User`
 * once the build is integrated.
 */
export type NewUserInput = Omit<User, 'uid' | 'joinedAt'> & ResidentEditableProfile;

export async function createUser(
  userId: string,
  userData: NewUserInput,
): Promise<void> {
  const record: User & ResidentEditableProfile = {
    ...userData,
    uid: userId,
    // Pinned here as well as in the rules. A signup form must never be able to
    // decide a role, a verification state or a starting score.
    role: 'resident',
    verified: false,
    points: 0,
    badges: [],
    membershipStatus: 'non-paying',
    canVote: false,
    canStandForOffice: false,
    joinedAt: Timestamp.now().toMillis(),
  };

  await setDoc(doc(db, USERS, userId), defined(record));
  await syncPublicProfile(userId, record);
}

export async function getUser(userId: string): Promise<User | null> {
  const docSnapshot = await getDoc(doc(db, USERS, userId));
  if (docSnapshot.exists()) {
    return docSnapshot.data() as User;
  }
  return null;
}

/**
 * A resident editing their own details.
 *
 * The field list is the same one the Firestore rules whitelist, so a mistake
 * here surfaces as a rejected write rather than a silent privilege change.
 */
export async function updateResidentProfile(
  userId: string,
  data: ResidentEditableProfile,
): Promise<void> {
  const payload = defined({ ...data, updatedAt: Date.now() });
  await updateDoc(doc(db, USERS, userId), payload);
  await syncPublicProfile(userId);
}

export async function updateUserPoints(userId: string, pointsToAdd: number): Promise<void> {
  const userRef = doc(db, USERS, userId);
  const userDoc = await getDoc(userRef);
  if (!userDoc.exists()) return;

  const currentPoints = (userDoc.data().points as number) || 0;
  await updateDoc(userRef, { points: currentPoints + pointsToAdd });
  await syncPublicProfile(userId);
}

export async function awardBadgeToUser(userId: string, badgeId: string): Promise<void> {
  const userRef = doc(db, USERS, userId);
  const userDoc = await getDoc(userRef);
  if (!userDoc.exists()) return;

  const currentBadges = (userDoc.data().badges as string[]) || [];
  if (currentBadges.includes(badgeId)) return;

  await updateDoc(userRef, { badges: [...currentBadges, badgeId] });
  await syncPublicProfile(userId);
}

/**
 * The leaderboard.
 *
 * Reads `publicProfiles`, not `users`. The old query listed the whole resident
 * register — email, cell number, physical address, erf number and
 * proof-of-residency link for every household — to put ten names and ten
 * numbers on a screen.
 */
export async function getLeaderboard(limitCount = 10): Promise<PublicProfile[]> {
  const q = query(
    collection(db, PUBLIC_PROFILES),
    where('verified', '==', true),
    orderBy('points', 'desc'),
    limit(limitCount),
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({
    uid: d.id,
    ...(d.data() as Omit<PublicProfile, 'uid'>),
  }));
}

/*
 * `updateNotificationPrefs()` lived here. Removed: A2 replaced the two dead
 * toggles it wrote (`notificationPrefs.realTime` / `.weeklyDigest`) with real
 * per-topic subscriptions in `pushTokens/{uid}.topics`, driven by
 * `lib/services/notificationService.ts`. Nothing called it any more.
 *
 * The `notificationPrefs` field itself is still on `User` and still written at
 * signup, so old documents stay readable — see HANDOFF-A1.md for the cleanup.
 */

/**
 * Confirm that a resident lives in Sundowner Ext 7.
 *
 * Staff-only in the rules, logged to the audit trail, and mirrored to the
 * public profile so the verified tick appears on the leaderboard.
 */
export async function verifyUser(userId: string): Promise<void> {
  const before = await getUser(userId);
  await updateDoc(doc(db, USERS, userId), { verified: true });
  await syncPublicProfile(userId);
  await logAdminAction({
    action: 'resident_verified',
    targetUserId: userId,
    targetName: before?.name,
    before: before?.verified ? 'verified' : 'not verified',
    after: 'verified',
  });
}

/**
 * All committee / BOD / admin members.
 *
 * Staff-only: this reads `users`, because a portfolio and a board flag are not
 * part of the public profile shape. The resident-facing governance roster needs
 * a public source — see HANDOFF-A1.md.
 */
export async function getStaffMembers(): Promise<User[]> {
  const q = query(
    collection(db, USERS),
    where('role', 'in', ['committee', 'super_admin', 'admin']),
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data() as User);
}

/** The Master Residents Register. Staff only — the rules enforce it. */
export async function getAllUsers(limitCount = 1000): Promise<User[]> {
  const q = query(collection(db, USERS), orderBy('name'), limit(limitCount));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => d.data() as User);
}

/** Assign role, portfolio and BOD membership (committee management). */
export async function updateUserGovernance(
  userId: string,
  data: { role?: User['role']; portfolio?: string; isBoardMember?: boolean },
): Promise<void> {
  const before = await getUser(userId);

  const payload: Record<string, unknown> = {};
  if (data.role !== undefined) payload.role = data.role;
  if (data.portfolio !== undefined) payload.portfolio = data.portfolio;
  if (data.isBoardMember !== undefined) payload.isBoardMember = data.isBoardMember;
  if (Object.keys(payload).length === 0) return;

  await updateDoc(doc(db, USERS, userId), payload);

  // One audit entry per thing that actually changed, so the log reads as a
  // history rather than a diff someone has to decode.
  const entries: { action: AdminActionType; before?: string; after?: string }[] = [];
  if (data.role !== undefined && data.role !== before?.role) {
    entries.push({ action: 'role_change', before: before?.role, after: data.role });
  }
  if (data.portfolio !== undefined && data.portfolio !== before?.portfolio) {
    entries.push({
      action: 'portfolio_change',
      before: before?.portfolio || '(none)',
      after: data.portfolio || '(none)',
    });
  }
  if (data.isBoardMember !== undefined && data.isBoardMember !== before?.isBoardMember) {
    entries.push({
      action: 'board_membership_change',
      before: before?.isBoardMember ? 'on the board' : 'not on the board',
      after: data.isBoardMember ? 'on the board' : 'not on the board',
    });
  }

  for (const entry of entries) {
    await logAdminAction({ ...entry, targetUserId: userId, targetName: before?.name });
  }
}

/** Update a member's membership status / voting rights (Constitution enforcement). */
export async function updateMembershipStatus(
  userId: string,
  data: {
    membershipStatus?: User['membershipStatus'];
    canVote?: boolean;
    canStandForOffice?: boolean;
    lastFeePaymentDate?: number;
    feeDueDate?: number;
  },
): Promise<void> {
  const before = await getUser(userId);
  const payload = defined(data);
  if (Object.keys(payload).length === 0) return;

  await updateDoc(doc(db, USERS, userId), payload);

  if (data.membershipStatus !== undefined && data.membershipStatus !== before?.membershipStatus) {
    await logAdminAction({
      action: 'membership_status_change',
      targetUserId: userId,
      targetName: before?.name,
      before: before?.membershipStatus ?? 'non-paying',
      after: data.membershipStatus,
      note:
        data.canVote === undefined
          ? undefined
          : data.canVote
            ? 'voting rights granted'
            : 'voting rights withdrawn',
    });
  }
}

/**
 * Look a resident up by invite code.
 *
 * Staff only. This is a query across `users`, and `users` is no longer readable
 * by residents — so it cannot be used to pre-validate a code on the signup
 * form, where the person is not signed in yet. Codes are now recorded at
 * signup and confirmed by the committee. See HANDOFF-A1.md.
 */
export async function getUserByInviteCode(inviteCode: string): Promise<User | null> {
  const q = query(collection(db, USERS), where('inviteCode', '==', inviteCode));
  const snapshot = await getDocs(q);

  if (snapshot.docs.length > 0) {
    return snapshot.docs[0].data() as User;
  }
  return null;
}
