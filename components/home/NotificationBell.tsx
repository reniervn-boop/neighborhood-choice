'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/hooks/useAuth';
import { useNotifications } from '@/lib/hooks/useNotifications';
import { BellIcon } from '@/components/icons';

interface Props {
  /**
   * 'brand' for a dark header (the default — every header in this app is
   * brand black), 'card' for a light surface.
   */
  tone?: 'brand' | 'card';
}

/**
 * The way into the notification inbox.
 *
 * Why it is in the header and not buried in Profile: a meaningful share of
 * iPhone residents can never receive a push notification at all — on iOS, Web
 * Push exists only for a PWA added to the home screen, on 16.4 or newer. For
 * every one of them this inbox is the ONLY way they ever find out that the
 * committee posted something or that their fault moved. A link on the profile
 * screen is not a channel; a bell in the header is.
 *
 * It is mounted in the header rather than the bottom bar deliberately. The
 * header appears once per screen, so there is exactly one `useNotifications`
 * instance live at a time — that hook also refreshes the FCM token and opens a
 * foreground-message listener, and running two of those side by side would
 * double both.
 */
export default function NotificationBell({ tone = 'brand' }: Props) {
  const { user } = useAuth();
  const uid = user?.uid ?? null;
  const { unreadCount, refreshInbox } = useNotifications(uid);

  /* The hook does not load the inbox by itself — it only wires up the ref — so
     nothing would ever set the badge without this. */
  useEffect(() => {
    if (!uid) return;
    void refreshInbox();
  }, [uid, refreshInbox]);

  if (!uid) return null;

  const label =
    unreadCount > 0
      ? `Notifications — ${unreadCount} unread`
      : 'Notifications';

  return (
    <Link
      href="/notifications"
      aria-label={label}
      className={`relative min-h-tap min-w-tap flex items-center justify-center rounded-chip transition-colors ${
        tone === 'brand' ? 'text-white hover:bg-white/15' : 'text-body hover:bg-surface-sunken'
      }`}
    >
      <BellIcon className="w-6 h-6" />
      {unreadCount > 0 ? (
        <>
          {/* White on #D52027 is 5.17:1, so the count itself is readable and not
              just a decoration. The accessible name carries it regardless. */}
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-chip bg-primary text-white text-2xs font-bold leading-4 text-center tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
          {/* Announced once, politely, for a reader who is not tabbing the nav. */}
          <span role="status" aria-live="polite" className="sr-only">
            {label}
          </span>
        </>
      ) : null}
    </Link>
  );
}
