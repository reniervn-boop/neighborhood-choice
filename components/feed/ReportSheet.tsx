'use client';

/**
 * The report button, and the sheet behind it.
 *
 * This component is why the feed is allowed to exist: it is on every
 * resident-authored thing in the app — posts, comments and directory listings
 * — so nothing a neighbour writes is published without a way for another
 * neighbour to flag it.
 *
 * The reasons come from `REPORT_REASONS`, which puts "describes a person by
 * race or nationality" first and offers nothing resembling "suspicious
 * person". What a report form offers is what residents learn to look for.
 */

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { reportContent } from '@/lib/services/postService';
import {
  MODERATION_TARGET,
  ModerationTargetType,
  REPORT_REASONS,
  ReportReason,
} from '@/lib/types/community';

interface Props {
  targetType: ModerationTargetType;
  targetId: string;
  /** The post this sits under. Same as `targetId` for a post or a listing. */
  postId: string;
  reporterId: string;
  reporterName: string;
  /** Rendered as a plain text link rather than a button. */
  subtle?: boolean;
  onReported?: () => void;
}

const LABELS: Record<ModerationTargetType, string> = {
  post: 'this post',
  comment: 'this comment',
  directory: 'this listing',
};

export default function ReportSheet({
  targetType,
  targetId,
  postId,
  reporterId,
  reporterName,
  subtle = false,
  onReported,
}: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!reason) {
      toast.error('Pick a reason first.');
      return;
    }
    setSending(true);
    const result = await reportContent({
      targetType,
      targetId,
      postId,
      reporterId,
      reporterName,
      reason,
      note,
    });
    setSending(false);

    if ('error' in result) {
      toast.error(result.error);
      return;
    }
    setDone(true);
    onReported?.();
  };

  const close = () => {
    setOpen(false);
    setReason(null);
    setNote('');
    setDone(false);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={
          subtle
            ? 'text-[11px] text-gray-400 underline underline-offset-2'
            : 'text-xs font-semibold text-gray-400 px-2 py-1 rounded-lg'
        }
        aria-label={`Report ${LABELS[targetType]}`}
      >
        Report
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          style={{ backgroundColor: 'rgba(6,7,9,0.55)' }}
          onClick={close}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[88dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {done ? (
              <div className="text-center py-4">
                <div className="text-3xl mb-3">✓</div>
                <h3 className="font-extrabold text-gray-900 mb-2">Thank you</h3>
                <p className="text-sm text-gray-500 leading-relaxed mb-5">
                  The committee has it. We aim to look at anything about someone&rsquo;s safety
                  within {MODERATION_TARGET.urgentHours} hours, and everything else within{' '}
                  {MODERATION_TARGET.normalHours} hours. We will not tell the person who
                  reported them.
                </p>
                <button
                  onClick={close}
                  className="w-full py-3.5 rounded-xl text-white font-bold text-sm"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  Done
                </button>
              </div>
            ) : (
              <>
                <h3 className="font-extrabold text-gray-900 mb-1">
                  Report {LABELS[targetType]}
                </h3>
                <p className="text-xs text-gray-400 mb-4 leading-relaxed">
                  A committee member reads every report. The person you are reporting is never
                  told who reported them.
                </p>

                <div className="space-y-2 mb-4">
                  {REPORT_REASONS.map((r) => (
                    <button
                      key={r.reason}
                      onClick={() => setReason(r.reason)}
                      className="w-full text-left p-3 rounded-xl border-2 transition-colors"
                      style={{
                        borderColor:
                          reason === r.reason ? 'var(--primary)' : 'var(--border-hairline)',
                        backgroundColor:
                          reason === r.reason ? 'var(--primary-bg)' : 'var(--sx-gray-50)',
                      }}
                    >
                      <span className="block text-sm font-bold text-gray-900">{r.label}</span>
                      <span className="block text-[11px] text-gray-500 mt-0.5">{r.hint}</span>
                    </button>
                  ))}
                </div>

                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={400}
                  placeholder="Anything else the committee should know (optional)"
                  className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none"
                  style={{
                    backgroundColor: 'var(--sx-gray-50)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-strong)',
                  }}
                />

                <div className="flex gap-3 pt-4">
                  <button
                    onClick={close}
                    disabled={sending}
                    className="flex-1 py-3.5 rounded-xl border-2 font-bold text-sm disabled:opacity-50"
                    style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={submit}
                    disabled={sending || !reason}
                    className="flex-1 py-3.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
                    style={{ backgroundColor: 'var(--primary)' }}
                  >
                    {sending ? 'Sending…' : 'Send report'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
