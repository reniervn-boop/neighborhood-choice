'use client';

import { ReactNode, useEffect } from 'react';
import { Toaster, toast } from 'react-hot-toast';
import { AuthProvider } from '@/lib/hooks/useAuth';
import InstallPrompt from '@/components/InstallPrompt';

/**
 * Register the offline service worker and listen to what it tells us.
 *
 * `public/sw.js` owns the root scope: it caches the app shell, keeps the
 * emergency numbers readable with the radio off, and holds an outbox for
 * requests that fail because the signal dropped. The messaging worker is
 * registered separately, on its own scope, only once a resident opts into
 * notifications — registering it here would ask for nothing and achieve
 * nothing.
 */
function useServiceWorker(): void {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    // Next's dev server serves a different asset graph on every rebuild, and a
    // worker caching those chunks gets in the way of hot reload.
    if (process.env.NODE_ENV !== 'production') return;

    let cancelled = false;

    const onMessage = (event: MessageEvent) => {
      const type = (event.data as { type?: string; count?: number } | null)?.type;
      if (type === 'sx7ra-outbox-queued') {
        toast('No signal — saved on your phone. We will send it when you are back online.', {
          icon: '📥',
          duration: 6000,
        });
      }
      if (type === 'sx7ra-outbox-sent') {
        const count = (event.data as { count?: number }).count ?? 0;
        toast.success(
          count === 1 ? 'Your report has now been sent.' : `${count} saved items have now been sent.`,
        );
      }
    };

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        if (cancelled) return;
        // A deployment landed while the app was open: take the new worker on the
        // next navigation rather than leaving a stale shell cached for days.
        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'sx7ra-skip-waiting' });
            }
          });
        });
        // Anything queued while offline goes out as soon as we are back.
        navigator.serviceWorker.controller?.postMessage({ type: 'sx7ra-drain-outbox' });
      } catch (err) {
        // Offline support is a bonus, never a requirement. The app works without it.
        console.warn('Offline support unavailable:', err);
      }
    };

    const onOnline = () => {
      navigator.serviceWorker.controller?.postMessage({ type: 'sx7ra-drain-outbox' });
    };

    navigator.serviceWorker.addEventListener('message', onMessage);
    window.addEventListener('online', onOnline);
    void register();

    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener('message', onMessage);
      window.removeEventListener('online', onOnline);
    };
  }, []);
}

function ServiceWorkerBridge() {
  useServiceWorker();
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ServiceWorkerBridge />
      {children}
      <InstallPrompt />
      <Toaster position="bottom-right" />
    </AuthProvider>
  );
}
