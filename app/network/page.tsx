'use client';

/**
 * Known outages — one screen for everything that is currently broken.
 *
 * The City screen answers "is my internet down" in the middle of a page about
 * power and water. This is the version for somebody who came looking: the
 * line to the house, the national backbone behind it, and the hosting that
 * apps sit on, in that order, because that is the order in which they stop
 * being your problem.
 */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import NetworkStatusPanel from '@/components/city/NetworkStatusPanel';
import { useNetworkStatus, useNow } from '@/lib/hooks/useCity';

export default function NetworkPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const network = useNetworkStatus();
  const now = useNow(60_000);

  useEffect(() => {
    if (!loading && !user) router.push('/auth/login');
  }, [loading, user, router]);

  if (loading || !user) return <LoadingScreen message="Loading outages…" />;

  return (
    <div className="min-h-dvh pb-28 lg:pb-8 bg-surface-page">
      <AppHeader title="Known outages" showBack backHref="/" />

      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-5">
        <p
          className="mb-4 leading-relaxed"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
        >
          Everything here is read live from each provider’s own status page. This app
          does not decide whether something is down — it reports what they publish,
          and says plainly when it cannot read them.
        </p>

        <NetworkStatusPanel
          view={network.view}
          loading={network.loading}
          failed={network.failed}
          onRefresh={() => void network.refresh()}
          now={now}
          scope="all"
        />
      </div>
    </div>
  );
}
