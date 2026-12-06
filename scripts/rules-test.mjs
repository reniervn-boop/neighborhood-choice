/**
 * Security rules test.
 *
 * The first automated test in this repository, and it is deliberately this
 * one: `firestore.rules` is the only real validator in the app. The browser
 * talks to Firestore directly, so every TypeScript check in `lib/validation`
 * can be skipped by anyone who opens the console. If a rule is wrong, nothing
 * else catches it.
 *
 * It runs against the local emulators and never touches the live project.
 *
 *   firebase emulators:start --only firestore,auth,storage
 *   npm run test:rules
 *
 * Add a case here whenever you change a rule. A denial you cannot explain is a
 * bug; a permission you did not mean to grant is worse.
 */
import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  getFirestore, connectFirestoreEmulator, doc, setDoc, updateDoc, getDoc,
  addDoc, collection, serverTimestamp,
} from 'firebase/firestore';

const cfg = { apiKey: 'fake-api-key', projectId: 'neighborhood-choice', authDomain: 'localhost' };

function client(name) {
  const app = initializeApp(cfg, name);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return { auth, db };
}

let pass = 0, fail = 0;
async function expect(label, fn, shouldAllow) {
  let allowed = true, err = null;
  try { await fn(); } catch (e) { allowed = false; err = e.code || e.message; }
  const ok = allowed === shouldAllow;
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${shouldAllow ? 'ALLOW' : 'DENY '}  ${label}${ok ? '' : `   <-- got ${allowed ? 'allowed' : 'denied: ' + err}`}`);
}

const A = client('a');
const B = client('b');
const anon = client('anon');

const ua = await createUserWithEmailAndPassword(A.auth, `a${Date.now()}@test.local`, 'Passw0rd!1');
const ub = await createUserWithEmailAndPassword(B.auth, `b${Date.now()}@test.local`, 'Passw0rd!1');
const uidA = ua.user.uid, uidB = ub.user.uid;

const baseUser = (uid) => ({
  uid, email: `${uid}@test.local`, name: 'Test Resident', unitBlock: '1 Test Street',
  streetAddress: '1 Test Street', verified: false, joinedAt: Date.now(), points: 0, badges: [],
  notificationPrefs: { realTime: true, weeklyDigest: false }, role: 'resident',
});

await expect('resident creates their own /users doc with role resident',
  () => setDoc(doc(A.db, 'users', uidA), baseUser(uidA)), true);
await expect('resident B creates their own /users doc',
  () => setDoc(doc(B.db, 'users', uidB), baseUser(uidB)), true);

// ── The three criticals ────────────────────────────────────────────────────
await expect('resident self-promotes to super_admin',
  () => updateDoc(doc(A.db, 'users', uidA), { role: 'super_admin' }), false);
await expect('resident awards themselves 10000 points',
  () => updateDoc(doc(A.db, 'users', uidA), { points: 10000 }), false);
await expect('resident marks themselves verified',
  () => updateDoc(doc(A.db, 'users', uidA), { verified: true }), false);
await expect('resident edits their own cell number',
  () => updateDoc(doc(A.db, 'users', uidA), { cell: '0821234567' }), true);
await expect('resident A reads resident B private record',
  () => getDoc(doc(A.db, 'users', uidB)).then(s => { if (!s.exists()) throw new Error('missing'); }), false);
await expect('resident reads their own private record',
  () => getDoc(doc(A.db, 'users', uidA)).then(s => { if (!s.exists()) throw new Error('missing'); }), true);

// ── publicProfiles must agree with /users ──────────────────────────────────
await expect('publicProfile mirrors the private record honestly',
  () => setDoc(doc(A.db, 'publicProfiles', uidA),
    { uid: uidA, name: 'Test Resident', firstName: 'Test', points: 0, badges: [], verified: false, updatedAt: Date.now() }), true);
await expect('publicProfile claims 9999 points the private record does not have',
  () => setDoc(doc(A.db, 'publicProfiles', uidA),
    { uid: uidA, name: 'Test Resident', firstName: 'Test', points: 9999, badges: [], verified: false, updatedAt: Date.now() }), false);

// ── Community feed (A6 shapes) ─────────────────────────────────────────────
const post = (author) => ({
  authorId: author, authorName: 'Test Resident', kind: 'sighting', title: 'Gate left open on Lark Road',
  body: 'The gate at the park is standing open.', street: 'Lark Road', status: 'live',
  createdAt: serverTimestamp(), commentCount: 0, reactionCount: 0, pinned: false, reportCount: 0,
});
let postId = null;
await expect('resident posts to the neighbour feed',
  async () => { const r = await addDoc(collection(A.db, 'posts'), post(uidA)); postId = r.id; }, true);
await expect('resident posts as someone else',
  () => addDoc(collection(A.db, 'posts'), post(uidB)), false);
await expect('resident posts already marked removed',
  () => addDoc(collection(A.db, 'posts'), { ...post(uidA), status: 'removed' }), false);
await expect('resident pins their own post indefinitely (no pinnedUntil)',
  () => addDoc(collection(A.db, 'posts'), { ...post(uidA), pinned: true }), false);
await expect('neighbour bumps the comment counter by one',
  () => updateDoc(doc(B.db, 'posts', postId), { commentCount: 1 }), true);
await expect('neighbour rewrites the body of someone else post',
  () => updateDoc(doc(B.db, 'posts', postId), { body: 'hacked' }), false);

// ── Directory: consent and the takedown path ───────────────────────────────
const listing = { trade: 'plumber', name: 'Test Plumber', phone: '0821234567',
  description: 'Fixes geysers', areas: ['Ext 7'], endorsedBy: [], endorsementCount: 0,
  verified: false, addedBy: uidA, addedByName: 'Test Resident', consentConfirmed: true,
  status: 'live', createdAt: serverTimestamp() };
let listingId = null;
await expect('resident adds a trade listing with consent confirmed',
  async () => { const r = await addDoc(collection(A.db, 'directory'), listing); listingId = r.id; }, true);
await expect('resident adds a listing WITHOUT confirming consent',
  () => addDoc(collection(A.db, 'directory'), { ...listing, consentConfirmed: false }), false);
await expect('resident adds a listing pre-marked verified by the committee',
  () => addDoc(collection(A.db, 'directory'), { ...listing, verified: true }), false);
await expect('any resident takes a listing down immediately (hidden)',
  () => updateDoc(doc(B.db, 'directory', listingId), { status: 'hidden', hiddenAt: Date.now(), hiddenReason: 'asked_to' }), true);
await expect('a resident marks a listing committee-verified',
  () => updateDoc(doc(B.db, 'directory', listingId), { verified: true }), false);

// ── Notification broadcasts: the fake-emergency hole ───────────────────────
const queued = (extra) => ({ title: 'Test', body: 'Test body', status: 'queued', attempts: 0,
  createdAt: serverTimestamp(), createdBy: uidA, ...extra });
await expect('resident broadcasts on the neighbour feed topic',
  () => addDoc(collection(A.db, 'notificationQueue'), queued({ topic: 'community' })), true);
await expect('resident broadcasts an ARMED ROBBERY alert to the whole suburb',
  () => addDoc(collection(A.db, 'notificationQueue'), queued({ topic: 'alerts' })), false);
await expect('resident broadcasts on the city topic',
  () => addDoc(collection(A.db, 'notificationQueue'), queued({ topic: 'city' })), false);
await expect('resident notifies one named neighbour',
  () => addDoc(collection(A.db, 'notificationQueue'), queued({ uid: uidB })), true);
await expect('resident forges the author of a broadcast',
  () => addDoc(collection(A.db, 'notificationQueue'), queued({ topic: 'community', createdBy: uidB })), false);

// ── The audit trail is append-only ─────────────────────────────────────────
await expect('resident records a moderation event as a committee member',
  () => addDoc(collection(A.db, 'moderationEvents'), { targetType: 'post', targetId: postId,
    action: 'removed', actorId: uidA, actorName: 'Test', actorRole: 'committee', createdAt: serverTimestamp() }), false);
await expect('resident records their own report in the trail',
  () => addDoc(collection(A.db, 'moderationEvents'), { targetType: 'post', targetId: postId,
    action: 'reported', actorId: uidA, actorName: 'Test', actorRole: 'resident', createdAt: serverTimestamp() }), true);

// ── The public Scoreboard ──────────────────────────────────────────────────
await expect('a signed-out visitor reads the public Scoreboard figures',
  () => getDoc(doc(anon.db, 'publicStats', 'scoreboard')), true);
await expect('a resident rewrites the public Scoreboard figures',
  () => setDoc(doc(A.db, 'publicStats', 'scoreboard'), { totalReports: 9999 }), false);

// ── AGM votes: a voter can read their own, and only their own ─────────────
//
// These exist because the `read: if isCommittee()` rule did not merely hide a
// badge — it broke voting outright. hasVoted() does a getDoc, which threw
// permission-denied for every resident, and the vote page awaited it with no
// catch, so the button stuck and no vote was ever cast.
// The vote rules consult the AGM's own voting window via get(), so the AGM
// document has to exist or every create fails with a null-dereference rather
// than a clean deny. Residents cannot create one, so it is seeded through the
// emulator's REST API, which bypasses rules for the `owner` token.
const agmId = `agm_${Date.now()}`;
const nowMs = Date.now();
const seedRes = await fetch(
  `http://127.0.0.1:8080/v1/projects/${cfg.projectId}/databases/(default)/documents/agmWindows?documentId=${agmId}`,
  {
    method: 'POST',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        status: { stringValue: 'voting_open' },
        votingOpenAt: { integerValue: String(nowMs - 3_600_000) },
        votingCloseAt: { integerValue: String(nowMs + 3_600_000) },
      },
    }),
  },
);
if (!seedRes.ok) {
  throw new Error(`could not seed agmWindows/${agmId}: ${seedRes.status}`);
}

const voteId = `${agmId}_Chairperson_${uidA}hash`;
await expect('resident casts a vote with castBy set to themselves',
  () => setDoc(doc(A.db, 'votes', voteId), { agmId, position: 'Chairperson',
    addressHash: `${uidA}hash`, nomineeId: 'nom1', castAt: Date.now(), castBy: uidA }), true);
await expect('the voter reads back their own vote (hasVoted)',
  () => getDoc(doc(A.db, 'votes', voteId)), true);
await expect('a neighbour reads that vote, knowing the document id',
  () => getDoc(doc(B.db, 'votes', voteId)), false);
await expect('a signed-out visitor reads a vote',
  () => getDoc(doc(anon.db, 'votes', voteId)), false);
await expect('a neighbour overwrites that vote',
  () => updateDoc(doc(B.db, 'votes', voteId), { nomineeId: 'nom2' }), false);

await signOut(A.auth); await signOut(B.auth);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
