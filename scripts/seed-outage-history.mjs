/**
 * Seed six months of analysed ward-WhatsApp history into Firestore.
 *
 * Source: exports of the Ward 134 councillor group and the Sundowner X7
 * community chat, parsed and clustered offline. The analysis lives in
 * data-private/, which is gitignored because it contains real residents'
 * names, addresses and cell numbers and THIS REPOSITORY IS PUBLIC.
 *
 * Three collections, and the split is the whole point:
 *
 *   outageIncidents    clustered incidents — category, dates, streets, status
 *   outageEscalations  the formal escalations, with names and addresses
 *   outageContacts     cell numbers ONLY, readable by super_admin alone
 *
 * Phone numbers are never written to the first two. Firestore gates documents,
 * not fields, so a number sitting on an otherwise-public document would be
 * readable by every signed-in resident regardless of what the UI rendered.
 *
 * Run it as a super_admin — the rules refuse anyone else:
 *
 *   node scripts/seed-outage-history.mjs
 *
 * It prompts for the email and password rather than reading them from the
 * environment, so a super_admin credential never lands in a shell history or
 * a dotfile.
 */

import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, doc, writeBatch } from 'firebase/firestore';

const HISTORY = 'data-private/outage-history.json';
const CONTACTS = 'data-private/outage-contacts.json';

function env(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing ${name}. Run this with the app's .env.local loaded:`);
    console.error('  set -a && source .env.local && set +a && node scripts/seed-outage-history.mjs');
    process.exit(1);
  }
  return v;
}

async function ask(prompt, hidden = false) {
  const rl = createInterface({ input: stdin, output: stdout, terminal: true });
  if (!hidden) {
    const a = await rl.question(prompt);
    rl.close();
    return a.trim();
  }
  // Suppress echo for the password. readline/promises has no native hidden
  // mode, so mute the output stream while it is being typed.
  const onData = (c) => {
    if (c.toString() === '\r' || c.toString() === '\n') return;
    stdout.write('');
  };
  stdout.write(prompt);
  rl.output.write = () => {};
  stdin.on('data', onData);
  const a = await rl.question('');
  stdin.off('data', onData);
  rl.close();
  stdout.write('\n');
  return a.trim();
}

/** Firestore caps a batch at 500 writes. */
async function commitAll(db, items, path, toDoc) {
  let written = 0;
  for (let i = 0; i < items.length; i += 400) {
    const batch = writeBatch(db);
    for (const item of items.slice(i, i + 400)) {
      batch.set(doc(db, path, item.id), toDoc(item));
    }
    await batch.commit();
    written += Math.min(400, items.length - i);
    process.stdout.write(`\r  ${path}: ${written}/${items.length}`);
  }
  process.stdout.write('\n');
}

/**
 * A South African number, however WhatsApp dressed it up.
 *
 * Exports wrap numbers in bidirectional formatting marks (U+202A…U+202E) and
 * sometimes use non-breaking spaces, so the marks are stripped before the test
 * rather than matched around. An earlier Python version of this check tested
 * JSON.stringify's ASCII-escaped output, where those marks become the literal
 * text "\u202a" and silently break the match — it passed a record whose
 * `reportedBy` was a phone number. This guard caught it. Keep it strict.
 */
const PHONE = /(?:\+?27|0)[\s\u00a0]?[6-8][0-9][\s\u00a0]?[0-9]{3}[\s\u00a0]?[0-9]{4}/;
const stripMarks = (s) => s.replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '');

async function main() {
  const history = JSON.parse(readFileSync(HISTORY, 'utf8'));
  const contacts = JSON.parse(readFileSync(CONTACTS, 'utf8'));

  // Refuse to publish if a phone number has crept into the resident-readable
  // half. Better to fail the seed than to quietly widen who can read a number.
  const leaked = [...history.incidents, ...history.escalations].filter((r) =>
    PHONE.test(stripMarks(JSON.stringify(r))),
  );
  if (leaked.length) {
    console.error(`REFUSING TO SEED: ${leaked.length} resident-readable record(s) contain a phone number.`);
    console.error(leaked.slice(0, 5).map((r) => r.id).join(', '));
    process.exit(1);
  }
  console.log(`Checked ${history.incidents.length + history.escalations.length} resident-readable records: no phone numbers. ✓`);

  const app = initializeApp({
    apiKey: env('NEXT_PUBLIC_FIREBASE_API_KEY'),
    authDomain: env('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'),
    projectId: env('NEXT_PUBLIC_FIREBASE_PROJECT_ID'),
  });

  const email = await ask('super_admin email: ');
  const password = await ask('password (hidden): ', true);

  const auth = getAuth(app);
  await signInWithEmailAndPassword(auth, email, password);
  console.log('Signed in. Writing…');

  const db = getFirestore(app);

  await commitAll(db, history.incidents, 'outageIncidents', (i) => ({
    category: i.category,
    start: i.start,
    end: i.end,
    hours: i.hours,
    voices: i.voices,
    messages: i.messages,
    streets: i.streets,
    refs: i.refs,
    status: i.status,
    sources: i.sources,
    lat: i.lat,
    lng: i.lng,
    located: i.located,
  }));

  await commitAll(db, history.escalations, 'outageEscalations', (e) => ({
    ts: e.ts,
    source: e.source,
    name: e.name,
    address: e.address,
    issue: e.issue,
    refs: e.refs,
    categories: e.categories,
    reportedBy: e.reportedBy,
  }));

  await commitAll(db, contacts, 'outageContacts', (c) => ({
    phones: c.phones,
    name: c.name,
  }));

  console.log('\nDone.');
  console.log(`  ${history.incidents.length} incidents`);
  console.log(`  ${history.escalations.length} escalations (no phone numbers)`);
  console.log(`  ${contacts.length} contact records (super_admin only)`);
  process.exit(0);
}

main().catch((err) => {
  console.error('\nFailed:', err.message);
  if (String(err.message).includes('permission')) {
    console.error('The rules allow only a super_admin to write these. Check your users/{uid}.role.');
  }
  process.exit(1);
});
