'use client';

/**
 * Comments and one level of replies.
 *
 * One level, not a tree: a 1 500-household suburb arguing in nested threads is
 * the WhatsApp group with extra steps, and a deep thread on a cracked phone is
 * unreadable. Every comment carries a report button, and the same content rule
 * that blocks a post blocks a comment.
 *
 * Removed comments leave a tombstone. The committee's work is visible or it is
 * not trusted.
 */

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { addComment, ContentCheck } from '@/lib/services/postService';
import { PostComment, reportReasonLabel } from '@/lib/types/community';
import ReportSheet from '@/components/feed/ReportSheet';
import { timeAgo } from '@/components/feed/PostCard';

interface Props {
  postId: string;
  comments: PostComment[];
  viewerId: string;
  viewerName: string;
  /** Closed when the post itself has been removed. */
  canComment: boolean;
  onAdded: () => void;
}

export default function CommentThread({
  postId,
  comments,
  viewerId,
  viewerName,
  canComment,
  onAdded,
}: Props) {
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState<ContentCheck | null>(null);

  const top = comments.filter((c) => !c.parentId);
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);

  const submit = async () => {
    setBlocked(null);
    setSending(true);
    const result = await addComment({
      postId,
      parentId: replyTo?.id,
      authorId: viewerId,
      fallbackName: viewerName,
      body,
    });
    setSending(false);

    if ('error' in result) {
      if (result.contentCheck) setBlocked(result.contentCheck);
      else toast.error(result.error);
      return;
    }

    setBody('');
    setReplyTo(null);
    onAdded();
  };

  const renderComment = (comment: PostComment, isReply: boolean) => {
    if (comment.status === 'removed') {
      return (
        <div
          key={comment.id}
          className={`py-2 ${isReply ? 'ml-9' : ''}`}
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <p className="text-xs text-gray-400 italic">
            Comment removed by the committee
            {comment.removedReason ? ` — ${reportReasonLabel(comment.removedReason).toLowerCase()}` : ''}
            .
          </p>
        </div>
      );
    }

    return (
      <div key={comment.id} className={isReply ? 'ml-9' : ''}>
        <div className="py-3" style={{ borderTop: '1px solid var(--border-hairline)' }}>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-xs font-bold text-gray-900">{comment.authorName}</span>
            <span className="text-[11px] text-gray-400">{timeAgo(comment.createdAt)}</span>
          </div>
          <p className="text-sm text-gray-700 leading-relaxed mt-1 whitespace-pre-wrap">
            {comment.body}
          </p>
          <div className="flex items-center gap-3 mt-1.5">
            {canComment && !isReply && (
              <button
                onClick={() => setReplyTo(comment)}
                className="text-[11px] font-bold"
                style={{ color: 'var(--primary)' }}
              >
                Reply
              </button>
            )}
            {comment.authorId !== viewerId && (
              <ReportSheet
                targetType="comment"
                targetId={comment.id}
                postId={postId}
                reporterId={viewerId}
                reporterName={viewerName}
                subtle
              />
            )}
          </div>
        </div>
        {repliesOf(comment.id).map((reply) => renderComment(reply, true))}
      </div>
    );
  };

  return (
    <section className="mt-5">
      <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">
        {comments.filter((c) => c.status === 'live').length === 0
          ? 'No comments yet'
          : 'Comments'}
      </h2>

      {top.length === 0 && (
        <p className="text-sm text-gray-400 py-3">
          {canComment ? 'Be the first to say something useful.' : 'Nobody commented on this.'}
        </p>
      )}

      <div>{top.map((comment) => renderComment(comment, false))}</div>

      {canComment && (
        <div className="mt-4">
          {blocked && (
            <div
              className="rounded-xl p-3 mb-2 border-2"
              style={{
                borderColor: 'var(--sx-alert-critical)',
                backgroundColor: 'var(--sx-alert-critical-bg)',
              }}
              role="alert"
            >
              <p className="text-xs font-extrabold mb-1" style={{ color: 'var(--sx-alert-critical)' }}>
                This comment cannot go up as written
              </p>
              <p className="text-xs text-gray-700 leading-relaxed">{blocked.message}</p>
            </div>
          )}

          {replyTo && (
            <p className="text-[11px] text-gray-500 mb-1.5">
              Replying to {replyTo.authorName} ·{' '}
              <button onClick={() => setReplyTo(null)} className="font-bold underline">
                cancel
              </button>
            </p>
          )}

          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            maxLength={1000}
            placeholder={replyTo ? `Reply to ${replyTo.authorName}…` : 'Add something useful…'}
            className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none"
            style={{
              backgroundColor: 'var(--sx-gray-50)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-strong)',
            }}
          />
          <button
            onClick={submit}
            disabled={sending || body.trim().length < 2}
            className="w-full mt-2 py-3 rounded-xl text-white font-bold text-sm disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {sending ? 'Posting…' : replyTo ? 'Post reply' : 'Post comment'}
          </button>
        </div>
      )}
    </section>
  );
}
