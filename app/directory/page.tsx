'use client';

/**
 * The trusted trades and help directory.
 *
 * The one thing the young-family persona said they would pay a membership for,
 * and it did not exist. A plumber, an electrician, a gardener, a domestic
 * worker, a babysitter — with a name, a number, and how many neighbours have
 * put their name to them.
 *
 * It also carries the app's first search box. There is no search anywhere else
 * in this codebase and no search service in the stack, so it filters one
 * bounded read in the browser — instant, and it keeps working off the
 * Firestore cache when the signal goes.
 */

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { useDirectory } from '@/lib/hooks/useDirectory';
import {
  fetchListingsNeedingAttention,
  restoreListing,
  confirmRemoval,
  setVerified,
} from '@/lib/services/directoryService';
import { DirectoryListing, TRADES, tradeInfo } from '@/lib/types/community';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import DirectoryCard from '@/components/directory/DirectoryCard';

export default function DirectoryPage() {
  const router = useRouter();
  const { user, loading: authLoading, isCommittee } = useAuth();
  const directory = useDirectory();
  const [attention, setAttention] = useState<DirectoryListing[] | null>(null);

  if (authLoading) return <LoadingScreen message="Loading…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  const loadAttention = async () => {
    try {
      setAttention(await fetchListingsNeedingAttention());
    } catch {
      toast.error('Could not load the hidden listings.');
    }
  };

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Trades &amp; help" showBrand />

      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-4">
        {/* Search */}
        <div className="relative mb-3">
          <input
            value={directory.term}
            onChange={(e) => directory.setTerm(e.target.value)}
            placeholder="Search — plumber, geyser, babysitter, bakkie…"
            className="w-full pl-11 pr-4 py-3.5 rounded-xl text-sm outline-none"
            style={{
              backgroundColor: 'var(--card)',
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-strong)',
            }}
            aria-label="Search the directory"
          />
          <svg
            className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
            />
          </svg>
        </div>

        {/* Trade filter — only trades that actually have someone in them */}
        {directory.trades.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-3 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
            <TradeChip
              label="All trades"
              active={directory.trade === undefined}
              onClick={() => directory.setTrade(undefined)}
            />
            {directory.trades.map((t) => (
              <TradeChip
                key={t}
                label={`${tradeInfo(t).emoji} ${tradeInfo(t).label}`}
                active={directory.trade === t}
                onClick={() => directory.setTrade(t)}
              />
            ))}
          </div>
        )}

        {directory.loading && (
          <p className="text-sm text-gray-400 text-center py-10">Loading the directory…</p>
        )}

        {directory.error && (
          <div className="rounded-2xl p-4 text-center" style={{ backgroundColor: 'var(--sx-alert-warning-bg)' }}>
            <p className="text-sm font-semibold" style={{ color: 'var(--sx-alert-warning)' }}>
              {directory.error}
            </p>
            <button
              onClick={directory.refresh}
              className="mt-3 px-4 py-2 rounded-xl text-white text-xs font-bold"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Try again
            </button>
          </div>
        )}

        {!directory.loading && directory.all.length === 0 && !directory.error && <EmptyDirectory />}

        {!directory.loading && directory.all.length > 0 && directory.results.length === 0 && (
          <div className="text-center py-10">
            <p className="text-sm font-semibold text-gray-500">Nothing matches that</p>
            <p className="text-xs text-gray-400 mt-1">
              Try a different word, or{' '}
              <Link href="/directory/new" className="font-bold underline">
                add someone you use
              </Link>
              .
            </p>
          </div>
        )}

        {directory.results.length > 0 && (
          <>
            <p className="text-[11px] text-gray-400 mb-2">
              {directory.results.length}{' '}
              {directory.results.length === 1 ? 'person' : 'people'}
              {directory.trade ? ` under ${tradeInfo(directory.trade).label}` : ''}
            </p>
            <div className="space-y-2">
              {directory.results.map((listing) => (
                <DirectoryCard key={listing.id} listing={listing} />
              ))}
            </div>
          </>
        )}

        {/* How this works */}
        <div
          className="rounded-2xl p-4 mt-6"
          style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
        >
          <h2 className="font-bold text-sm text-gray-900 mb-2">How this directory works</h2>
          <ul className="text-xs text-gray-600 space-y-1.5 leading-relaxed">
            <li>
              <strong>Recommendations, not star ratings.</strong> This suburb is too small for
              ratings — one bad review ends a one-person business. Neighbours put their name to
              someone instead.
            </li>
            <li>
              <strong>&ldquo;Committee checked&rdquo;</strong> means a committee member has spoken
              to that person and checked who they are. It is not a guarantee of their work.
            </li>
            <li>
              <strong>Anyone listed can come off.</strong> One tap hides the listing straight away,
              no reason needed. We never publish anybody&rsquo;s address.
            </li>
            <li>
              <strong>Ask before you add someone.</strong> Most of the people here did not put
              themselves here.
            </li>
          </ul>
        </div>

        {/* Committee: hidden listings */}
        {isCommittee && (
          <div
            className="rounded-2xl p-4 mt-4"
            style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-gray-900">Committee: hidden listings</h2>
              <button
                onClick={loadAttention}
                className="text-xs font-bold px-3 py-1.5 rounded-xl"
                style={{ backgroundColor: 'var(--primary-bg)', color: 'var(--primary)' }}
              >
                {attention === null ? 'Load' : 'Refresh'}
              </button>
            </div>

            {attention !== null && attention.length === 0 && (
              <p className="text-xs text-gray-400 mt-3">Nothing hidden. Good.</p>
            )}

            {attention !== null && attention.length > 0 && (
              <div className="mt-3 space-y-2">
                {attention.map((listing) => (
                  <HiddenListingRow
                    key={listing.id}
                    listing={listing}
                    moderator={{ uid: user.uid, name: user.name }}
                    onDone={() => {
                      loadAttention();
                      directory.refresh();
                    }}
                  />
                ))}
              </div>
            )}

            <p className="text-[11px] text-gray-400 mt-3 leading-relaxed">
              A listing is hidden the moment anyone asks for it to come off — the person whose
              number is on it usually does not have an account here, so whoever is holding the
              phone gets to act. Put it back only if somebody did it out of spite.
            </p>
          </div>
        )}
      </div>

      <Link
        href="/directory/new"
        className="fixed bottom-24 lg:bottom-8 right-4 lg:right-8 z-30 flex items-center gap-2 pl-4 pr-5 py-3.5 rounded-full text-white font-bold text-sm"
        style={{ backgroundColor: 'var(--primary)', boxShadow: 'var(--shadow-fab)' }}
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        Add someone
      </Link>
    </div>
  );
}

