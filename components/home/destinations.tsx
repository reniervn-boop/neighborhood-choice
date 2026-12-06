/**
 * One list of everywhere a resident can go.
 *
 * Why this file exists: the app had three disagreeing copies of its own
 * navigation. The bottom bar had six tabs covering nineteen-plus routes, the
 * desktop sidebar had a nine-item "More" list the phone never saw, and the home
 * screen had a thirteen-tile grid that was the only way to reach the rest — so
 * on a phone, thirteen destinations were reachable only by going Home and
 * scrolling. Adding a route meant remembering three files, and nobody did.
 *
 * Everything now reads this catalogue: the bottom bar's tabs, the More sheet,
 * the desktop sidebar, and the home screen's More section.
 *
 * Labels are the other half of the job. "Board" and "Scores" are jargon;
 * "Prospectus" is a word a diesel mechanic has no reason to know. The label is
 * what the thing IS, in the words a resident would use.
 */

import type { ReactNode } from 'react';
import {
  AlertTriangleIcon,
  BallotIcon,
  BellIcon,
  WifiIcon,
  BookIcon,
  ChartIcon,
  ChatIcon,
  ClipboardIcon,
  FolderIcon,
  HandshakeIcon,
  HomeIcon,
  HousesIcon,
  LandmarkIcon,
  LockIcon,
  MegaphoneIcon,
  NewspaperIcon,
  PhoneIcon,
  PlusIcon,
  RandIcon,
  ScrollIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  TrophyIcon,
  UserIcon,
  type IconComponent,
} from '@/components/icons';

export type DestinationGroup = 'you' | 'neighbourhood' | 'association' | 'manage';

/**
 * Where "all of my faults" lives.
 *
 * A5 built `/reports/[id]` — the detail page for one fault — but there is no
 * `/reports` index, so linking there 404s today. The full list of a resident's
 * own reports currently sits on `/profile`. Three places point at this
 * constant: the home header's open-faults tile, the home feed's see-all, and
 * the My faults row in the sheet and the sidebar.
 *
 * `app/reports/page.tsx` now exists, so this points at the real screen.
 * Individual fault rows link straight to `/reports/{id}`.
 */
export const MY_FAULTS_HREF = '/reports';

export interface Destination {
  href: string;
  /** What a resident would call it. Plain language, SA English. */
  label: string;
  /** One line, lowercase-ish, saying what is behind the link. */
  sub: string;
  Icon: IconComponent;
  group: DestinationGroup;
  /** Committee / BOD only. */
  committeeOnly?: boolean;
  /** Legacy admin role only. */
  adminOnly?: boolean;
  /**
   * Built by another agent this round. Flagged so the integrator can see at a
   * glance which links depend on work landing, not so the UI treats them
   * differently — a resident should never see "coming soon" in a nav list.
   */
  newThisRound?: boolean;
}

export const GROUP_LABELS: Record<DestinationGroup, string> = {
  you: 'You',
  neighbourhood: 'Our neighbourhood',
  association: 'The association',
  manage: 'Manage',
};

