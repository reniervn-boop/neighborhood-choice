'use client';

/**
 * One post on the feed.
 *
 * Street-level context, a photo if there is one, the comment count, one
 * reaction, and a report button — every element the brief calls for and
 * nothing that implies a ranking. A removed post renders as a tombstone
 * rather than vanishing: a gap nobody explains looks like censorship, and
 * "removed by the committee, and here is the reason" is the opposite.
 */

import Link from 'next/link';
import { Post, postKindInfo, reportReasonLabel } from '@/lib/types/community';
import ReportSheet from '@/components/feed/ReportSheet';

interface Props {
  post: Post;
  /** The signed-in resident, for the report button and the reaction. */
  viewerId: string;
  viewerName: string;
  reacted: boolean;
  onReact: (post: Post) => void;
  /** Committee members get the pin control and the removal reason inline. */
  isCommittee?: boolean;
  onPin?: (post: Post) => void;
  /** Set on the detail page, where the body is shown in full. */
  expanded?: boolean;
  /**
   * When the data was loaded, from the hook.
   *
   * Passed in rather than read here, so rendering a card stays pure: a
   * component that calls `Date.now()` mid-render gives a different answer on
   * every pass, which React 19's compiler rightly refuses.
   */
  now: number;
}

/** "3 minutes ago", "Yesterday", "14 Feb" — short, no library. */
export function timeAgo(ms: number, now: number = Date.now()): string {
  const seconds = Math.round((now - ms) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  const d = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${months[d.getMonth()]}`;
}

export default function PostCard({
  post,
  viewerId,
  viewerName,
  reacted,
  onReact,
  isCommittee = false,
  onPin,
  expanded = false,
  now,
}: Props) {
  const kind = postKindInfo(post.kind);
  const accent = `var(${kind.accentVar})`;
  const accentBg = `var(${kind.accentBgVar})`;
  const isMine = post.authorId === viewerId;
  const pinnedNow = post.pinned && (post.pinnedUntil === undefined || post.pinnedUntil > now);

  if (post.status === 'removed') {
    return (
      <div
        className="rounded-2xl border p-4"
        style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--sx-gray-50)' }}
      >
        <p className="text-sm font-bold text-gray-500">This post was removed</p>
        <p className="text-xs text-gray-400 mt-1 leading-relaxed">
          {post.removedReason
            ? `Reason given: ${reportReasonLabel(post.removedReason)}.`
            : 'The committee took it down.'}
          {post.removedByName ? ` Removed by ${post.removedByName}.` : ''}
        </p>
        {isMine && (
          <Link
            href="/feed/mine"
            className="inline-block mt-2 text-xs font-bold"
            style={{ color: 'var(--primary)' }}
          >
            See why, or ask the committee to look again →
          </Link>
        )}
      </div>
    );
  }

  return (
    <article
      className="rounded-2xl border shadow-sm overflow-hidden"
      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--card)' }}
    >
      {pinnedNow && (
        <div
          className="px-4 py-1.5 text-[11px] font-bold tracking-wide"
          style={{ backgroundColor: 'var(--sx-alert-warning-bg)', color: 'var(--sx-alert-warning)' }}
        >
          {post.pinnedUntil ? 'HAPPENING NOW' : 'PINNED BY THE COMMITTEE'}
        </div>
      )}

      <div className="p-4">
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
            style={{ backgroundColor: accentBg }}
            aria-hidden
          >
            {kind.emoji}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full"
                style={{ backgroundColor: accentBg, color: accent }}
              >
                {kind.label}
              </span>
              {post.street && (
                <span className="text-[11px] font-semibold text-gray-500">{post.street}</span>
              )}
            </div>

            <h3 className="font-bold text-gray-900 mt-1.5 leading-snug">
              {expanded ? (
                post.title
              ) : (
                <Link href={`/feed/${post.id}`} className="hover:underline">
                  {post.title}
                </Link>
              )}
            </h3>

            <p className="text-[11px] text-gray-400 mt-0.5">
              {post.authorName} · {timeAgo(post.createdAt)}
            </p>
          </div>
        </div>

        <p
          className={`text-sm text-gray-700 leading-relaxed mt-3 whitespace-pre-wrap ${
            expanded ? '' : 'line-clamp-4'
          }`}
        >
          {post.body}
        </p>

        {post.photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.photoUrl}
            alt=""
            className="w-full rounded-xl mt-3 object-cover"
            style={{ maxHeight: expanded ? undefined : '14rem' }}
            loading="lazy"
          />
        )}

        <div className="flex items-center gap-1 mt-4 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
          <button
            onClick={() => onReact(post)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors"
            style={{
              color: reacted ? 'var(--primary)' : 'var(--text-muted)',
              backgroundColor: reacted ? 'var(--primary-bg)' : 'transparent',
            }}
            aria-pressed={reacted}
          >
            <span aria-hidden>👍</span>
            {post.reactionCount > 0 ? post.reactionCount : ''}
            <span className="sr-only">This helped me</span>
          </button>

          <Link
            href={`/feed/${post.id}`}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-400"
          >
            <span aria-hidden>💬</span>
            {post.commentCount > 0 ? post.commentCount : 'Comment'}
          </Link>

          <div className="flex-1" />

          {isCommittee && onPin && (
            <button
              onClick={() => onPin(post)}
              className="text-xs font-semibold px-2 py-1 rounded-lg"
              style={{ color: 'var(--primary)' }}
            >
              {post.pinned ? 'Unpin' : 'Pin'}
            </button>
          )}

          {!isMine && (
            <ReportSheet
              targetType="post"
              targetId={post.id}
              postId={post.id}
              reporterId={viewerId}
              reporterName={viewerName}
            />
          )}
        </div>

        {isCommittee && post.reportCount > 0 && (
          <p className="text-[11px] font-bold mt-2" style={{ color: 'var(--sx-alert-critical)' }}>
            {post.reportCount} {post.reportCount === 1 ? 'report' : 'reports'} on this post —
            see the Moderation tab.
          </p>
        )}
      </div>
    </article>
  );
}
