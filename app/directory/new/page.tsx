'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import DirectoryForm from '@/components/directory/DirectoryForm';

export default function NewListingPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen message="Loading…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Add to the directory" showBack backHref="/directory" />
      <div className="max-w-lg lg:max-w-2xl mx-auto px-4 lg:px-8 py-5">
        <DirectoryForm
          userId={user.uid}
          userName={user.name}
          onAdded={(id) => router.push(`/directory/${id}`)}
          onCancel={() => router.push('/directory')}
        />
      </div>
    </div>
  );
}
