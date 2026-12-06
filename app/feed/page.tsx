'use client';

/**
 * The neighbourhood feed.
 *
 * Before this page existed there was no way for a resident to say anything in
 * this app. Every content stream ran committee → resident: announcements,
 * alerts, newsletters, documents. Meanwhile the suburb's actual community app
 * was the WhatsApp group, and this codebase proves it — the `/crime` dashboard
 * is built out of 1 643 messages scraped from it.
 *
 * Chronological, with urgent and pinned items above. No ranking: at 1 500
 * households a ranked board is noise, and a board that is the same every time
 * you open it is one residents trust.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { useFeed } from '@/lib/hooks/usePosts';
import { setPinned } from '@/lib/services/postService';
import { POST_KIND_INFO, Post, PostKind } from '@/lib/types/community';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import PostCard from '@/components/feed/PostCard';

export default function FeedPage() {
  const router = useRouter();
  const { user, loading: authLoading, isCommittee } = useAuth();
  const [kind, setKind] = useState<PostKind | undefined>(undefined);

  const feed = useFeed(kind, user?.uid);

  if (authLoading) return <LoadingScreen message="Loading…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  const handlePin = async (post: Post) => {
    try {
      await setPinned(post, { uid: user.uid, name: user.name }, !post.pinned);
      toast.success(post.pinned ? 'Unpinned' : 'Pinned to the top of the feed');
      feed.refresh();
    } catch {
      toast.error('Could not change the pin.');
    }
  };

  const empty = !feed.loading && feed.posts.length === 0 && feed.pinned.length === 0;

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader
        title="Neighbourhood"
        showBrand
        rightElement={
          <Link
            href="/feed/guidelines"
            className="text-[11px] font-bold px-2.5 py-1.5 rounded-full text-white/80"
            style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
          >
            The rules
          </Link>
        }
      />

      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-4">
        {/* Filter chips */}
        <div className="flex gap-2 overflow-x-auto pb-3 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
          <Chip label="Everything" active={kind === undefined} onClick={() => setKind(undefined)} />
          {POST_KIND_INFO.map((k) => (
            <Chip
              key={k.kind}
              label={`${k.emoji} ${k.label}`}
              active={kind === k.kind}
              onClick={() => setKind(k.kind)}
            />
          ))}
        </div>

        {feed.loading && (
          <p className="text-sm text-gray-400 text-center py-10">Loading the feed…</p>
        )}

        {feed.error && (
          <div
            className="rounded-2xl p-4 text-center"
            style={{ backgroundColor: 'var(--sx-alert-warning-bg)' }}
          >
            <p className="text-sm font-semibold" style={{ color: 'var(--sx-alert-warning)' }}>
              {feed.error}
            </p>
            <button
              onClick={feed.refresh}
              className="mt-3 px-4 py-2 rounded-xl text-white text-xs font-bold"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Try again
            </button>
          </div>
        )}

        {empty && !feed.error && <EmptyFeed filtered={kind !== undefined} />}

        {/* Pinned and urgent, above the chronological list */}
        {feed.pinned.length > 0 && (
          <div className="space-y-3 mb-5">
            {feed.pinned.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                viewerId={user.uid}
                viewerName={user.name}
                reacted={feed.reacted.has(post.id)}
                onReact={feed.react}
                isCommittee={isCommittee}
                onPin={handlePin}
                now={feed.loadedAt}
              />
            ))}
          </div>
        )}

        {/* Chronological */}
        <div className="space-y-3">
          {feed.posts
            .filter((p) => !feed.pinned.some((pin) => pin.id === p.id))
            .map((post) => (
              <PostCard
                key={post.id}
                post={post}
                viewerId={user.uid}
                viewerName={user.name}
                reacted={feed.reacted.has(post.id)}
                onReact={feed.react}
                isCommittee={isCommittee}
                onPin={handlePin}
                now={feed.loadedAt}
              />
            ))}
        </div>

        {feed.hasMore && (
          <button
            onClick={feed.loadMore}
            disabled={feed.loadingMore}
            className="w-full mt-4 py-3.5 rounded-xl border-2 font-bold text-sm disabled:opacity-50"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
          >
            {feed.loadingMore ? 'Loading…' : 'Show older posts'}
          </button>
        )}

        {!feed.loading && !feed.hasMore && feed.posts.length > 0 && (
          <p className="text-center text-[11px] text-gray-400 mt-5">
            That is everything on the feed.
          </p>
        )}

        <div className="mt-6 flex items-center justify-center gap-4">
          <Link href="/feed/mine" className="text-xs font-bold text-gray-500 underline">
            My posts
          </Link>
          <Link href="/directory" className="text-xs font-bold text-gray-500 underline">
            Trades &amp; help directory
          </Link>
        </div>
      </div>

      {/* Post button */}
      <Link
        href="/feed/new"
        className="fixed bottom-24 lg:bottom-8 right-4 lg:right-8 z-30 flex items-center gap-2 pl-4 pr-5 py-3.5 rounded-full text-white font-bold text-sm"
        style={{ backgroundColor: 'var(--primary)', boxShadow: 'var(--shadow-fab)' }}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        Post
      </Link>
    </div>
  );
}

function Chip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap"
      style={{
        backgroundColor: active ? 'var(--primary)' : 'var(--card)',
        color: active ? 'var(--sx-white)' : 'var(--text-body)',
        border: `1px solid ${active ? 'var(--primary)' : 'var(--border-hairline)'}`,
      }}
    >
      {label}
    </button>
  );
}

/**
 * The empty state.
 *
 * Nothing is seeded here — no example neighbours, no sample posts. An empty
 * feed on day one is the truth, and inviting the first real post is more
 * useful than a fake one to scroll past.
 */
function EmptyFeed({ filtered }: { filtered: boolean }) {
  if (filtered) {
    return (
      <div className="text-center py-12">
        <p className="text-sm font-semibold text-gray-500">Nothing of that kind yet</p>
        <p className="text-xs text-gray-400 mt-1">Try &ldquo;Everything&rdquo;, or post the first one.</p>
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl p-6 text-center"
      style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
    >
      <div className="text-4xl mb-3" aria-hidden>
        🏘️
      </div>
      <h2 className="font-extrabold text-gray-900 mb-2">Nobody has posted yet</h2>
      <p className="text-sm text-gray-500 leading-relaxed mb-5">
        This is the one place in the app where you get to talk, not just be told. Something you
        saw in your road, a dog on the loose, a plumber who did good work, a bakkie you are
        selling, or just a thank you.
      </p>
      <Link
        href="/feed/new"
        className="inline-block px-6 py-3 rounded-xl text-white font-bold text-sm"
        style={{ backgroundColor: 'var(--primary)' }}
      >
        Write the first post
      </Link>
      <p className="text-[11px] text-gray-400 mt-4">
        <Link href="/feed/guidelines" className="underline font-bold">
          Read the rules first
        </Link>{' '}
        — they are short, and one of them is not negotiable.
      </p>
    </div>
  );
}
