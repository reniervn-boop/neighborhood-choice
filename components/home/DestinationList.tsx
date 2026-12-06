'use client';

import Link from 'next/link';
import { ChevronRightIcon } from '@/components/icons';
import { groupedDestinations } from './destinations';

interface Props {
  isCommittee: boolean;
  isAdmin: boolean;
  /** Called after a destination is tapped, so a sheet can close itself. */
  onNavigate?: () => void;
}

/**
 * Every destination, grouped and labelled, as one scrollable list.
 *
 * Shared by the More sheet on a phone and the "everything else" sheet on the
 * home screen, so there is exactly one place where the app's navigation is
 * written down (see ./destinations.tsx for why that matters).
 *
 * A list, not a grid of tiles. The old home screen used a 2-up grid of
 * icon-above-label tiles, which looks tidy and reads badly: thirteen two-word
 * labels in a grid give a reader nothing to scan by, and the subtitle that
 * explains what the thing is has to be dropped to make the tile square. A list
 * row fits the label, the explanation and a 44px tap target.
 */
export default function DestinationList({ isCommittee, isAdmin, onNavigate }: Props) {
  const groups = groupedDestinations({ isCommittee, isAdmin });

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <div key={group.group}>
          <h3 className="text-2xs font-bold uppercase tracking-widest text-muted mb-1.5 px-1">
            {group.label}
          </h3>
          <ul className="rounded-card border border-hairline bg-surface-card overflow-hidden">
            {group.items.map((d, i) => (
              <li key={d.href} className={i > 0 ? 'border-t border-hairline' : ''}>
                <Link
                  href={d.href}
                  onClick={onNavigate}
                  className="flex items-center gap-3 px-3.5 py-2.5 min-h-tap"
                >
                  <span className="w-9 h-9 rounded-tile bg-surface-sunken flex items-center justify-center flex-shrink-0 text-body">
                    <d.Icon className="w-5 h-5" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-strong truncate">{d.label}</span>
                    <span className="block text-2xs text-muted truncate">{d.sub}</span>
                  </span>
                  <ChevronRightIcon className="w-4 h-4 flex-shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