function TradeChip({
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

function HiddenListingRow({
  listing,
  moderator,
  onDone,
}: {
  listing: DirectoryListing;
  moderator: { uid: string; name: string };
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const act = async (action: 'restore' | 'remove' | 'verify') => {
    setBusy(true);
    try {
      if (action === 'restore') await restoreListing(listing, moderator);
      if (action === 'remove') await confirmRemoval(listing, moderator);
      if (action === 'verify') await setVerified(listing, moderator, !listing.verified);
      toast.success('Done');
      onDone();
    } catch {
      toast.error('That did not go through.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--sx-gray-50)' }}>
      <p className="text-sm font-bold text-gray-900">
        {tradeInfo(listing.trade).emoji} {listing.name}
      </p>
      <p className="text-[11px] text-gray-500 mt-0.5">
        {tradeInfo(listing.trade).label} · added by {listing.addedByName}
      </p>
      {listing.hiddenNote && (
        <p className="text-[11px] text-gray-600 mt-1">&ldquo;{listing.hiddenNote}&rdquo;</p>
      )}
      <div className="flex gap-2 mt-2">
        <button
          onClick={() => act('remove')}
          disabled={busy}
          className="flex-1 py-2 rounded-lg text-white text-xs font-bold disabled:opacity-50"
          style={{ backgroundColor: 'var(--sx-alert-critical)' }}
        >
          Take off for good
        </button>
        <button
          onClick={() => act('restore')}
          disabled={busy}
          className="flex-1 py-2 rounded-lg text-xs font-bold border-2 disabled:opacity-50"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
        >
          Put it back
        </button>
      </div>
    </div>
  );
}

/** No invented listings. An empty directory on day one is the truth. */
function EmptyDirectory() {
  return (
    <div
      className="rounded-2xl p-6 text-center"
      style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
    >
      <div className="text-4xl mb-3" aria-hidden>
        🧰
      </div>
      <h2 className="font-extrabold text-gray-900 mb-2">The directory is empty</h2>
      <p className="text-sm text-gray-500 leading-relaxed mb-4">
        It fills up one neighbour at a time. Who fixed your geyser, cuts your grass, minds your
        kids or got your gate motor going again? Add them — ask them first — and the next person
        in the road does not have to start from scratch.
      </p>
      <Link
        href="/directory/new"
        className="inline-block px-6 py-3 rounded-xl text-white font-bold text-sm"
        style={{ backgroundColor: 'var(--primary)' }}
      >
        Add the first one
      </Link>
      <p className="text-[11px] text-gray-400 mt-4 leading-relaxed">
        {TRADES.length} trades to pick from, from plumbers to tutors. No star ratings — just how
        many neighbours are prepared to recommend someone.
      </p>
    </div>
  );
}
