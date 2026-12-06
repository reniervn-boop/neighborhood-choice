'use client';

/**
 * What you missed.
 *
 * Reads the same `notificationQueue` the push fan-out drains, so a resident who
 * never granted notification permission — or whose phone was off, or who is on
 * an iPhone that cannot receive push — can still catch up. Unread is a single
 * watermark per resident rather than a flag per message.
 */

import { useEffect } from 'react';
import Link from 'next/link';
import { useNotifications } from '@/lib/hooks/useNotifications';
import { TOPIC_DESCRIPTORS, type QueuedNotification } from '@/lib/types/notifications';

const ICONS = new Map(TOPIC_DESCRIPTORS.map((d) => [d.topic, d.icon]));
const LABELS = new Map(TOPIC_DESCRIPTORS.map((d) => [d.topic, d.label]));

/** "Just now", "20 min ago", "Yesterday", then the date. */
function whenText(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  if (hours < 48) return 'Yesterday';
  return new Date(timestamp).toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function Row({ item, unread }: { item: QueuedNotification; unread: boolean }) {
  const icon = item.topic ? ICONS.get(item.topic) ?? '🔔' : '📋';
  const label = item.topic ? LABELS.get(item.topic) : 'About my report';

  const inner = (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <span className="text-xl leading-none mt-0.5 flex-shrink-0" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <p
            className={`text-sm leading-snug flex-1 ${unread ? 'font-bold text-gray-900' : 'font-semibold text-gray-700'}`}
          >
            {item.title}
          </p>
          {unread ? (
            <span
              className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0"
              style={{ backgroundColor: 'var(--primary)' }}
              aria-label="Unread"
            />
          ) : null}
        </div>
        {item.body ? (
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">{item.body}</p>
        ) : null}
        <p className="text-[11px] text-gray-400 mt-1.5">
          {label} · {whenText(item.createdAt)}
        </p>
      </div>
    </div>
  );

  if (!item.url) return <div className="border-b border-gray-50 last:border-0">{inner}</div>;
  return (
    <Link
      href={item.url}
      className="block border-b border-gray-50 last:border-0 active:bg-gray-50 transition-colors"
    >
      {inner}
    </Link>
  );
}

export default function NotificationInbox({ uid }: { uid: string }) {
  const { inbox, loadingInbox, unreadCount, refreshInbox, markAllSeen, status, loading } =
    useNotifications(uid);

  useEffect(() => {
    void refreshInbox();
  }, [refreshInbox]);

  // Opening the list is what "reading" means here. Mark everything seen once
  // the items are actually on screen, not before.
  useEffect(() => {
    if (!loadingInbox && inbox.length > 0) void markAllSeen();
    // Deliberately only when the loaded set changes — re-running on every
    // `markAllSeen` identity change would write on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingInbox, inbox.length]);

  const pushOff = !loading && !status.registered;

  return (
    <div className="space-y-4">
      {pushOff ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 px-4 py-3.5">
          <p className="text-sm font-semibold text-gray-900">
            Notifications are off on this device
          </p>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
            You will only see messages here, when you open the app. Turn them on in{' '}
            <Link href="/profile" className="font-bold underline" style={{ color: 'var(--primary)' }}>
              My Profile
            </Link>{' '}
            and your phone will tell you about a break-in even when the app is closed.
          </p>
        </div>
      ) : null}

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-50 flex items-center justify-between">
          <h3 className="font-bold text-gray-900 text-sm">Recent</h3>
          <button
            type="button"
            onClick={() => void refreshInbox()}
            disabled={loadingInbox}
            className="text-xs font-bold px-3 py-1 rounded-full disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary-bg)', color: 'var(--primary)' }}
          >
            {loadingInbox ? 'Checking…' : 'Refresh'}
          </button>
        </div>

        {loadingInbox && inbox.length === 0 ? (
          <div className="p-4 space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-gray-50 animate-pulse" />
            ))}
          </div>
        ) : inbox.length === 0 ? (
          <div className="text-center py-10 px-6">
            <p className="text-3xl mb-3">📭</p>
            <p className="text-gray-500 text-sm">
              Nothing yet. Security alerts, updates on your reports and neighbourhood notices will
              show up here.
            </p>
          </div>
        ) : (
          <div>
            {inbox.map((item, index) => (
              <Row
                key={item.id}
                item={item}
                // Everything above the fold of the first load counts as new.
                unread={index < unreadCount}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
