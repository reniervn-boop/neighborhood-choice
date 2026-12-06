/**
 * Firebase Cloud Messaging service worker — background push only.
 *
 * This is the half of Web Push that runs when the app is closed. Without this
 * file a resident gets nothing once they swipe the app away, which is exactly
 * when a break-in notification matters.
 *
 * Scope: registered by `lib/hooks/useNotifications.ts` at
 * `/firebase-cloud-messaging-push-scope`, deliberately NOT at `/` — `sw.js`
 * owns the root scope for offline caching. One scope, one worker.
 *
 * Config: a service worker cannot read `process.env`, and we are not going to
 * hardcode a project id into a file in `public/`. The registration appends the
 * browser config as query parameters, which is safe — every one of these values
 * is already public in the page's JavaScript bundle.
 *
 * The compat build is loaded from Google's CDN because that is the only build
 * shipped in a form `importScripts` can consume. It is fetched at install time,
 * when the device is by definition online.
 */

const FIREBASE_VERSION = '10.14.1';

importScripts(
  `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app-compat.js`,
);
importScripts(
  `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-messaging-compat.js`,
);

const params = new URL(self.location.href).searchParams;

const firebaseConfig = {
  apiKey: params.get('apiKey') || '',
  authDomain: params.get('authDomain') || '',
  projectId: params.get('projectId') || '',
  storageBucket: params.get('storageBucket') || '',
  messagingSenderId: params.get('messagingSenderId') || '',
  appId: params.get('appId') || '',
};

const ICON = '/icons/icon-192.png';
const BADGE = '/icons/badge-72.png';

if (!firebaseConfig.projectId || !firebaseConfig.messagingSenderId) {
  // Nothing to initialise. Say so once in the worker's console rather than
  // throwing on every push and leaving an unexplained dead subscription.
  console.warn(
    '[fcm-sw] Firebase config missing from the registration URL — background notifications are off.',
  );
} else {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  /**
   * Fires for data-only messages, and on some browsers for notification
   * messages too. `/api/notify` sends data-only payloads precisely so that this
   * handler owns the presentation — otherwise Chrome shows its own
   * notification as well and the resident gets two buzzes for one break-in.
   */
  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = data.title || payload.notification?.title || 'SX7RA';
    const body = data.body || payload.notification?.body || '';
    const url = data.url || '/';
    const topic = data.topic || 'alerts';

    const options = {
      body,
      icon: ICON,
      badge: BADGE,
      // One notification per topic replaces the previous one of that topic
      // rather than stacking six load-shedding notices on the lock screen.
      tag: `sx7ra-${topic}`,
      renotify: topic === 'alerts',
      // Security alerts buzz. Everything else arrives quietly.
      silent: false,
      requireInteraction: false,
      data: { url, topic },
      timestamp: Date.now(),
    };

    return self.registration.showNotification(title, options);
  });
}

/** Tapping the notification should land on the thing it is about. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url || '/';

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      // Reuse an open tab if there is one — opening a sixth copy of the app is
      // not what someone tapping a notification wants.
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) {
            try {
              await client.navigate(target);
            } catch {
              // Cross-origin or a client that refuses navigation. Focus is enough.
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
