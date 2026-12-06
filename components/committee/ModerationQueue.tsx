'use client';

/**
 * The committee's moderation queue.
 *
 * Nextdoor's published model is the reference: neighbour reports → review →
 * action, with a removal time they actually publish. This queue does the same
 * three things and adds the part that matters for a voluntary association —
 * everything is on the record, and an appeal goes to somebody else.
 *
 * Three sections:
 *   1. Open reports, oldest first, each showing whether it has run past the
 *      target the committee published on the rules page.
 *   2. Appeals, where the button is disabled for the committee member who did
 *      the removal. The service refuses it too, so this is not just UI.
 *   3. The action log — every removal, restoration and appeal decision, with
 *      the name of the person who did it.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import {
  fetchOpenReports,
  fetchOpenAppeals,
  fetchModerationLog,
  fetchPost,
  fetchComments,
  removePost,
  keepPost,
  removeComment,
  decideAppeal,
} from '@/lib/services/postService';
import {
  MODERATION_TARGET,
  ModerationAppeal,
  ModerationEvent,
  Post,
  PostComment,
  PostReport,
  isPastTarget,
  reportReasonLabel,
  reportTargetHours,
} from '@/lib/types/community';

interface Props {
  userId: string;
  userName: string;
}

type Section = 'reports' | 'appeals' | 'log';

/** A report with whatever content we could load behind it. */
interface LoadedReport {
  report: PostReport;
  post: Post | null;
  comment: PostComment | null;
}

