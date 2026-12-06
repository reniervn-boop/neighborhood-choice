'use client';

/**
 * The chase list — tickets the City has, grouped by what is actually blocking.
 *
 * Why this exists when the Faults tab already shows every report: the Faults
 * tab answers "what did residents report?". It cannot answer the question the
 * committee asks in a meeting, which is "what are we chasing, and who do we
 * phone?". Those are different lists. A fault sent to City Power three weeks
 * ago with no reference back is invisible on a screen sorted by date logged,
 * because it looks exactly like a fault sent yesterday.
 *
 * The three buckets below are the three different phone calls:
 *
 *   No reference yet   The City has the email and has not acknowledged it.
 *                      Phone the call centre and ask for a reference. Until a
 *                      reference exists the ticket does not exist to them, so
 *                      this is the bucket that quietly loses faults.
 *   Logged, not fixed  There is a reference. Quote it and ask for progress.
 *   Never sent         Approved by the committee and never emailed to anyone.
 *                      Nobody outside this app knows about it at all.
 *
 * Everything here is read from fields the app already writes. Nothing is
 * invented: a ticket with no `sentToAgencyName` shows "agency not recorded"
 * rather than guessing from the category, because reports sent before the
 * agency was stored genuinely do not say who got them.
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { getAllReports, addCommitteeNote, recordChase } from '@/lib/services/reportService';
import { useAuth } from '@/lib/hooks/useAuth';
import type { LifecycleReport } from '@/lib/types/reports';

const DAY = 86_400_000;

/** Whole days since a timestamp. 0 means today. */
function daysSince(at: number): number {
  return Math.floor((Date.now() - at) / DAY);
}

function ageLabel(at: number): string {
  const d = daysSince(at);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  if (d < 60) return `${Math.floor(d / 7)} weeks ago`;
  return `${Math.floor(d / 30)} months ago`;
}

/**
 * How worried to be about silence.
 *
 * Deliberately not the SLA. The SLA is a promise about fixing the fault;
 * this is about whether anyone has even acknowledged it. A week of silence on
 * an acknowledgement is bad regardless of what was reported.
 */
function silenceTone(days: number): { colour: string; label: string } {
  if (days >= 21) return { colour: '#DC2626', label: 'no answer in 3 weeks' };
  if (days >= 7) return { colour: '#EA580C', label: 'over a week' };
  return { colour: '#6B7280', label: '' };
}

type Bucket = 'awaiting' | 'logged' | 'unsent';

const BUCKET_LABEL: Record<Bucket, string> = {
  awaiting: 'No reference yet',
  logged: 'Logged, not fixed',
  unsent: 'Never sent',
};

const BUCKET_BLURB: Record<Bucket, string> = {
  awaiting:
    'We emailed the City and they have not given us a reference. Phone them, ask for one, and type it in here. Until there is a reference they have no record of it.',
  logged:
    'The City has a reference for these. Quote it when you phone and ask what is happening.',
  unsent:
    'Approved by the committee and never sent to anybody. Open the fault on the Faults tab and send it.',
};

function csvCell(v: string): string {
  return `"${v.replace(/"/g, '""')}"`;
}