/* ── The bottom bar ─────────────────────────────────────────────────────────────
 *
 * Five slots, with the report action raised in the middle. Six routes wanted
 * them and four got them, so the reasoning is written down here rather than
 * argued again later.
 *
 *   Home        what has happened here
 *   Neighbours  /feed — the only place residents can say anything to each
 *               other, and the thing the app was actually missing. Opened more
 *               than any other screen once it has anything in it.
 *   Report      the raised centre action. The app's purpose.
 *   Outages     /city — power, water, fibre and roads for this block. Checked
 *               two or three times a day in Johannesburg; nothing else in the
 *               app is a daily habit in the same way. Called "Power" until the
 *               screen grew past load-shedding.
 *   More        everything else, in a sheet. Not a dumping ground: it is
 *               grouped and labelled, and it is the only bar slot that can
 *               absorb a new route without another argument like this one.
 *
 * ── What did not get a slot, and where it went instead ────────────────────────
 *
 * Points and badges (/leaderboard). Dropped from the bar outright. It is a
 *   podium on which every resident currently has zero points, and it was
 *   holding a permanent slot while the resident's own fault reports had none —
 *   the incentives exactly backwards: reward the reporting, hide the result.
 *   Now: a "Your points" tile in the home header, and under You in the sheet.
 *
 * My faults (/reports). The closest thing to a loss here, because this is the
 *   single thing residents most want to see and it used to be the fifth block
 *   of the sixth tab. It is not buried any more, and what replaced the tab is
 *   arguably better than one: the home header's first stat tile shows the
 *   number of open faults WITHOUT a tap, and the home feed gives the faults
 *   their own section with live status and a "see all". A tab would show a
 *   label; the header shows the count.
 *
 * Noticeboard (/noticeboard). The home feed's second content section IS the
 *   noticeboard — the latest three announcements with "3 new since Tuesday"
 *   and a see-all. It is the one candidate whose content the home screen
 *   already shows, so it costs a resident one tap either way.
 *
 * Who to call (/directory). The app's only search, and genuinely useful, but
 *   it is a look-it-up-when-you-need-it screen, not a daily one: nobody opens
 *   a trades directory out of habit. It is the first shortcut on the home
 *   screen's "Everything else" grid and sits under Our neighbourhood in the
 *   sheet.
 *
 * Events (/events). Was a bar tab, and should not have been: an association
 *   runs a handful of events a year. The home feed shows the next one with its
 *   real dates, and the calendar is one tap from there.
 *
 * Profile. Was a bar tab. The avatar in the home header and the notification
 *   bell in every header cover it, and it is the first row under You.
 *
 * ── The rule for the next person ──────────────────────────────────────────────
 * Five slots is the ceiling, and a sixth is not a compromise — it is how you
 * get a bar nobody can read at a glance. Adding a route means taking one out,
 * and the test is habit, not importance: how often does a resident open this
 * WITHOUT being sent there by something else? Everything else belongs in the
 * sheet, which is sorted, labelled and one tap deep.
 * ──────────────────────────────────────────────────────────────────────────── */

export interface Tab {
  href: string;
  label: string;
  Icon: IconComponent;
  /** The raised centre action. */
  raised?: boolean;
  /** Treat any path under this prefix as the active tab. */
  match?: string[];
}

export const TABS: Tab[] = [
  { href: '/', label: 'Home', Icon: HomeIcon },
  { href: '/feed', label: 'Neighbours', Icon: ChatIcon },
  { href: '/report', label: 'Report', Icon: PlusIcon, raised: true },
  // Was 'Power' with a bolt, which was accurate when /city was a single
  // load-shedding card. That screen now carries water, fibre, roads, refuse
  // and who-to-phone as well, and a resident whose water is off has no reason
  // to tap a lightning bolt. The label names the reason people open it.
  { href: '/city', label: 'Outages', Icon: AlertTriangleIcon },
];