export default function ModerationQueue({ userId, userName }: Props) {
  const [section, setSection] = useState<Section>('reports');
  const [loaded, setLoaded] = useState<LoadedReport[]>([]);
  const [appeals, setAppeals] = useState<ModerationAppeal[]>([]);
  const [log, setLog] = useState<ModerationEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const moderator = useMemo(() => ({ uid: userId, name: userName }), [userId, userName]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const reports = await fetchOpenReports();

      // Pull the content behind each report. Grouped by post so a thread with
      // five reports is five rows but one read.
      const postIds = [...new Set(reports.map((r) => r.postId))];
      const posts = new Map<string, Post | null>();
      await Promise.all(
        postIds.map(async (id) => {
          try {
            posts.set(id, await fetchPost(id));
          } catch {
            posts.set(id, null);
          }
        }),
      );

      const commentsByPost = new Map<string, PostComment[]>();
      await Promise.all(
        [...new Set(reports.filter((r) => r.targetType === 'comment').map((r) => r.postId))].map(
          async (id) => {
            try {
              commentsByPost.set(id, await fetchComments(id));
            } catch {
              commentsByPost.set(id, []);
            }
          },
        ),
      );

      setLoaded(
        reports.map((report) => ({
          report,
          post: report.targetType === 'comment' ? (posts.get(report.postId) ?? null) : (posts.get(report.targetId) ?? null),
          comment:
            report.targetType === 'comment'
              ? (commentsByPost.get(report.postId) ?? []).find((c) => c.id === report.targetId) ??
                null
              : null,
        })),
      );

      setAppeals(await fetchOpenAppeals().catch(() => []));
      setLog(await fetchModerationLog().catch(() => []));
    } catch {
      toast.error('Could not load the queue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const overdue = loaded.filter((l) => isPastTarget(l.report)).length;

  return (
    <div>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h2 className="font-extrabold text-gray-900">Moderation</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            What neighbours reported, and what we did about it
          </p>
        </div>
        <button
          onClick={load}
          className="text-xs font-bold px-3 py-2 rounded-xl"
          style={{ backgroundColor: 'var(--primary-bg)', color: 'var(--primary)' }}
        >
          Refresh
        </button>
      </div>

      {/* The published target, measured */}
      <div
        className="rounded-2xl p-4 mb-4"
        style={{
          backgroundColor: overdue > 0 ? 'var(--sx-alert-critical-bg)' : 'var(--sx-success-bg)',
        }}
      >
        <p
          className="text-sm font-extrabold"
          style={{ color: overdue > 0 ? 'var(--sx-alert-critical)' : 'var(--sx-success)' }}
        >
          {loading
            ? 'Checking…'
            : overdue > 0
              ? `${overdue} ${overdue === 1 ? 'report has' : 'reports have'} run past our target`
              : 'Everything is inside our target'}
        </p>
        <p className="text-xs text-gray-600 mt-1 leading-relaxed">
          We tell residents on the{' '}
          <Link href="/feed/guidelines" className="font-bold underline">
            rules page
          </Link>{' '}
          that anything about someone&rsquo;s safety gets looked at within{' '}
          {MODERATION_TARGET.urgentHours} hours and everything else within{' '}
          {MODERATION_TARGET.normalHours} hours.
        </p>
      </div>

      {/* Sections */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        <Tab
          label={`Reports${loaded.length ? ` (${loaded.length})` : ''}`}
          active={section === 'reports'}
          onClick={() => setSection('reports')}
        />
        <Tab
          label={`Appeals${appeals.length ? ` (${appeals.length})` : ''}`}
          active={section === 'appeals'}
          onClick={() => setSection('appeals')}
        />
        <Tab label="Action log" active={section === 'log'} onClick={() => setSection('log')} />
      </div>

      {loading && <p className="text-sm text-gray-400 text-center py-8">Loading…</p>}

      {!loading && section === 'reports' && (
        <>
          {loaded.length === 0 && (
            <div className="text-center py-12">
              <div className="text-4xl mb-2" aria-hidden>
                ✓
              </div>
              <p className="text-sm font-semibold text-gray-500">Nothing reported</p>
              <p className="text-xs text-gray-400 mt-1">
                Reports from residents land here. Nothing is waiting.
              </p>
            </div>
          )}
          <div className="space-y-3">
            {loaded.map((item) => (
              <ReportRow key={item.report.id} item={item} moderator={moderator} onDone={load} />
            ))}
          </div>
        </>
      )}

      {!loading && section === 'appeals' && (
        <>
          {appeals.length === 0 && (
            <div className="text-center py-12">
              <p className="text-sm font-semibold text-gray-500">No appeals open</p>
              <p className="text-xs text-gray-400 mt-1">
                A resident whose post came down can ask for it to be looked at again.
              </p>
            </div>
          )}
          <div className="space-y-3">
            {appeals.map((appeal) => (
              <AppealRow key={appeal.id} appeal={appeal} moderator={moderator} onDone={load} />
            ))}
          </div>
        </>
      )}

      {!loading && section === 'log' && (
        <>
          {log.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-8">Nothing on the log yet.</p>
          )}
          <div
            className="rounded-2xl divide-y overflow-hidden"
            style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
          >
            {log.map((event) => (
              <div key={event.id} className="p-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <p className="text-xs font-bold text-gray-900">
                  {ACTION_LABELS[event.action] ?? event.action}
                  {event.reason ? ` — ${reportReasonLabel(event.reason)}` : ''}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {event.actorName} ({event.actorRole === 'committee' ? 'committee' : 'resident'}) ·{' '}
                  {new Date(event.createdAt).toLocaleString('en-ZA')}
                </p>
                {event.note && <p className="text-[11px] text-gray-600 mt-1">{event.note}</p>}
                {event.targetType === 'post' && (
                  <Link
                    href={`/feed/${event.targetId}`}
                    className="text-[11px] font-bold underline"
                    style={{ color: 'var(--primary)' }}
                  >
                    Open the post
                  </Link>
                )}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-gray-400 mt-3 leading-relaxed">
            Nothing is ever deleted outright — a removal is a status change with a reason and a
            name attached, so the committee can account for what it did months later.
          </p>
        </>
      )}
    </div>
  );
}

const ACTION_LABELS: Record<string, string> = {
  reported: 'Reported by a resident',
  removed: 'Taken down',
  kept: 'Left up',
  restored: 'Put back',
  pinned: 'Pinned',
  unpinned: 'Unpinned',
  hidden: 'Hidden on request',
  verified: 'Marked as committee checked',
  unverified: 'Checked badge removed',
  appeal_opened: 'Appeal opened',
  appeal_upheld: 'Appeal upheld',
  appeal_declined: 'Appeal not upheld',
};

function Tab({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap"
      style={{
        backgroundColor: active ? 'var(--primary)' : 'var(--primary-bg)',
        color: active ? 'var(--sx-white)' : 'var(--primary)',
      }}
    >
      {label}
    </button>
  );
}

function ReportRow({
  item,
  moderator,
  onDone,
}: {
  item: LoadedReport;
  moderator: { uid: string; name: string };
  onDone: () => void;
}) {
  const { report, post, comment } = item;
  const [busy, setBusy] = useState(false);
  const late = isPastTarget(report);
  const hours = reportTargetHours(report.reason);

  const take = async () => {
    setBusy(true);
    try {
      if (report.targetType === 'comment' && comment) {
        await removeComment({ comment, moderator, reason: report.reason });
      } else if (post) {
        await removePost({ post, moderator, reason: report.reason });
      } else {
        toast.error('The content is not loading — open it from the log.');
        return;
      }
      toast.success('Taken down. The resident has been told why.');
      onDone();
    } catch {
      toast.error('That did not go through.');
    } finally {
      setBusy(false);
    }
  };

  const keep = async () => {
    if (!post) return;
    setBusy(true);
    try {
      await keepPost({ post, moderator });
      toast.success('Left up, and the report is closed.');
      onDone();
    } catch {
      toast.error('That did not go through.');
    } finally {
      setBusy(false);
    }
  };

  const content = report.targetType === 'comment' ? comment?.body : post?.body;
  const heading = report.targetType === 'comment' ? `Comment on "${post?.title ?? 'a post'}"` : post?.title;

  return (
    <div
      className="rounded-2xl p-4"
      style={{
        backgroundColor: 'var(--card)',
        border: `${late ? '2px' : '1px'} solid ${late ? 'var(--sx-alert-critical)' : 'var(--border-hairline)'}`,
      }}
    >
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <span
          className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider"
          style={{
            backgroundColor:
              report.reason === 'race_description'
                ? 'var(--sx-alert-critical-bg)'
                : 'var(--sx-gray-100)',
            color:
              report.reason === 'race_description'
                ? 'var(--sx-alert-critical)'
                : 'var(--text-body)',
          }}
        >
          {reportReasonLabel(report.reason)}
        </span>
        {late && (
          <span className="text-[10px] font-bold" style={{ color: 'var(--sx-alert-critical)' }}>
            PAST OUR {hours}H TARGET
          </span>
        )}
      </div>

      <p className="text-sm font-bold text-gray-900">{heading ?? 'Content not loading'}</p>
      {content && (
        <p className="text-xs text-gray-600 mt-1 line-clamp-4 whitespace-pre-wrap">{content}</p>
      )}

      <p className="text-[11px] text-gray-400 mt-2">
        Reported by {report.reporterName} · {new Date(report.createdAt).toLocaleString('en-ZA')}
        {post ? ` · posted by ${post.authorName}` : ''}
      </p>
      {report.note && (
        <p className="text-[11px] text-gray-600 mt-1">&ldquo;{report.note}&rdquo;</p>
      )}

      {post?.status === 'removed' && (
        <p className="text-[11px] font-bold mt-2" style={{ color: 'var(--sx-alert-critical)' }}>
          Already taken down by {post.removedByName ?? 'a committee member'}.
        </p>
      )}

      <div className="flex gap-2 mt-3">
        <button
          onClick={take}
          disabled={busy}
          className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold disabled:opacity-50"
          style={{ backgroundColor: 'var(--sx-alert-critical)' }}
        >
          Take it down
        </button>
        <button
          onClick={keep}
          disabled={busy || !post}
          className="flex-1 py-2.5 rounded-xl text-xs font-bold border-2 disabled:opacity-50"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
        >
          Leave it up
        </button>
      </div>

      {post && (
        <Link
          href={`/feed/${post.id}`}
          className="block text-center text-[11px] font-bold mt-2 underline"
          style={{ color: 'var(--primary)' }}
        >
          Read the whole thread first
        </Link>
      )}
    </div>
  );
}

function AppealRow({
  appeal,
  moderator,
  onDone,
}: {
  appeal: ModerationAppeal;
  moderator: { uid: string; name: string };
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  /** The committee member who did the removal does not get to decide the appeal. */
  const barred = appeal.removedBy === moderator.uid;

  const decide = async (uphold: boolean) => {
    setBusy(true);
    const result = await decideAppeal({ appeal, moderator, uphold, note });
    setBusy(false);
    if ('error' in result) {
      toast.error(result.error);
      return;
    }
    toast.success(uphold ? 'Put back, and the resident has been told.' : 'Decision recorded.');
    onDone();
  };

  return (
    <div
      className="rounded-2xl p-4"
      style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
    >
      <p className="text-sm font-bold text-gray-900">{appeal.authorName} asked us to look again</p>
      <p className="text-xs text-gray-600 mt-1.5 leading-relaxed whitespace-pre-wrap">
        {appeal.body}
      </p>
      <p className="text-[11px] text-gray-400 mt-2">
        {new Date(appeal.createdAt).toLocaleString('en-ZA')}
      </p>
      {appeal.targetType === 'post' && (
        <Link
          href={`/feed/${appeal.targetId}`}
          className="text-[11px] font-bold underline"
          style={{ color: 'var(--primary)' }}
        >
          Read what was taken down
        </Link>
      )}

      {barred ? (
        <div
          className="rounded-xl p-3 mt-3"
          style={{ backgroundColor: 'var(--sx-alert-warning-bg)' }}
        >
          <p className="text-xs font-bold" style={{ color: 'var(--sx-alert-warning)' }}>
            You took this down, so you cannot decide the appeal.
          </p>
          <p className="text-[11px] text-gray-600 mt-1 leading-relaxed">
            Another committee member has to look at it. Pass it on.
          </p>
        </div>
      ) : (
        <>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="A line for the resident and the record"
            className="w-full mt-3 px-4 py-3 rounded-xl text-sm outline-none"
            style={{
              backgroundColor: 'var(--sx-gray-50)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-strong)',
            }}
          />
          <div className="flex gap-2 mt-2">
            <button
              onClick={() => decide(true)}
              disabled={busy}
              className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold disabled:opacity-50"
              style={{ backgroundColor: 'var(--sx-success)' }}
            >
              Put it back
            </button>
            <button
              onClick={() => decide(false)}
              disabled={busy}
              className="flex-1 py-2.5 rounded-xl text-xs font-bold border-2 disabled:opacity-50"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
            >
              It stays down
            </button>
          </div>
        </>
      )}
    </div>
  );
}