export default function TicketTracker() {
  const { user } = useAuth();
  const [reports, setReports] = useState<LifecycleReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bucket, setBucket] = useState<Bucket>('awaiting');
  const [refDrafts, setRefDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [chasing, setChasing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setReports(await getAllReports(300));
    } catch (err) {
      console.error('[TicketTracker] load failed', err);
      setLoadError('Could not load the tickets. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const buckets = useMemo(() => {
    const open = reports.filter((r) => typeof r.resolvedAt !== 'number');

    const awaiting = open
      .filter((r) => typeof r.sentToAgencyAt === 'number' && !r.councilReference?.trim())
      .sort((a, b) => (a.sentToAgencyAt ?? 0) - (b.sentToAgencyAt ?? 0));

    const logged = open
      .filter((r) => !!r.councilReference?.trim())
      .sort((a, b) => (a.escalatedAt ?? a.sentToAgencyAt ?? 0) - (b.escalatedAt ?? b.sentToAgencyAt ?? 0));

    // Approved, never emailed, no reference. `submitted` is excluded on
    // purpose — those are waiting on the committee to look at them, which is
    // the Faults tab's job, not a chase.
    const unsent = open
      .filter(
        (r) =>
          r.status === 'approved' &&
          typeof r.sentToAgencyAt !== 'number' &&
          !r.councilReference?.trim(),
      )
      .sort((a, b) => (a.approvedAt ?? a.createdAt) - (b.approvedAt ?? b.createdAt));

    return { awaiting, logged, unsent };
  }, [reports]);

  const rows = buckets[bucket];

  /** The one number worth saying out loud in a meeting. */
  const worstSilence = useMemo(() => {
    const oldest = buckets.awaiting[0];
    return oldest?.sentToAgencyAt ? daysSince(oldest.sentToAgencyAt) : 0;
  }, [buckets.awaiting]);

  const saveReference = async (r: LifecycleReport) => {
    const ref = (refDrafts[r.id] ?? '').trim();
    if (!ref) {
      toast('Type the reference the City gave you first.');
      return;
    }
    if (!user?.uid) {
      toast.error('You are not signed in.');
      return;
    }
    setSaving(r.id);
    try {
      await addCommitteeNote(
        r.id,
        `The City logged it under ${ref}.`,
        user.uid,
        ref,
        r.userId,
      );
      toast.success('Reference saved — the resident has been told.');
      setRefDrafts((d) => {
        const next = { ...d };
        delete next[r.id];
        return next;
      });
      await load();
    } catch (err) {
      console.error('[TicketTracker] saving the reference failed', err);
      toast.error('Could not save the reference. Try again.');
    } finally {
      setSaving(null);
    }
  };

  const logChase = async (r: LifecycleReport) => {
    if (!user?.uid) {
      toast.error('You are not signed in.');
      return;
    }
    setChasing(r.id);
    try {
      const where = r.sentToAgencyName ?? 'the City';
      await recordChase(
        r.id,
        `We phoned ${where} again about this and asked for an update.`,
        { reporterId: r.userId, chaseCount: r.chaseCount ?? 0, actorRole: 'committee' },
      );
      toast.success('Chase recorded — the resident can see we went back.');
      await load();
    } catch (err) {
      console.error('[TicketTracker] recording the chase failed', err);
      toast.error('Could not record the chase. Try again.');
    } finally {
      setChasing(null);
    }
  };

  const exportCsv = () => {
    const header = [
      'Bucket',
      'Report ID',
      'Category',
      'Title',
      'Address',
      'Logged',
      'Sent to',
      'Sent on',
      'Days waiting',
      'Council reference',
      'Times chased',
    ].map(csvCell);

    const body = rows.map((r) =>
      [
        BUCKET_LABEL[bucket],
        r.id,
        r.category,
        r.title,
        r.location?.address ?? '',
        new Date(r.createdAt).toISOString().slice(0, 10),
        r.sentToAgencyName ?? '',
        r.sentToAgencyAt ? new Date(r.sentToAgencyAt).toISOString().slice(0, 10) : '',
        r.sentToAgencyAt ? String(daysSince(r.sentToAgencyAt)) : '',
        r.councilReference ?? '',
        String(r.chaseCount ?? 0),
      ].map(csvCell).join(','),
    );

    const blob = new Blob([[header.join(','), ...body].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sx7ra-chase-list-${bucket}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${rows.length} ticket${rows.length === 1 ? '' : 's'} exported`);
  };

  if (loading) {
    return <p className="text-sm text-gray-400 py-8 text-center">Loading the chase list…</p>;
  }

  if (loadError) {
    return (
      <div className="py-8 text-center">
        <p className="text-sm text-gray-600 mb-3">{loadError}</p>
        <button
          onClick={load}
          className="text-white font-bold px-5 py-2.5 rounded-xl text-sm"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* The headline, only when there is something to be cross about. */}
      {worstSilence >= 7 && (
        <div className="rounded-xl px-3 py-2.5 border" style={{ borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }}>
          <p className="text-xs font-bold text-red-700 leading-relaxed">
            Our oldest unacknowledged ticket has been with the City for {worstSilence} days.
            {' '}{buckets.awaiting.length} ticket{buckets.awaiting.length === 1 ? '' : 's'} have no reference at all.
          </p>
        </div>
      )}

      {/* Buckets */}
      <div className="grid grid-cols-3 gap-2">
        {(['awaiting', 'logged', 'unsent'] as Bucket[]).map((b) => (
          <button
            key={b}
            onClick={() => setBucket(b)}
            className="rounded-xl border px-2 py-2.5 text-left transition-colors"
            style={{
              backgroundColor: bucket === b ? 'var(--primary-bg)' : 'white',
              borderColor: bucket === b ? 'var(--primary)' : '#E5E7EB',
            }}
          >
            <p className="text-xl font-extrabold text-gray-900 leading-none">
              {buckets[b].length}
            </p>
            <p className="text-[11px] font-semibold text-gray-500 mt-1 leading-tight">
              {BUCKET_LABEL[b]}
            </p>
          </button>
        ))}
      </div>

      <p className="text-xs text-gray-500 leading-relaxed">{BUCKET_BLURB[bucket]}</p>

      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-400">
          {rows.length} ticket{rows.length === 1 ? '' : 's'}
        </p>
        <button
          onClick={exportCsv}
          disabled={rows.length === 0}
          className="text-xs font-bold px-3 py-1.5 rounded-lg border border-gray-300 text-gray-700 disabled:opacity-40"
        >
          Export CSV
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-gray-400 py-8 text-center">
          {bucket === 'awaiting'
            ? 'Nothing waiting on a reference. Every ticket we have sent has been acknowledged.'
            : bucket === 'logged'
              ? 'No open tickets with a reference.'
              : 'Nothing approved and unsent.'}
        </p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => {
            const sentAt = r.sentToAgencyAt;
            const days = sentAt ? daysSince(sentAt) : 0;
            const tone = silenceTone(days);

            return (
              <div key={r.id} className="rounded-xl border border-gray-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 truncate">{r.title}</p>
                    <p className="text-xs text-gray-500 truncate">
                      {r.category}
                      {r.location?.address ? ` · ${r.location.address}` : ''}
                    </p>
                  </div>
                  {bucket === 'awaiting' && tone.label && (
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap text-white"
                      style={{ backgroundColor: tone.colour }}
                    >
                      {tone.label}
                    </span>
                  )}
                </div>

                <div className="mt-2 text-xs text-gray-500 space-y-0.5">
                  <p>Logged {ageLabel(r.createdAt)}</p>
                  {sentAt ? (
                    <>
                      <p>
                        Sent to{' '}
                        <strong className="text-gray-700">
                          {r.sentToAgencyName ?? 'an agency we did not record'}
                        </strong>{' '}
                        {ageLabel(sentAt)}
                      </p>
                      {/* Explicit false only. Older reports have no value at
                          all, and "we never recorded it" must not be shown as
                          "it failed". */}
                      {r.deliveryConfirmed === false && (
                        <p className="font-semibold" style={{ color: '#DC2626' }}>
                          Never actually delivered — sent from an unverified address.
                          Phone it through; chasing a reference will not help.
                        </p>
                      )}
                    </>
                  ) : (
                    <p>Not sent to anybody yet</p>
                  )}
                  {r.councilReference && (
                    <p className="font-mono text-gray-700">Ref {r.councilReference}</p>
                  )}
                  {(r.chaseCount ?? 0) > 0 && (
                    <p>
                      Chased {r.chaseCount} time{r.chaseCount === 1 ? '' : 's'}
                      {r.chasedAt ? `, last ${ageLabel(r.chasedAt)}` : ''}
                    </p>
                  )}
                </div>

                {bucket === 'awaiting' && (
                  <div className="mt-3 flex gap-2">
                    <input
                      value={refDrafts[r.id] ?? ''}
                      onChange={(e) =>
                        setRefDrafts((d) => ({ ...d, [r.id]: e.target.value }))
                      }
                      placeholder="Reference from the City"
                      className="flex-1 min-w-0 border border-gray-300 rounded-lg px-2.5 py-2 text-xs"
                    />
                    <button
                      onClick={() => saveReference(r)}
                      disabled={saving === r.id}
                      className="text-white font-bold px-3 py-2 rounded-lg text-xs disabled:opacity-50 whitespace-nowrap"
                      style={{ backgroundColor: 'var(--primary)' }}
                    >
                      {saving === r.id ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                )}

                {(bucket === 'awaiting' || bucket === 'logged') && (
                  <button
                    onClick={() => logChase(r)}
                    disabled={chasing === r.id}
                    className="mt-2 text-xs font-bold text-gray-700 border border-gray-300 rounded-lg px-3 py-1.5 disabled:opacity-50"
                  >
                    {chasing === r.id ? 'Recording…' : 'I phoned them again'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
