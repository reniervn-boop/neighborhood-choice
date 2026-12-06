'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { PlusIcon } from '@/components/icons';
import {
  GROUP_LABELS,
  TABS,
  groupedDestinations,
  isTabActive,
  type DestinationGroup,
} from '@/components/home/destinations';

/**
 * The wide-screen sidebar.
 *
 * Reads the same catalogue as the phone's bottom bar and More sheet, so the two
 * can no longer drift apart — they previously disagreed about both the tab set
 * and the labels, and the sidebar's nine "More" items were decorated with
 * emoji (💰 📁 🏛️ 📞 🔍 🔒 🏘️ 🗳 📜) at nine different optical weights.
 */
export default function DesktopNav() {
  const pathname = usePathname();
  const { isAuthenticated, isCommittee, user } = useAuth();

  if (!isAuthenticated || pathname.startsWith('/auth')) return null;

  const groups = groupedDestinations({
    isCommittee,
    isAdmin: user?.role === 'admin',
  });

  /* The sidebar has the room to show everything, so the five phone tabs become
     the pinned top section and the rest follows, grouped. */
  const pinned = TABS;
  const pinnedHrefs = new Set(pinned.map((t) => t.href));

  return (
    <nav
      aria-label="Main"
      className="hidden lg:flex flex-col fixed top-0 left-0 h-screen w-64 z-50 border-r border-white/10 overflow-y-auto bg-surface-brand"
    >
      <div className="p-5 pb-4 flex-shrink-0">
        <Link href="/" aria-label="SX7RA home">
          <span className="bg-white rounded-tile px-3 py-2 inline-block">
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG wordmark */}
            <img src="/sx7ra-logo.svg" alt="SX7RA" className="h-8 w-auto" draggable={false} />
          </span>
        </Link>
      </div>

      <div className="px-3 space-y-0.5 flex-shrink-0">
        {pinned.map((tab) => {
          const active = isTabActive(tab, pathname);

          if (tab.raised) {
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className="flex items-center gap-3 px-4 py-2.5 rounded-field font-bold text-sm text-white my-1 bg-primary shadow-fab transition-transform duration-150 ease-emphasis active:scale-[0.98] hover:bg-primary-press"
              >
                <PlusIcon className="w-5 h-5 flex-shrink-0" strokeWidth={2.25} />
                Report a fault
              </Link>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-field font-semibold text-sm transition-colors ${
                active ? 'text-on-black-red bg-primary-tint' : 'text-white/70 hover:bg-white/5'
              }`}
            >
              <tab.Icon className="w-5 h-5 flex-shrink-0" strokeWidth={active ? 2.25 : 1.75} />
              {tab.label}
            </Link>
          );
        })}
      </div>

      {groups.map((group) => {
        const items = group.items.filter((d) => !pinnedHrefs.has(d.href));
        if (items.length === 0) return null;
        return (
          <div
            key={group.group}
            className="px-3 mt-3 pt-3 border-t border-white/10 flex-shrink-0"
          >
            <p className="px-4 mb-1 text-2xs font-bold uppercase tracking-widest text-white/25">
              {GROUP_LABELS[group.group as DestinationGroup]}
            </p>
            <div className="space-y-0.5">
              {items.map((d) => {
                const active = pathname === d.href || pathname.startsWith(`${d.href}/`);
                return (
                  <Link
                    key={d.href}
                    href={d.href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-4 py-2 rounded-field text-sm transition-colors ${
                      active ? 'text-on-black-red bg-primary-tint' : 'text-white/60 hover:bg-white/5'
                    }`}
                  >
                    <d.Icon className="w-5 h-5 flex-shrink-0" strokeWidth={active ? 2.25 : 1.75} />
                    <span className="truncate">{d.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}

      <div className="mt-auto p-5 pt-4 border-t border-white/10 flex-shrink-0">
        <p className="text-2xs leading-relaxed italic text-white/30">
          &ldquo;Working towards making SX7 a suburb of choice&rdquo;
        </p>
      </div>
    </nav>
  );
}
