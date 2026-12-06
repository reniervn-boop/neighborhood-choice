'use client';

/**
 * One provider.
 *
 * This page carries the real "recommended by 6 people in Ext 7" breakdown,
 * built from the endorsement records rather than guessed from the listing, and
 * the removal path — the button a plumber standing in someone's kitchen can
 * watch being pressed.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { useListing } from '@/lib/hooks/useDirectory';
import {
  endorse,
  withdrawEndorsement,
  requestRemoval,
  setVerified,
  formatPhone,
  DIRECTORY_AREAS,
} from '@/lib/services/directoryService';
import { tradeInfo } from '@/lib/types/community';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import ReportSheet from '@/components/feed/ReportSheet';

export default function ListingPage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const router = useRouter();
  const { user, loading: authLoading, isCommittee } = useAuth();
  const { listing, endorsements, loading, notFound, refresh } = useListing(id);

  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState<string>(DIRECTORY_AREAS[DIRECTORY_AREAS.length - 1]);
  const [removalOpen, setRemovalOpen] = useState(false);
  const [removalNote, setRemovalNote] = useState('');

  if (authLoading) return <LoadingScreen message="Loading…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  const trade = listing ? tradeInfo(listing.trade) : null;
  const iEndorsed = Boolean(listing && listing.endorsedBy.includes(user.uid));

  const toggleEndorse = async () => {
    if (!listing) return;
    setBusy(true);
    try {
      if (iEndorsed) {
        await withdrawEndorsement(listing, user.uid);
        toast.success('Recommendation withdrawn');
      } else {
        const result = await endorse(listing, user.uid, area);
        if ('error' in result) {
          toast.error(result.error);
          return;
        }
        toast.success('Thank you — your neighbours can see that now');
      }
      refresh();
    } catch {
      toast.error('That did not go through.');
    } finally {
      setBusy(false);
    }
  };

  const doRemoval = async () => {
    if (!listing) return;
    setBusy(true);
    try {
      await requestRemoval({
        listing,
        requestedBy: user.uid,
        requestedByName: user.name,
        note: removalNote,
      });
      toast.success('Taken off the directory. The committee has been told.');
      setRemovalOpen(false);
      router.push('/directory');
    } catch {
      toast.error('Could not hide the listing. Please tell a committee member.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Directory" showBack backHref="/directory" />

      <div className="max-w-lg lg:max-w-2xl mx-auto px-4 lg:px-8 py-4">
        {loading && <p className="text-sm text-gray-400 text-center py-10">Loading…</p>}

        {notFound && (
          <div className="text-center py-12">
            <p className="text-sm font-semibold text-gray-500">That listing is not here</p>
            <p className="text-xs text-gray-400 mt-1">
              It may have been taken off at the person&rsquo;s request.
            </p>
            <Link
              href="/directory"
              className="inline-block mt-3 text-xs font-bold"
              style={{ color: 'var(--primary)' }}
            >
              Back to the directory
            </Link>
          </div>
        )}

        {listing && trade && (
          <>
            {listing.status !== 'live' && (
              <div
                className="rounded-2xl p-4 mb-3"
                style={{ backgroundColor: 'var(--sx-alert-warning-bg)' }}
              >
                <p className="text-sm font-bold" style={{ color: 'var(--sx-alert-warning)' }}>
                  This listing is hidden
                </p>
                <p className="text-xs text-gray-700 mt-1">
                  Somebody asked for it to come off. Residents cannot see it.
                </p>
              </div>
            )}

            <div
              className="rounded-2xl p-5"
              style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
            >
              <div className="flex items-start gap-4">
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shrink-0"
                  style={{ backgroundColor: 'var(--sx-gray-100)' }}
                  aria-hidden
                >
                  {trade.emoji}
                </div>
                <div className="min-w-0">
                  <h1 className="font-extrabold text-xl text-gray-900 leading-tight">
                    {listing.name}
                  </h1>
                  <p className="text-sm font-semibold mt-0.5" style={{ color: 'var(--primary)' }}>
                    {trade.label}
                  </p>
                  {listing.verified && (
                    <span
                      className="inline-block mt-2 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider"
                      style={{
                        backgroundColor: 'var(--sx-success-bg)',
                        color: 'var(--sx-success)',
                      }}
                    >
                      Committee checked
                    </span>
                  )}
                </div>
              </div>

              <p className="text-sm text-gray-700 leading-relaxed mt-4 whitespace-pre-wrap">
                {listing.description}
              </p>

              {listing.areas.length > 0 && (
                <p className="text-xs text-gray-500 mt-3">
                  <strong>Works in:</strong> {listing.areas.join(', ')}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
                <a
                  href={`tel:${listing.phone}`}
                  className="flex items-center justify-center gap-2 py-3.5 rounded-xl text-white font-bold text-sm"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  Call {formatPhone(listing.phone)}
                </a>
                {listing.whatsapp && (
                  <a
                    href={`https://wa.me/27${listing.whatsapp.slice(1)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-sm border-2"
                    style={{ borderColor: 'var(--sx-success)', color: 'var(--sx-success)' }}
                  >
                    WhatsApp
                  </a>
                )}
              </div>

              <p className="text-[11px] text-gray-400 mt-3">
                Added by {listing.addedByName}
                {listing.verifiedByName ? ` · checked by ${listing.verifiedByName}` : ''}
              </p>
            </div>

            {/* The real endorsement breakdown */}
            <div
              className="rounded-2xl p-5 mt-3"
              style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
            >
              <h2 className="font-bold text-sm text-gray-900 mb-2">Who recommends them</h2>

              {!endorsements || endorsements.total === 0 ? (
                <p className="text-xs text-gray-400">
                  Nobody has recommended them yet. If you have used them, say so — that is what
                  makes this directory worth anything.
                </p>
              ) : (
                <>
                  <p className="text-sm font-bold" style={{ color: 'var(--sx-success)' }}>
                    {endorsements.total} {endorsements.total === 1 ? 'neighbour' : 'neighbours'}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {endorsements.byArea.map((row) => (
                      <li key={row.area} className="text-xs text-gray-600">
                        {row.count} {row.count === 1 ? 'person' : 'people'} in{' '}
                        <strong>{row.area}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {!iEndorsed && (
                <label className="block mt-4">
                  <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                    Your area
                  </span>
                  <select
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
                    style={{
                      backgroundColor: 'var(--sx-gray-50)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--text-strong)',
                    }}
                  >
                    {DIRECTORY_AREAS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                onClick={toggleEndorse}
                disabled={busy}
                className="w-full mt-3 py-3.5 rounded-xl font-bold text-sm disabled:opacity-50"
                style={
                  iEndorsed
                    ? { border: '2px solid var(--border-hairline)', color: 'var(--text-body)' }
                    : { backgroundColor: 'var(--sx-success)', color: 'var(--sx-white)' }
                }
              >
                {iEndorsed ? 'Withdraw my recommendation' : 'I recommend them too'}
              </button>
              <p className="text-[11px] text-gray-400 mt-2 leading-relaxed">
                No star ratings here, on purpose. In a suburb this size one bad review ends
                somebody&rsquo;s livelihood and one grudge poisons it. If the work was poor, do not
                recommend them — and if they were dishonest, report the listing.
              </p>
            </div>

            {/* Privacy and removal */}
            <div
              className="rounded-2xl p-5 mt-3"
              style={{ backgroundColor: 'var(--sx-gray-50)', border: '1px solid var(--border-hairline)' }}
            >
              <h2 className="font-bold text-sm text-gray-900 mb-1">
                Are you {listing.name}, or here with them?
              </h2>
              <p className="text-xs text-gray-600 leading-relaxed">
                You do not have to be on this list. Tap below and the listing comes off straight
                away — no reason needed, nobody to convince, no waiting for a committee meeting.
                We never publish anyone&rsquo;s address.
              </p>
              <button
                onClick={() => setRemovalOpen(true)}
                className="w-full mt-3 py-3 rounded-xl font-bold text-sm border-2"
                style={{ borderColor: 'var(--sx-alert-critical)', color: 'var(--sx-alert-critical)' }}
              >
                Take this listing off
              </button>

              <div className="flex items-center justify-center gap-4 mt-3">
                <ReportSheet
                  targetType="directory"
                  targetId={listing.id}
                  postId={listing.id}
                  reporterId={user.uid}
                  reporterName={user.name}
                  subtle
                />
                {isCommittee && (
                  <button
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await setVerified(listing, { uid: user.uid, name: user.name }, !listing.verified);
                        toast.success(listing.verified ? 'Badge removed' : 'Marked as checked');
                        refresh();
                      } catch {
                        toast.error('That did not go through.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    disabled={busy}
                    className="text-[11px] font-bold underline"
                    style={{ color: 'var(--primary)' }}
                  >
                    {listing.verified ? 'Remove the checked badge' : 'Mark as committee checked'}
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Removal sheet */}
      {removalOpen && listing && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          style={{ backgroundColor: 'rgba(6,7,9,0.55)' }}
          onClick={() => setRemovalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-extrabold text-gray-900 mb-1">Take this listing off</h3>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              It disappears from the directory immediately. A committee member will see that it
              happened, in case somebody did it out of spite, but nobody has to approve it first.
            </p>
            <textarea
              value={removalNote}
              onChange={(e) => setRemovalNote(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="Anything you want the committee to know (optional)"
              className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none"
              style={{
                backgroundColor: 'var(--sx-gray-50)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-strong)',
              }}
            />
            <div className="flex gap-3 pt-4">
              <button
                onClick={() => setRemovalOpen(false)}
                disabled={busy}
                className="flex-1 py-3.5 rounded-xl border-2 font-bold text-sm disabled:opacity-50"
                style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
              >
                Cancel
              </button>
              <button
                onClick={doRemoval}
                disabled={busy}
                className="flex-1 py-3.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--sx-alert-critical)' }}
              >
                {busy ? 'Taking it off…' : 'Take it off'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
