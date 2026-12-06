'use client';

/**
 * A resident's own posts — and the appeal path.
 *
 * This page is the other half of moderation. A committee that can take things
 * down without ever having to explain itself is a committee residents stop
 * posting to, so: every removal shows here with the reason, the name of the
 * committee member who did it, and a button to ask a *different* committee
 * member to look again.
 *
 * The service refuses an appeal decision from the person who did the removal,
 * so this is not a promise in copy — it is enforced.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { useMyPosts } from '@/lib/hooks/usePosts';
import { openAppeal, fetchAppealsForTarget } from '@/lib/services/postService';
import { MODERATION_TARGET, Post, reportReasonLabel } from '@/lib/types/community';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import { timeAgo } from '@/components/feed/PostCard';

export default function MyPostsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { posts, loading, refresh } = useMyPosts(user?.uid);

  const [appealing, setAppealing] = useState<Post | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [appealed, setAppealed] = useState<Set<string>>(new Set());

  if (authLoading) return <LoadingScreen message="Loading…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  const startAppeal = async (post: Post) => {
    // If there is already one open, say so rather than letting them write it twice.
    try {
      const existing = await fetchAppealsForTarget(post.id);
      if (existing.some((a) => a.status === 'open')) {
        setAppealed((s) => new Set([...s, post.id]));
        toast('The committee already has your appeal on this one.');
        return;
      }
      const decided = existing.find((a) => a.status !== 'open');
      if (decided) {
        toast(
          decided.status === 'upheld'
            ? 'This appeal was upheld.'
            : `Not upheld. ${decided.decisionNote ?? ''}`.trim(),
        );
      }
    } catch {
      /* fall through and let them write it */
    }
    setAppealing(post);
    setBody('');
  };

  const submitAppeal = async () => {
    if (!appealing) return;
    setSending(true);
    const result = await openAppeal({
      targetType: 'post',
      targetId: appealing.id,
      authorId: user.uid,
      authorName: user.name,
      body,
      removedBy: appealing.removedBy ?? '',
    });
    setSending(false);

    if ('error' in result) {
      toast.error(result.error);
      return;
    }
    setAppealed((s) => new Set([...s, appealing.id]));
    setAppealing(null);
    toast.success('Sent. A committee member who was not involved will look at it.');
    refresh();
  };

  const removed = posts.filter((p) => p.status === 'removed');
  const live = posts.filter((p) => p.status === 'live');

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="My posts" showBack backHref="/feed" />

      <div className="max-w-lg lg:max-w-2xl mx-auto px-4 lg:px-8 py-4">
        {loading && <p className="text-sm text-gray-400 text-center py-10">Loading…</p>}

        {!loading && posts.length === 0 && (
          <div className="text-center py-12">
            <p className="text-sm font-semibold text-gray-500">You have not posted yet</p>
            <Link
              href="/feed/new"
              className="inline-block mt-3 px-5 py-2.5 rounded-xl text-white text-xs font-bold"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Write a post
            </Link>
          </div>
        )}

        {removed.length > 0 && (
          <section className="mb-6">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">
              Taken down
            </h2>
            <div className="space-y-3">
              {removed.map((post) => (
                <div
                  key={post.id}
                  className="rounded-2xl p-4"
                  style={{
                    backgroundColor: 'var(--card)',
                    border: '2px solid var(--sx-alert-critical)',
                  }}
                >
                  <p className="font-bold text-sm text-gray-900">{post.title}</p>
                  <p className="text-xs text-gray-500 mt-1 line-clamp-3 whitespace-pre-wrap">
                    {post.body}
                  </p>
                  <div
                    className="mt-3 pt-3 text-xs leading-relaxed"
                    style={{ borderTop: '1px solid var(--border-hairline)' }}
                  >
                    <p className="font-bold" style={{ color: 'var(--sx-alert-critical)' }}>
                      Reason: {post.removedReason ? reportReasonLabel(post.removedReason) : 'Not given'}
                    </p>
                    {post.removedNote && <p className="text-gray-600 mt-1">{post.removedNote}</p>}
                    <p className="text-gray-400 mt-1">
                      {post.removedByName ? `Taken down by ${post.removedByName}` : 'Taken down'}
                      {post.removedAt ? ` · ${timeAgo(post.removedAt)}` : ''}
                    </p>
                  </div>

                  {appealed.has(post.id) ? (
                    <p className="text-xs font-bold text-gray-500 mt-3">
                      Your appeal is with the committee.
                    </p>
                  ) : (
                    <button
                      onClick={() => startAppeal(post)}
                      className="w-full mt-3 py-3 rounded-xl border-2 font-bold text-xs"
                      style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}
                    >
                      Ask a different committee member to look again
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {live.length > 0 && (
          <section>
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">
              On the feed
            </h2>
            <div className="space-y-2">
              {live.map((post) => (
                <Link
                  key={post.id}
                  href={`/feed/${post.id}`}
                  className="block rounded-2xl p-4"
                  style={{
                    backgroundColor: 'var(--card)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <p className="font-bold text-sm text-gray-900">{post.title}</p>
                  <p className="text-[11px] text-gray-400 mt-1">
                    {timeAgo(post.createdAt)} · {post.commentCount} comments · {post.reactionCount}{' '}
                    found it useful
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Appeal sheet */}
      {appealing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          style={{ backgroundColor: 'rgba(6,7,9,0.55)' }}
          onClick={() => setAppealing(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-extrabold text-gray-900 mb-1">Ask the committee to look again</h3>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              This goes to a committee member who was <strong>not</strong> the one who took your
              post down — the app will not let them decide their own removal. They aim to come
              back to you within {MODERATION_TARGET.normalHours} hours.
            </p>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={5}
              maxLength={800}
              placeholder="Why do you think it should go back up?"
              className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none"
              style={{
                backgroundColor: 'var(--sx-gray-50)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-strong)',
              }}
            />
            <div className="flex gap-3 pt-4">
              <button
                onClick={() => setAppealing(null)}
                disabled={sending}
                className="flex-1 py-3.5 rounded-xl border-2 font-bold text-sm disabled:opacity-50"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
              >
                Cancel
              </button>
              <button
                onClick={submitAppeal}
                disabled={sending || body.trim().length < 10}
                className="flex-1 py-3.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {sending ? 'Sending…' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
