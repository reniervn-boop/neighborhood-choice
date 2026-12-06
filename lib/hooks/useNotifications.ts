'use client';

/**
 * Everything the browser side of push needs: permission, a device token, topic
 * subscriptions, foreground messages and the in-app inbox.
 *
 * The honesty rules this hook follows:
 *
 *  - If `NEXT_PUBLIC_FIREBASE_VAPID_KEY` is not set, say so. Do not show a
 *    button that asks for permission and then quietly fails to get a token.
 *  - On an iPhone, Web Push only exists for a PWA that has been added to the
 *    home screen, on iOS 16.4 or newer. In a Safari tab the APIs are simply not
 *    there. Detect that and give instructions, not a dead button.
 *  - If the resident has already said no at the browser level, we cannot ask
 *    again — only they can undo it in site settings. Say that too.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteToken, getToken, onMessage } from 'firebase/messaging';
import { toast } from 'react-hot-toast';
import { VAPID_KEY, getMessagingIfSupported, publicFirebaseConfig } from '@/lib/firebase/config';
import {
  getInbox,
  getLastSeenAt,
  getPushSettings,
  markInboxSeen,
  registerPushToken,
  removePushToken,
  saveTopics,
} from '@/lib/services/notificationService';
import {
  DEFAULT_TOPICS,
  type NotifyTopic,
  type PushBlockedReason,
  type PushStatus,
  type QueuedNotification,
} from '@/lib/types/notifications';

const FCM_SW_PATH = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';
/** Remember which token this device registered, so we can withdraw it cleanly. */
const TOKEN_KEY = 'sx7ra-fcm-token';

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Safari private browsing throws on localStorage. Not fatal.
    return null;
  }
}

function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* ignore — a lost token just means we re-register next time */
  }
}

export function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;
  // iPadOS 13+ reports itself as a Mac; touch points give it away.
  return navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1;
}

/** True when the app is running from the home screen rather than a browser tab. */
export function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  // iOS Safari's own, non-standard flag — it predates display-mode.
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

function supportsPush(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
}

/**
 * Register the messaging worker ourselves rather than letting the SDK do it.
 *
 * Two reasons: the worker needs the Firebase config, which it reads from these
 * query parameters because a service worker has no `process.env`; and the scope
 * must stay off `/`, which belongs to the offline worker.
 */
async function registerMessagingWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const params = new URLSearchParams({
    apiKey: publicFirebaseConfig.apiKey,
    authDomain: publicFirebaseConfig.authDomain,
    projectId: publicFirebaseConfig.projectId,
    storageBucket: publicFirebaseConfig.storageBucket,
    messagingSenderId: publicFirebaseConfig.messagingSenderId,
    appId: publicFirebaseConfig.appId,
  });
  try {
    const registration = await navigator.serviceWorker.register(
      `${FCM_SW_PATH}?${params.toString()}`,
      { scope: FCM_SW_SCOPE },
    );
    await navigator.serviceWorker.ready;
    return registration;
  } catch (err) {
    console.error('Could not register the messaging service worker:', err);
    return null;
  }
}

function buildStatus(
  registered: boolean,
  overrideReason?: PushBlockedReason,
): PushStatus {
  const supported = supportsPush();
  const isIOS = isIOSDevice();
  const isStandalone = isStandaloneDisplay();
  const vapidConfigured = VAPID_KEY.length > 0;
  const permission: NotificationPermission | 'unsupported' = supported
    ? Notification.permission
    : 'unsupported';

  let reason: PushBlockedReason | undefined = overrideReason;
  if (!reason) {
    if (!supported) reason = isIOS && !isStandalone ? 'ios-needs-install' : 'unsupported';
    else if (isIOS && !isStandalone) reason = 'ios-needs-install';
    else if (!vapidConfigured) reason = 'no-vapid-key';
    else if (permission === 'denied') reason = 'permission-denied';
  }

  return { supported, permission, registered, isIOS, isStandalone, vapidConfigured, reason };
}