export const DESTINATIONS: Destination[] = [
  /* ── You ── */
  {
    href: '/profile',
    label: 'My profile',
    sub: 'Your details, membership and notifications',
    Icon: UserIcon,
    group: 'you',
  },
  {
    href: MY_FAULTS_HREF,
    label: 'My faults',
    sub: 'Everything you have reported, and where it stands',
    Icon: ClipboardIcon,
    group: 'you',
    newThisRound: true,
  },
  {
    href: '/notifications',
    label: 'Notifications',
    sub: 'Everything the app has told you, newest first',
    Icon: BellIcon,
    group: 'you',
  },
  {
    href: '/leaderboard',
    label: 'Points and badges',
    sub: 'Who is doing the reporting',
    Icon: TrophyIcon,
    group: 'you',
  },

  /* ── Our neighbourhood ── */
  {
    href: '/feed',
    label: 'Neighbours',
    sub: 'Ask, offer, lost and found',
    Icon: ChatIcon,
    group: 'neighbourhood',
    newThisRound: true,
  },
  {
    href: '/directory',
    label: 'Who to call',
    sub: 'Plumbers, electricians and other trades neighbours use',
    Icon: BookIcon,
    group: 'neighbourhood',
    newThisRound: true,
  },
  {
    href: '/city',
    label: 'Power, water and fibre',
    sub: 'Load-shedding, outages, road closures and who to phone',
    Icon: AlertTriangleIcon,
    group: 'neighbourhood',
    newThisRound: true,
  },
  {
    href: '/councillors',
    label: 'Find your councillor',
    sub: 'Every councillor elected in 2026 — search by ward, name or party',
    Icon: LandmarkIcon,
    group: 'neighbourhood',
    newThisRound: true,
  },
  {
    href: '/network',
    // Was 'Known outages', which collided with the Outages tab the moment
    // /city was renamed — two rows called outages going to different screens.
    // This one is the providers' own status pages, so it says so.
    label: 'Provider status',
    sub: 'Internet, fibre and the services apps run on',
    Icon: WifiIcon,
    group: 'neighbourhood',
  },
  {
    href: '/crime',
    label: 'Crime in the area',
    sub: 'What has been reported, and where',
    Icon: SearchIcon,
    group: 'neighbourhood',
  },
  {
    href: '/security',
    label: 'Security',
    sub: 'Our provider, patrols and quotes',
    Icon: LockIcon,
    group: 'neighbourhood',
  },
  {
    href: '/contacts',
    label: 'Important numbers',
    sub: 'SAPS, ambulance, City Power, water',
    Icon: PhoneIcon,
    group: 'neighbourhood',
  },
  {
    href: '/events',
    label: "What's on",
    sub: 'Clean-ups, meetings and get-togethers',
    Icon: HandshakeIcon,
    group: 'neighbourhood',
  },

  /* ── The association ── */
  {
    href: '/noticeboard',
    label: 'Noticeboard',
    sub: 'Announcements and alerts from the committee',
    Icon: MegaphoneIcon,
    group: 'association',
  },
  {
    href: '/newsletters',
    label: 'Newsletters',
    sub: 'Every edition, newest first',
    Icon: NewspaperIcon,
    group: 'association',
  },
  {
    href: '/agm',
    label: 'AGM and voting',
    sub: 'Nominations, voting and results',
    Icon: BallotIcon,
    group: 'association',
  },
  {
    href: '/finance',
    label: 'Money',
    sub: 'What we collect and what it pays for',
    Icon: RandIcon,
    group: 'association',
  },
  {
    href: '/documents',
    label: 'Documents',
    sub: 'Minutes, reports, forms and templates',
    Icon: FolderIcon,
    group: 'association',
  },
  {
    href: '/governance',
    label: 'Rules and constitution',
    sub: 'How the association is run, and by whom',
    Icon: ScrollIcon,
    group: 'association',
  },
  {
    href: '/ward',
    label: 'Ward 134',
    sub: 'Our councillor and open petitions',
    Icon: LandmarkIcon,
    group: 'association',
  },
  {
    // One route in to every dashboard. The individual screens stay exactly
    // where they are — a resident with a burst pipe should still land on the
    // Outages tab, not on an index. This is for whoever is running the
    // association and arrives with "how are we doing?" instead.
    href: '/dashboards',
    label: 'All dashboards',
    sub: 'Ward, neighbourhood and safety in one place',
    Icon: ChartIcon,
    group: 'association',
    newThisRound: true,
  },
  {
    href: '/scoreboard',
    label: 'How the City is doing',
    sub: 'Faults fixed, faults overdue',
    Icon: ChartIcon,
    group: 'association',
    newThisRound: true,
  },
  {
    href: '/prospectus',
    label: 'About our suburb',
    sub: 'Property, local business and sponsors',
    Icon: HousesIcon,
    group: 'association',
  },

  /* ── Manage ── */
  {
    href: '/committee',
    label: 'Committee panel',
    sub: 'Post notices, handle faults, run the AGM',
    Icon: SettingsIcon,
    group: 'manage',
    committeeOnly: true,
  },
  {
    href: '/admin',
    label: 'Admin',
    sub: 'Manage reports and residents',
    Icon: ShieldIcon,
    group: 'manage',
    adminOnly: true,
  },
];

/** The destinations a given resident may see, grouped, in display order. */
export function visibleDestinations({
  isCommittee,
  isAdmin,
}: {
  isCommittee: boolean;
  isAdmin: boolean;
}): Destination[] {
  return DESTINATIONS.filter((d) => {
    if (d.committeeOnly) return isCommittee;
    if (d.adminOnly) return isAdmin && !isCommittee;
    return true;
  });
}

export function groupedDestinations(opts: { isCommittee: boolean; isAdmin: boolean }) {
  const all = visibleDestinations(opts);
  const order: DestinationGroup[] = ['you', 'neighbourhood', 'association', 'manage'];
  return order
    .map((group) => ({ group, label: GROUP_LABELS[group], items: all.filter((d) => d.group === group) }))
    .filter((g) => g.items.length > 0);
}

/** Is this tab the active one for the current path? */
export function isTabActive(tab: Pick<Tab, 'href' | 'match'>, pathname: string): boolean {
  if (tab.href === '/') return pathname === '/';
  const prefixes = tab.match ?? [tab.href];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Render helper so callers do not repeat the icon sizing. */
export function destinationIcon(d: Destination, className = 'w-5 h-5'): ReactNode {
  const { Icon } = d;
  return <Icon className={className} />;
}
