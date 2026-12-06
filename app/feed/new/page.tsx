'use client';

import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import PostComposer from '@/components/feed/PostComposer';

export default function NewPostPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  if (loading) return <LoadingScreen message="Loading…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="New post" showBack backHref="/feed" />
      <div className="max-w-lg lg:max-w-2xl mx-auto px-4 lg:px-8 py-5">
        <PostComposer
          authorId={user.uid}
          authorName={user.name}
          onPosted={(id) => router.push(`/feed/${id}`)}
          onCancel={() => router.push('/feed')}
        />
      </div>
    </div>
  );
}
