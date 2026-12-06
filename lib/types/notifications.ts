/**
 * Notification spine types.
 *
 * The flow, end to end:
 *
 *   client code  →  notifyTopic()/notifyUser()  →  `notificationQueue/{id}` doc
 *                                                        │
 *                                   POST /api/notify (cron or committee)
 *                                                        │
 *                                   firebase-admin → FCM → device
 *                                                        │
 *                             the same queue doc is the in-app inbox
 *
 * Writing a queue document rather than calling FCM directly is what lets a
 * resident's browser trigger a notification at all: sending to FCM needs a
 * service-account credential, which must never reach the browser.
 */

/** The five things a resident can choose to hear about. */
export type NotifyTopic = 'alerts' | 'reports' | 'city' | 'community' | 'events';

export const NOTIFY_TOPICS: readonly NotifyTopic[] = [
  'alerts',
  'reports',
  'city',
  'community',
  'events',
] as const;

/**
 * Topics that are on by default for a new resident.
 *
 * Only `alerts` — a break-in down the road is the one thing worth interrupting
 * someone for without asking first. Everything else the resident opts into.
 */
export const DEFAULT_TOPICS: readonly NotifyTopic[] = ['alerts'] as const;

export interface TopicDescriptor {
  topic: NotifyTopic;
  /** Short label for the toggle. */
  label: string;
  /** One plain-language line explaining what lands on the phone. */
  description: string;
  icon: string;
}

/** UI copy for the per-topic switches. Plain language, South African English. */
export const TOPIC_DESCRIPTORS: readonly TopicDescriptor[] = [
  {
    topic: 'alerts',
    label: 'Security alerts',
    description: 'Break-ins, suspicious vehicles and emergencies in the suburb.',
    icon: '🚨',
  },
  {
    topic: 'reports',
    label: 'My reports',
    description: 'When something I reported gets picked up, sent on or fixed.',
    icon: '📋',
  },
  {
    topic: 'city',
    label: 'Load-shedding and outages',
    description: 'Power, water and road notices for our area.',
    icon: '⚡',
  },
  {
    topic: 'community',
    label: 'Neighbour posts',
    description: 'Lost pets, recommendations and notices from neighbours.',
    icon: '💬',
  },
  {
    topic: 'events',
    label: 'Events',
    description: 'Street braais, clean-ups and the AGM.',
    icon: '📅',
  },
] as const;

export function isNotifyTopic(value: unknown): value is NotifyTopic {
  return typeof value === 'string' && (NOTIFY_TOPICS as readonly string[]).includes(value);
}

/** What a caller supplies. `url` is an in-app path, e.g. `/reports/abc123`. */
export interface NotifyPayload {
  title: string;
  body: string;
  url?: string;
}

export type QueueStatus = 'queued' | 'sent' | 'failed' | 'skipped';

/**
 * A row in `notificationQueue`.
 *
 * Exactly one of `topic` / `uid` is set: a topic broadcast, or one resident.
 */
export interface QueuedNotification {
  id: string;
  topic?: NotifyTopic;
  uid?: string;
  title: string;
  body: string;
  url?: string;
  createdAt: number;
  status: QueueStatus;
  /** Set by the fan-out route once it has handed the message to FCM. */
  sentAt?: number;
  /** How many devices the fan-out actually reached. */
  deliveredCount?: number;
  attempts?: number;
  /** Why it did not send — surfaced in the committee view, never to residents. */
  error?: string;
}

/** `pushTokens/{uid}` — the shape agreed in BUILD-CONTRACT.md. */
export interface PushTokenDoc {
  uid: string;
  /** One FCM registration token per device. A resident may have several. */
  tokens: string[];
  topics: NotifyTopic[];
  updatedAt: number;
}

/**
 * `notificationReads/{uid}` — a single watermark instead of a read flag per
 * message. Unread count is "queue items newer than lastSeenAt", which needs one
 * tiny write when the inbox is opened rather than one write per message.
 */
export interface NotificationReadDoc {
  uid: string;
  lastSeenAt: number;
  updatedAt: number;
}

/** Why the browser cannot register for push right now. */
export type PushBlockedReason =
  | 'unsupported'
  | 'ios-needs-install'
  | 'permission-denied'
  | 'permission-dismissed'
  | 'no-vapid-key'
  | 'no-service-worker'
  | 'token-failed';

export interface PushStatus {
  /** Does this browser have the APIs at all? */
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  /** True once a token for this device is stored against the resident. */
  registered: boolean;
  /** iOS Safari only grants push to a PWA on the home screen (iOS 16.4+). */
  isIOS: boolean;
  /** Running from the home screen rather than a browser tab. */
  isStandalone: boolean;
  /** Is NEXT_PUBLIC_FIREBASE_VAPID_KEY configured? */
  vapidConfigured: boolean;
  reason?: PushBlockedReason;
}
