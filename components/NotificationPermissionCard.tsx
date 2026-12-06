'use client';

/**
 * The notifications block on the profile screen.
 *
 * It replaces two switches that saved a preference nothing read. Every state
 * here is honest: if this phone cannot receive push, it says why and what to do
 * about it instead of showing a button that does nothing.
 */

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { useNotifications } from '@/lib/hooks/useNotifications';
import { TOPIC_DESCRIPTORS, type NotifyTopic } from '@/lib/types/notifications';

function Switch({
  value,
  onChange,
  disabled,
  label,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!value)}
      className="relative inline-flex h-7 w-12 items-center rounded-full transition-colors flex-shrink-0 disabled:opacity-50"
      style={{ backgroundColor: value ? 'var(--primary)' : '#d1d5db' }}
    >
      <span
        className="inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform"
        style={{ transform: value ? 'translateX(26px)' : 'translateX(2px)' }}
      />
    </button>
  );
}

function Notice({
  tone,
  title,
  children,
}: {
  tone: 'info' | 'warn' | 'good';
  title: string;
  children?: React.ReactNode;
}) {
  const palette = {
    info: { bg: '#EFF6FF', border: '#BFDBFE', text: '#1E40AF' },
    warn: { bg: '#FFFBEB', border: '#FDE68A', text: '#92400E' },
    good: { bg: '#ECFDF5', border: '#A7F3D0', text: '#065F46' },
  }[tone];

  return (
    <div
      className="rounded-xl border px-3.5 py-3"
      style={{ backgroundColor: palette.bg, borderColor: palette.border }}
    >
      <p className="text-sm font-bold" style={{ color: palette.text }}>
        {title}
      </p>
      {children ? (
        <div className="text-xs mt-1 leading-relaxed" style={{ color: palette.text }}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

export default function NotificationPermissionCard({ uid }: { uid: string }) {
  const { status, loading, enabling, topics, savingTopic, enablePush, disablePush, setTopic } =
    useNotifications(uid);
  const [showIOSSteps, setShowIOSSteps] = useState(false);

  const handleEnable = async () => {
    const ok = await enablePush();
    if (ok) toast.success('Notifications are on for this device.');
    else if (status.reason === 'permission-dismissed') {
      toast('No problem — you can turn them on any time.');
    }
  };

  const handleDisable = async () => {
    await disablePush();
    toast.success('Notifications are off on this device.');
  };

  const handleTopic = async (topic: NotifyTopic, on: boolean) => {
    await setTopic(topic, on);
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-50">
        <h3 className="font-bold text-gray-900 text-sm">Notifications</h3>
        <p className="text-xs text-gray-400 mt-0.5">
          Choose what we may send to your phone. Nothing is switched on without you.
        </p>
      </div>

      {/* ── Permission state ─────────────────────────────────────────────── */}
      <div className="px-4 py-3 border-b border-gray-50">
        {loading ? (
          <div className="h-16 rounded-xl bg-gray-50 animate-pulse" />
        ) : status.registered ? (
          <div className="flex items-start justify-between gap-3">
            <Notice tone="good" title="This device will get notifications">
              Alerts arrive even when the app is closed.
            </Notice>
            <button
              type="button"
              onClick={handleDisable}
              className="text-xs font-bold text-gray-400 underline flex-shrink-0 mt-1"
            >
              Turn off
            </button>
          </div>
        ) : status.reason === 'ios-needs-install' ? (
          <Notice tone="info" title="On iPhone, add SX7RA to your home screen first">
            <p>
              Apple only lets apps send notifications once they have been added to the home
              screen. It takes about ten seconds and you only do it once.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSSteps((v) => !v)}
              className="mt-2 font-bold underline"
            >
              {showIOSSteps ? 'Hide the steps' : 'Show me how'}
            </button>
            {showIOSSteps ? (
              <ol className="mt-2 ml-4 list-decimal space-y-1">
                <li>Open this page in Safari (not Chrome — on iPhone only Safari can do this).</li>
                <li>
                  Tap the <strong>Share</strong> button at the bottom — the square with an arrow
                  pointing up.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
                </li>
                <li>Open SX7RA from your home screen and come back to this screen.</li>
              </ol>
            ) : null}
            <p className="mt-2">
              You need iOS 16.4 or newer. On an older iPhone this will not work at all — check for
              messages in the app instead.
            </p>
          </Notice>
        ) : status.reason === 'no-vapid-key' ? (
          <Notice tone="warn" title="Push notifications are not set up yet">
            The committee still has to finish connecting the notification service. Until then,
            messages only show inside the app.
          </Notice>
        ) : status.reason === 'permission-denied' ? (
          <Notice tone="warn" title="Notifications are blocked in your browser">
            We cannot ask again — only you can undo this. Tap the padlock (or
            <strong> aA</strong>) next to the web address, open site settings, and set
            Notifications to <strong>Allow</strong>. Then come back and try again.
          </Notice>
        ) : status.reason === 'unsupported' ? (
          <Notice tone="warn" title="This browser cannot do notifications">
            Try Chrome on Android, or Safari on an iPhone with the app added to the home screen.
            Messages still show inside the app.
          </Notice>
        ) : status.reason === 'token-failed' || status.reason === 'no-service-worker' ? (
          <div className="space-y-2">
            <Notice tone="warn" title="Something went wrong switching notifications on">
              Check your signal and try again. If it keeps failing, tell the committee.
            </Notice>
            <button
              type="button"
              onClick={handleEnable}
              disabled={enabling}
              className="w-full text-white font-bold py-3 rounded-xl text-sm disabled:opacity-60"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {enabling ? 'Trying…' : 'Try again'}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-gray-500 leading-relaxed">
              Turn this on and your phone will buzz for a break-in down the road, even with the app
              closed. You pick what else comes through below.
            </p>
            <button
              type="button"
              onClick={handleEnable}
              disabled={enabling}
              className="w-full text-white font-bold py-3 rounded-xl text-sm disabled:opacity-60"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {enabling ? 'Asking your browser…' : 'Turn on notifications'}
            </button>
            {status.reason === 'permission-dismissed' ? (
              <p className="text-xs text-gray-400">
                Your browser is waiting for an answer — tap the button again and choose Allow.
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* ── Topic switches ───────────────────────────────────────────────── */}
      <div>
        {TOPIC_DESCRIPTORS.map((descriptor) => {
          const on = topics.includes(descriptor.topic);
          return (
            <div
              key={descriptor.topic}
              className="px-4 py-3 flex items-center justify-between gap-3 border-b border-gray-50 last:border-0"
            >
              <div className="flex items-start gap-3 min-w-0">
                <span className="text-lg leading-none mt-0.5" aria-hidden>
                  {descriptor.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{descriptor.label}</p>
                  <p className="text-xs text-gray-400 leading-snug">{descriptor.description}</p>
                </div>
              </div>
              <Switch
                label={descriptor.label}
                value={on}
                disabled={savingTopic === descriptor.topic || loading}
                onChange={(next) => void handleTopic(descriptor.topic, next)}
              />
            </div>
          );
        })}
      </div>

      <div className="px-4 py-3 bg-gray-50/60">
        <p className="text-xs text-gray-400 leading-relaxed">
          These choices also decide what shows up in your
          {' '}
          <strong className="text-gray-500">Notifications</strong> list inside the app — so you can
          still catch up even with push switched off.
        </p>
      </div>
    </div>
  );
}
