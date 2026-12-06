'use client';

/**
 * "Add SX7RA to your home screen."
 *
 * There is no App Store listing for this app, so the home-screen install is the
 * distribution channel — and on iPhone it is also the only route to push
 * notifications at all.
 *
 * Rules it follows, because an install prompt that nags gets dismissed forever:
 *  - never while already installed;
 *  - not on a first visit — only once the resident has actually used the app;
 *  - one dismissal buys thirty days of quiet;
 *  - every `localStorage` call is wrapped, because it throws outright in a
 *    Safari private window.
 */

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { isIOSDevice, isStandaloneDisplay } from '@/lib/hooks/useNotifications';

/** Chrome's install event. Not in the DOM typings, so it is declared here. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISSED_KEY = 'sx7ra-install-dismissed-at';
const VISITS_KEY = 'sx7ra-visit-count';
const QUIET_PERIOD_MS = 30 * 24 * 60 * 60 * 1000;
/** Three visits is roughly "this person came back on purpose". */
const VISITS_BEFORE_ASKING = 3;

function readNumber(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeNumber(key: string, value: number): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    /* private browsing — we simply forget, and ask again next time */
  }
}

/** Safari is the only iOS browser that can add to the home screen. */
function isIOSSafari(): boolean {
  if (!isIOSDevice()) return false;
  const ua = navigator.userAgent;
  // Chrome, Firefox and Edge on iOS all carry their own marker.
  return !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [mode, setMode] = useState<'none' | 'android' | 'ios'>('none');
  const [eligible, setEligible] = useState(false);

  // Capture Chrome's event the moment it fires — it only fires once, and it is
  // gone if nothing is listening.
  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setMode('android');
    };
    const onInstalled = () => {
      setMode('none');
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (isStandaloneDisplay()) return; // already installed — nothing to sell

    const dismissedAt = readNumber(DISMISSED_KEY);
    if (dismissedAt && Date.now() - dismissedAt < QUIET_PERIOD_MS) return;

    const visits = readNumber(VISITS_KEY) + 1;
    writeNumber(VISITS_KEY, visits);
    if (visits < VISITS_BEFORE_ASKING) return;

    setEligible(true);
    // iOS has no install event at all; Safari only ever offers the Share menu.
    if (isIOSSafari()) setMode('ios');
  }, []);

  const dismiss = useCallback(() => {
    writeNumber(DISMISSED_KEY, Date.now());
    setMode('none');
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      if (outcome === 'dismissed') writeNumber(DISMISSED_KEY, Date.now());
      setDeferred(null);
      setMode('none');
    } catch (err) {
      console.warn('Install prompt failed:', err);
      setMode('none');
    }
  }, [deferred]);

  if (!eligible || mode === 'none') return null;

  return (
    <div
      // `above-bottom-nav` (globals.css) tracks the real bar height and clears
      // it on desktop, where there is no bar. The hardcoded 72px this replaces
      // was short of the ~104px bar, so the prompt sat underneath it.
      className="above-bottom-nav fixed inset-x-0 z-50 px-3 pointer-events-none"
    >
      <div
        className="pointer-events-auto mx-auto max-w-lg rounded-2xl shadow-xl border p-4"
        style={{
          backgroundColor: 'var(--brand-black, #060709)',
          borderColor: 'rgba(255,255,255,0.12)',
        }}
      >
        <div className="flex items-start gap-3">
          <Image
            src="/icons/icon-192.png"
            alt=""
            width={48}
            height={48}
            className="rounded-xl flex-shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-white font-bold text-sm">Add SX7RA to your home screen</p>
            <p className="text-white/60 text-xs mt-0.5 leading-snug">
              {mode === 'ios'
                ? 'It opens like an app, works during load-shedding, and it is the only way iPhones can get security alerts.'
                : 'It opens like an app, works when the signal is weak, and lets us reach you about a break-in.'}
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Not now"
            className="text-white/40 text-xl leading-none px-1 flex-shrink-0"
          >
            ×
          </button>
        </div>

        {mode === 'ios' ? (
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2.5 text-white/80 text-xs">
              <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                {/* iOS Share glyph — a box with an arrow going up out of it */}
                <svg width="14" height="16" viewBox="0 0 14 18" fill="none" aria-hidden>
                  <path
                    d="M7 1v10M7 1 4 4M7 1l3 3"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M2.5 7.5H1.8v9h10.4v-9h-.7"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span>
                1. Tap <strong>Share</strong> at the bottom of Safari
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-white/80 text-xs">
              <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <rect
                    x="1.8"
                    y="1.8"
                    width="12.4"
                    height="12.4"
                    rx="3"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M8 5v6M5 8h6"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span>
                2. Scroll down and tap <strong>Add to Home Screen</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={dismiss}
              className="w-full mt-1 py-2.5 rounded-xl text-sm font-bold text-white"
              style={{ backgroundColor: 'var(--primary, #D52027)' }}
            >
              Got it
            </button>
          </div>
        ) : (
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              onClick={dismiss}
              className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white/70 bg-white/10"
            >
              Not now
            </button>
            <button
              type="button"
              onClick={() => void install()}
              className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
              style={{ backgroundColor: 'var(--primary, #D52027)' }}
            >
              Add to home screen
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