export interface UseNotifications {
  status: PushStatus;
  /** Still working out what this device can do. */
  loading: boolean;
  enabling: boolean;
  topics: NotifyTopic[];
  savingTopic: NotifyTopic | null;
  inbox: QueuedNotification[];
  loadingInbox: boolean;
  unreadCount: number;
  /** Ask for permission and register this device. Returns true on success. */
  enablePush: () => Promise<boolean>;
  /** Withdraw this device. Other devices of the same resident keep working. */
  disablePush: () => Promise<void>;
  setTopic: (topic: NotifyTopic, on: boolean) => Promise<void>;
  refreshInbox: () => Promise<void>;
  markAllSeen: () => Promise<void>;
}

export function useNotifications(uid: string | null): UseNotifications {
  const [status, setStatus] = useState<PushStatus>(() => ({
    supported: false,
    permission: 'unsupported',
    registered: false,
    isIOS: false,
    isStandalone: false,
    vapidConfigured: false,
  }));
  const [loading, setLoading] = useState(true);
  const [enabling, setEnabling] = useState(false);
  const [topics, setTopics] = useState<NotifyTopic[]>([...DEFAULT_TOPICS]);
  const [savingTopic, setSavingTopic] = useState<NotifyTopic | null>(null);
  const [inbox, setInbox] = useState<QueuedNotification[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [lastSeenAt, setLastSeenAt] = useState(0);

  // A stable handle for the foreground-message listener, which is wired up once
  // but needs to call the latest inbox refresh.
  const refreshInboxRef = useRef<(() => Promise<void>) | null>(null);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // ─── Work out what this device can do, and refresh the stored token ────────
  useEffect(() => {
    let cancelled = false;

    (async () => {
      if (!uid) {
        if (!cancelled) {
          setStatus(buildStatus(false));
          setLoading(false);
        }
        return;
      }

      const settings = await getPushSettings(uid);
      const storedToken = readStored(TOKEN_KEY);
      const registered = Boolean(storedToken && settings?.tokens.includes(storedToken));

      if (!cancelled) {
        setTopics(settings?.topics ?? [...DEFAULT_TOPICS]);
        setStatus(buildStatus(registered));
        setLoading(false);
      }

      /**
       * Token refresh. FCM tokens rotate — on a reinstall, after a long gap, or
       * when the browser decides to. Asking for the token again on every start
       * (only when permission is already granted, so nothing is prompted) and
       * writing it back is the whole of refresh handling: a rotated token is
       * simply added, and the dead one is swept up by the fan-out route the
       * first time FCM reports it unregistered.
       */
      if (
        supportsPush() &&
        Notification.permission === 'granted' &&
        VAPID_KEY &&
        (!isIOSDevice() || isStandaloneDisplay())
      ) {
        const messaging = await getMessagingIfSupported();
        if (!messaging || cancelled) return;
        const registration = await registerMessagingWorker();
        if (!registration || cancelled) return;
        try {
          const token = await getToken(messaging, {
            vapidKey: VAPID_KEY,
            serviceWorkerRegistration: registration,
          });
          if (!token || cancelled) return;
          if (token !== storedToken || !registered) {
            writeStored(TOKEN_KEY, token);
            await registerPushToken(uid, token);
            if (!cancelled && mounted.current) setStatus(buildStatus(true));
          }
        } catch (err) {
          console.error('Token refresh failed:', err);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [uid]);

  // ─── Foreground messages ──────────────────────────────────────────────────
  // The background worker never fires while the app is in front, so without
  // this a resident staring at the app is the one person who misses the alert.
  useEffect(() => {
    if (!uid || !supportsPush()) return;
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      const messaging = await getMessagingIfSupported();
      if (!messaging || cancelled) return;
      unsubscribe = onMessage(messaging, (payload) => {
        const data = payload.data ?? {};
        const title = data.title || payload.notification?.title || 'SX7RA';
        const body = data.body || payload.notification?.body || '';
        toast(`${title}${body ? ` — ${body}` : ''}`, {
          icon: data.topic === 'alerts' ? '🚨' : '🔔',
          duration: data.topic === 'alerts' ? 10000 : 6000,
        });
        // Pull the new item into the inbox so the badge is right immediately.
        void refreshInboxRef.current?.();
      });
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [uid]);

  // ─── Inbox ────────────────────────────────────────────────────────────────
  const refreshInbox = useCallback(async () => {
    if (!uid) return;
    setLoadingInbox(true);
    try {
      const [items, seen] = await Promise.all([getInbox(uid, topics), getLastSeenAt(uid)]);
      if (!mounted.current) return;
      setInbox(items);
      setLastSeenAt(seen);
    } catch (err) {
      console.error('Could not load the notification inbox:', err);
    } finally {
      if (mounted.current) setLoadingInbox(false);
    }
  }, [uid, topics]);

  useEffect(() => {
    refreshInboxRef.current = refreshInbox;
  }, [refreshInbox]);

  const unreadCount = useMemo(
    () => inbox.filter((item) => item.createdAt > lastSeenAt).length,
    [inbox, lastSeenAt],
  );

  const markAllSeen = useCallback(async () => {
    if (!uid) return;
    const now = Date.now();
    setLastSeenAt(now);
    await markInboxSeen(uid);
  }, [uid]);

  // ─── Turning push on ──────────────────────────────────────────────────────
  const enablePush = useCallback(async (): Promise<boolean> => {
    if (!uid) return false;
    setEnabling(true);
    try {
      if (isIOSDevice() && !isStandaloneDisplay()) {
        setStatus(buildStatus(false, 'ios-needs-install'));
        return false;
      }
      if (!supportsPush()) {
        setStatus(buildStatus(false, 'unsupported'));
        return false;
      }
      if (!VAPID_KEY) {
        setStatus(buildStatus(false, 'no-vapid-key'));
        return false;
      }

      // `requestPermission` resolves 'default' when the resident dismissed the
      // prompt without choosing — which is recoverable — and 'denied' when they
      // said no, which only they can undo in site settings.
      const permission = await Notification.requestPermission();
      if (permission === 'denied') {
        setStatus(buildStatus(false, 'permission-denied'));
        return false;
      }
      if (permission !== 'granted') {
        setStatus(buildStatus(false, 'permission-dismissed'));
        return false;
      }

      const messaging = await getMessagingIfSupported();
      if (!messaging) {
        setStatus(buildStatus(false, 'unsupported'));
        return false;
      }

      const registration = await registerMessagingWorker();
      if (!registration) {
        setStatus(buildStatus(false, 'no-service-worker'));
        return false;
      }

      const token = await getToken(messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: registration,
      });
      if (!token) {
        setStatus(buildStatus(false, 'token-failed'));
        return false;
      }

      writeStored(TOKEN_KEY, token);
      await registerPushToken(uid, token);
      const settings = await getPushSettings(uid);
      if (mounted.current) {
        setTopics(settings?.topics ?? [...DEFAULT_TOPICS]);
        setStatus(buildStatus(true));
      }
      return true;
    } catch (err) {
      console.error('Could not turn notifications on:', err);
      if (mounted.current) setStatus(buildStatus(false, 'token-failed'));
      return false;
    } finally {
      if (mounted.current) setEnabling(false);
    }
  }, [uid]);

  /** Withdraw this device only — the resident's other phones keep working. */
  const disablePush = useCallback(async () => {
    if (!uid) return;
    const token = readStored(TOKEN_KEY);
    try {
      const messaging = await getMessagingIfSupported();
      if (messaging) await deleteToken(messaging);
    } catch (err) {
      console.warn('deleteToken failed; removing it from Firestore anyway:', err);
    }
    if (token) await removePushToken(uid, token);
    writeStored(TOKEN_KEY, null);
    if (mounted.current) setStatus(buildStatus(false));
  }, [uid]);

  // ─── Topic switches ───────────────────────────────────────────────────────
  const setTopic = useCallback(
    async (topic: NotifyTopic, on: boolean) => {
      if (!uid) return;
      const next = on ? [...new Set([...topics, topic])] : topics.filter((t) => t !== topic);
      const previous = topics;
      setTopics(next); // optimistic — a switch that lags feels broken
      setSavingTopic(topic);
      try {
        await saveTopics(uid, next);
      } catch (err) {
        console.error('Could not save that choice:', err);
        if (mounted.current) setTopics(previous);
        toast.error('Could not save that. Check your signal and try again.');
      } finally {
        if (mounted.current) setSavingTopic(null);
      }
    },
    [uid, topics],
  );

  return {
    status,
    loading,
    enabling,
    topics,
    savingTopic,
    inbox,
    loadingInbox,
    unreadCount,
    enablePush,
    disablePush,
    setTopic,
    refreshInbox,
    markAllSeen,
  };
}
