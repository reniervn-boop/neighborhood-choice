'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SectionHeader, Sheet } from '@/components/ui';
import { ChevronRightIcon, GridIcon } from '@/components/icons';
import { DESTINATIONS } from './destinations';
import DestinationList from './DestinationList';

interface Props {
  isCommittee: boolean;
  isAdmin: boolean;
}

/**
 * The compact way through to everything else.
 *
 * The old home screen WAS this section — thirteen navigation tiles and three
 * zero-value stat tiles, with no community content anywhere. Navigation is a
 * utility, so it goes last and it goes small: four of the most-used shortcuts,
 * then one row through to the full list.
 */

/*
 * Four shortcuts, chosen on what a resident reaches for and cannot reach from
 * the bottom bar. Deliberately NOT the four the committee would pick.
 *
 * `/directory` leads because it is the app's only search and the only screen
 * with no other way in. `/noticeboard` and `/crime` are the two most-read
 * screens that lost their bar slot. `/contacts` is the one people need in a
 * hurry, and the emergency button at the top of the feed also points at it.
 */
const SHORTCUT_HREFS = ['/directory', '/noticeboard', '/crime', '/contacts'];

export default function MoreSection({ isCommittee, isAdmin }: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const shortcuts = SHORTCUT_HREFS.map((h) => DESTINATIONS.find((d) => d.href === h)).filter(
    (d): d is NonNullable<typeof d> => Boolean(d),
  );

  return (
    <section>
      <SectionHeader title="Everything else" icon={<GridIcon className="w-4 h-4" />} />

      <div className="grid grid-cols-2 gap-2">
        {shortcuts.map((d) => (
          <Link
            key={d.href}
            href={d.href}
            className="flex items-center gap-2.5 rounded-card border border-hairline bg-surface-card shadow-card px-3 py-3 min-h-tap transition-transform duration-150 ease-emphasis active:scale-[0.98]"
          >
            <span className="w-9 h-9 rounded-tile bg-surface-sunken flex items-center justify-center flex-shrink-0 text-body">
              <d.Icon className="w-5 h-5" />
            </span>
            <span className="text-sm font-bold text-strong leading-tight min-w-0">{d.label}</span>
          </Link>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setSheetOpen(true)}
        aria-haspopup="dialog"
        className="mt-2 w-full flex items-center gap-2.5 rounded-card border border-hairline bg-surface-card shadow-card px-3 py-3 min-h-tap text-left transition-transform duration-150 ease-emphasis active:scale-[0.99] lg:hidden"
      >
        <span className="w-9 h-9 rounded-tile bg-surface-sunken flex items-center justify-center flex-shrink-0 text-body">
          <GridIcon className="w-5 h-5" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-strong">Everything in the app</span>
          <span className="block text-2xs text-muted">
            Documents, AGM, ward, money, who to call
          </span>
        </span>
        <ChevronRightIcon className="w-4 h-4 flex-shrink-0 text-muted" />
      </button>

      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Everything in the app">
        <DestinationList
          isCommittee={isCommittee}
          isAdmin={isAdmin}
          onNavigate={() => setSheetOpen(false)}
        />
      </Sheet>
    </section>
  );
}
