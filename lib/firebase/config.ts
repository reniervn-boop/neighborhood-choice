import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import {
  Firestore,
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import { Messaging, getMessaging, isSupported } from 'firebase/messaging';

if (!process.env.NEXT_PUBLIC_FIREBASE_API_KEY) {
  console.warn('Firebase config not found. Please set up .env.local with Firebase credentials.');
}

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'PLACEHOLDER',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'placeholder.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'placeholder',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'placeholder.appspot.com',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || 'placeholder',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || 'placeholder',
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

/**
 * In the browser, back Firestore with the IndexedDB cache.
 *
 * Residents are on mobile data on a Joburg network; without this every page
 * navigation re-fetches the same documents over the wire, and going through a
 * tunnel leaves reads hanging. With it, repeat reads are served locally and the
 * SDK syncs in the background.
 *
 * `initializeFirestore` has to run before anything calls `getFirestore`, which
 * is why it lives here at module scope. On the server (route handlers, SSR)
 * there is no IndexedDB, so fall back to the plain instance.
 */
function createFirestore(): Firestore {
  if (typeof window === 'undefined') return getFirestore(app);

  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch (err) {
    // Private browsing, a blocked IndexedDB, or an already-initialised
    // instance during hot reload. Memory-only is a fine degradation.
    console.warn('Firestore persistent cache unavailable, using memory only:', err);
    return getFirestore(app);
  }
}

export const db = createFirestore();
export const storage = getStorage(app);

/**
 * Point the browser at the local Firebase emulators.
 *
 * Why this exists: `firestore.rules` is now the only real validator in this
 * app, and the next deploy of it is a lockout risk — `role` became staff-only,
 * so a committee member who loses access cannot give it back to themselves.
 * Before this, there was no way to try a rules change against the running app
 * short of deploying it to the suburb's live database and finding out.
 *
 *   firebase emulators:start --only firestore,auth,storage
 *   NEXT_PUBLIC_USE_FIREBASE_EMULATORS=1 npm run dev
 *
 * Guarded twice: the flag is ignored in a production build, and ignored on the
 * server. A stray environment variable must never silently point the live app
 * at localhost.
 */
function connectEmulators(): void {
  if (typeof window === 'undefined') return;
  if (process.env.NODE_ENV === 'production') return;
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS !== '1') return;

  const host = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR_HOST ?? '127.0.0.1';
  try {
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
    connectStorageEmulator(storage, host, 9199);
    console.info(
      `[firebase] Using local emulators on ${host}. Nothing here touches the live project.`,
    );
  } catch (err) {
    // Hot reload re-runs this module; a second connect throws and is harmless.
    console.warn('[firebase] emulator connection skipped:', err);
  }
}

connectEmulators();

/**
 * Firebase Cloud Messaging.
 *
 * This used to be a module-scope `let messaging = null` assigned inside a
 * floating promise, so every importer read `null` and nothing could ever send
 * or receive a push. It is a function now: callers await it at the moment they
 * need it, after the resident has granted permission.
 *
 * `isSupported()` is a real check, not a formality. It is false in Firefox
 * private windows, in a WebView, and on any iOS Safari older than 16.4 — and on
 * iOS 16.4+ it is only true once the app has been added to the home screen.
 */
export async function getMessagingIfSupported(): Promise<Messaging | null> {
  if (typeof window === 'undefined') return null;
  try {
    if (!(await isSupported())) return null;
    return getMessaging(app);
  } catch (err) {
    console.warn('Firebase Messaging unavailable:', err);
    return null;
  }
}

/** The public VAPID key that signs Web Push subscriptions. */
export const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? '';

/**
 * The browser config the messaging service worker needs.
 *
 * A service worker cannot read `process.env`, so `firebase-messaging-sw.js`
 * fetches these values from the page over `postMessage` instead of having them
 * baked in at build time.
 */
export const publicFirebaseConfig = firebaseConfig;
