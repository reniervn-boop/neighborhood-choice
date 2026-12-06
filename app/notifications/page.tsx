'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import NotificationInbox from '@/components/notifications/NotificationInbox';

export default function NotificationsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/auth/login');
  }, [loading, user, router]);

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Notifications" showBack backHref="/" />
      <main className="max-w-lg lg:max-w-4xl mx-auto px-4 lg:px-8 py-5">
        {user ? (
          <NotificationInbox uid={user.uid} />
        ) : (
          // No full-screen spinner: auth settles in a moment and a blank panel
          // reads better than a page that flashes a loading screen.
          <div className="h-32 rounded-2xl bg-white/50 animate-pulse" />
        )}
      </main>
    </div>
  );
}
