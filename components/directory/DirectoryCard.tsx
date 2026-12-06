'use client';

/**
 * One provider in the directory.
 *
 * What a neighbour needs is a name, a number, what they do, and how many
 * people near them have used them. That is the card. No stars, because a
 * 1 500-household suburb cannot carry ratings without someone losing their
 * livelihood over a single bad week.
 *
 * The committee-verified badge says what it means in the hover text and on the
 * detail page: a committee member has spoken to this person and checked they
 * are who the listing says. It is not a guarantee of the work, and the copy
 * never implies it is.
 *
 * The card shows a plain count. The "6 people in Ext 7" breakdown lives on the
 * detail page, where it is built from the real endorsement records — the card
 * has only the count, so claiming an area here would be inventing one.
 */

import Link from 'next/link';
import { DirectoryListing, tradeInfo } from '@/lib/types/community';
import { formatPhone } from '@/lib/services/directoryService';

interface Props {
  listing: DirectoryListing;
}

export default function DirectoryCard({ listing }: Props) {
  const trade = tradeInfo(listing.trade);

  return (
    <Link
      href={`/directory/${listing.id}`}
      className="block rounded-2xl p-4 shadow-sm"
      style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
    >
      <div className="flex items-start gap-3">
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center text-lg shrink-0"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
          aria-hidden
        >
          {trade.emoji}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-gray-900 leading-snug">{listing.name}</h3>
            {listing.verified && (
              <span
                className="text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider"
                style={{ backgroundColor: 'var(--sx-success-bg)', color: 'var(--sx-success)' }}
                title="A committee member has spoken to this person and checked who they are."
              >
                Committee checked
              </span>
            )}
          </div>

          <p className="text-[11px] font-semibold mt-0.5" style={{ color: 'var(--primary)' }}>
            {trade.label}
          </p>

          <p className="text-xs text-gray-600 leading-relaxed mt-1.5 line-clamp-2">
            {listing.description}
          </p>

          <div className="flex items-center gap-3 mt-2 flex-wrap">
            <span className="text-xs font-bold text-gray-900">{formatPhone(listing.phone)}</span>
            <Endorsements listing={listing} />
          </div>

          {listing.areas.length > 0 && (
            <p className="text-[11px] text-gray-400 mt-1">Works in {listing.areas.join(', ')}</p>
          )}
        </div>
      </div>
    </Link>
  );
}

function Endorsements({ listing }: Props) {
  if (listing.endorsementCount === 0) {
    return <span className="text-[11px] text-gray-400">Nobody has recommended them yet</span>;
  }

  const people = listing.endorsementCount === 1 ? 'person' : 'people';

  return (
    <span className="text-[11px] font-semibold" style={{ color: 'var(--sx-success)' }}>
      Recommended by {listing.endorsementCount} {people}
    </span>
  );
}
