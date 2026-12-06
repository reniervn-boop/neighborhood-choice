'use client';

/**
 * One post and its thread.
 *
 * A removed post still renders here, as a tombstone with the reason — the link
 * someone followed from a notification should not turn into a 404 with no
 * explanation.
 */

import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePostThread } from '@/lib/hooks/usePosts';
import { removePost } from '@/lib/services/postService';
import { REPORT_REASONS, ReportReason } from '@/lib/types/community';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import PostCard from '@/components/feed/PostCard';
import CommentThread from '@/components/feed/CommentThread';

export default function PostPage() {
  const params = useParams<{ id: string }>();
  const postId = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const { user, loading: authLoading, isCommittee } = useAuth();
  const thread = usePostThread(postId);

  const [removing, setRemoving] = useState(false);
  const [reason, setReason] = useState<ReportReason>('race_description');
  const [note, setNote] = useState('');

  if (authLoading) return <LoadingScreen message="Loading…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  const doRemove = async () => {
    if (!thread.post) return;
    setRemoving(true);
    try {
      await removePost({
        post: thread.post,
        moderator: { uid: user.uid, name: user.name },
        reason,
        note,
      });
      toast.success('Taken down. The resident has been told why.');
      thread.refresh();
    } catch {
      toast.error('Could not take it down.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Post" showBack backHref="/feed" />

      <div className="max-w-lg lg:max-w-2xl mx-auto px-4 lg:px-8 py-4">
        {thread.loading && <p className="text-sm text-gray-400 text-center py-10">Loading…</p>}

        {thread.notFound && (
          <div className="text-center py-12">
            <p className="text-sm font-semibold text-gray-500">That post is not here</p>
            <Link
              href="/feed"
              className="inline-block mt-3 text-xs font-bold"
              style={{ color: 'var(--primary)' }}
            >
              Back to the feed
            </Link>
          </div>
        )}

        {thread.error && !thread.post && (
          <div className="text-center py-12">
            <p className="text-sm text-gray-500">{thread.error}</p>
            <button
              onClick={thread.refresh}
              className="mt-3 px-4 py-2 rounded-xl text-white text-xs font-bold"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Try again
            </button>
          </div>
        )}

        {thread.post && (
          <>
            <PostCard
              post={thread.post}
              viewerId={user.uid}
              viewerName={user.name}
              reacted={false}
              onReact={() => {}}
              isCommittee={isCommittee}
              expanded
              now={thread.loadedAt}
            />

            {/* Committee: take it down, with a reason on the record */}
            {isCommittee && thread.post.status === 'live' && (
              <div
                className="rounded-2xl p-4 mt-3"
                style={{
                  backgroundColor: 'var(--card)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <p className="text-xs font-extrabold text-gray-900 mb-2">
                  Committee: take this post down
                </p>
                <p className="text-[11px] text-gray-400 mb-3 leading-relaxed">
                  The post is kept with your name on the removal, and the resident is told why and
                  how to ask a different committee member to look again.
                </p>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as ReportReason)}
                  className="w-full px-4 py-3 rounded-xl text-sm mb-2 outline-none"
                  style={{
                    backgroundColor: 'var(--sx-gray-50)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-strong)',
                  }}
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r.reason} value={r.reason}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={300}
                  placeholder="A line for the record (optional)"
                  className="w-full px-4 py-3 rounded-xl text-sm mb-2 outline-none"
                  style={{
                    backgroundColor: 'var(--sx-gray-50)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-strong)',
                  }}
                />
                <button
                  onClick={doRemove}
                  disabled={removing}
                  className="w-full py-3 rounded-xl text-white font-bold text-sm disabled:opacity-50"
                  style={{ backgroundColor: 'var(--sx-alert-critical)' }}
                >
                  {removing ? 'Taking it down…' : 'Take it down'}
                </button>
              </div>
            )}

            <CommentThread
              postId={postId}
              comments={thread.comments}
              viewerId={user.uid}
              viewerName={user.name}
              canComment={thread.post.status === 'live'}
              onAdded={thread.refresh}
            />
          </>
        )}
      </div>
    </div>
  );
}
