/**
 * SX7RA icon set
 * ══════════════════════════════════════════════════════════════════════════════
 * One hand-authored 24px stroke family, replacing the 300-odd emoji literals
 * that were doing the job of iconography. The emoji approach failed for three
 * reasons worth writing down so nobody reaches for it again:
 *
 *   1. Seven palettes. 🏆 is gold, 🔒 is grey, 🏛️ is beige, 🎃 is orange — all
 *      sitting in identical pink circles on the home grid. No amount of
 *      container styling makes that read as one system.
 *   2. Seven optical weights. An emoji font decides its own stroke thickness
 *      and its own padding inside the em box, so the icons never line up.
 *   3. Seven renderings. The same 🗳 is a ballot box on an iPhone, a grey slab
 *      on a Samsung and a tofu box on an old Android WebView.
 *
 * Rules every icon in this file follows:
 *   · 24×24 viewBox, geometry kept inside 3–21 so every glyph has the same
 *     optical margin and they sit on one baseline when mixed.
 *   · stroke="currentColor", fill="none". Colour comes from the parent, so one
 *     icon works on white, on brand black and on a red button.
 *   · strokeWidth 1.75 — the one number that must not vary. Heroicons' outline
 *     set is 1.5 and its 24px solid set is a fill; mixing those two was why the
 *     old home grid had two icons at a visibly different weight 100px apart
 *     from each other.
 *   · round caps and joins, set once on the <svg> and inherited.
 *   · No fill-on-active trickery. The old BottomNav set fill=currentColor with
 *     strokeWidth=0 on an *outline* path, which filled the unclosed path and
 *     turned the active Events and Scores tabs into solid red blobs. Active
 *     state is colour, weight and a marker — never a fill.
 *
 * Accessibility: icons are aria-hidden by default because they almost always
 * sit next to a text label. Pass a `title` for a genuinely icon-only control
 * and the icon becomes a labelled graphic — but prefer an aria-label on the
 * button itself.
 */

import type { SVGProps } from 'react';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  /** Tailwind size classes. Defaults to w-6 h-6 (24px at the root font size). */
  className?: string;
  /** Override the shared stroke weight. Do this only for a deliberate display size. */
  strokeWidth?: number;
  /** Accessible name. Only for icons with no adjacent text label. */
  title?: string;
}

export type IconComponent = (props: IconProps) => React.JSX.Element;

/** Shared frame. Every icon below is this plus its geometry. */
function Glyph({
  className = 'w-6 h-6',
  strokeWidth = 1.75,
  title,
  children,
  ...rest
}: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

/* ── Navigation ─────────────────────────────────────────────────────────────── */

export const HomeIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.25 10.75 12 3.5l8.75 7.25" />
    <path d="M5.5 9.9V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.9" />
    <path d="M9.75 20.5v-5.25h4.5v5.25" />
  </Glyph>
);

export const MegaphoneIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.5 10.2 16 6.25v11.5L4.5 13.8z" />
    <path d="M7.4 13.9 8.7 20.1h2.5l-1.1-5.4" />
    <path d="M18.75 9.6a3.1 3.1 0 0 1 0 4.8" />
  </Glyph>
);

export const ClipboardIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M9.25 4.5H7a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 17 4.5h-2.25" />
    <path d="M9.25 3.5h5.5v2.75h-5.5z" />
    <path d="M8.75 11.5h6.5M8.75 15.25h4.25" />
  </Glyph>
);

export const GridIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.75 4.75h5v5h-5zM14.25 4.75h5v5h-5zM4.75 14.25h5v5h-5zM14.25 14.25h5v5h-5z" />
  </Glyph>
);

export const PlusIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 4.75v14.5M4.75 12h14.5" />
  </Glyph>
);

export const PlusCircleIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 8.25v7.5M8.25 12h7.5" />
  </Glyph>
);

/* ── Community & people ─────────────────────────────────────────────────────── */

export const UserIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="12" cy="8.25" r="3.75" />
    <path d="M4.75 20.5a7.25 7.25 0 0 1 14.5 0" />
  </Glyph>
);

export const UsersIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="9.25" cy="8.5" r="3.25" />
    <path d="M3.25 20.5a6 6 0 0 1 12 0" />
    <path d="M16 5.6a3.25 3.25 0 0 1 0 5.8" />
    <path d="M17.5 14.6a6 6 0 0 1 3.25 5.9" />
  </Glyph>
);

export const ChatIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.75 7.25A1.5 1.5 0 0 1 6.25 5.75h11.5a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-5.5l-4.5 3.5V15.75H6.25a1.5 1.5 0 0 1-1.5-1.5z" />
    <path d="M8.5 9.5h7M8.5 12.25h4.25" />
  </Glyph>
);

export const HandshakeIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.25 10.5 6.5 7.75h4L12 9.25l1.5-1.5h4l3.25 2.75" />
    <path d="M20.75 10.5v3.25l-4.25 4a1.6 1.6 0 0 1-2.2 0l-1.3-1.2" />
    <path d="M3.25 10.5v3.25l3.4 3.2a1.6 1.6 0 0 0 2.2 0L12 14l1.75 1.6" />
  </Glyph>
);

/* ── Association & governance ───────────────────────────────────────────────── */

export const DocumentIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M6.75 3.5h7L18.5 8.25V19a1.5 1.5 0 0 1-1.5 1.5H6.75A1.5 1.5 0 0 1 5.25 19V5A1.5 1.5 0 0 1 6.75 3.5z" />
    <path d="M13.75 3.5v4.75h4.75" />
    <path d="M8.5 13.5h6M8.5 16.5h4" />
  </Glyph>
);

export const FolderIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.5 18.25V6.75A1.5 1.5 0 0 1 5 5.25h3.9a1.5 1.5 0 0 1 1.2.6l1.05 1.4a1.5 1.5 0 0 0 1.2.6H19a1.5 1.5 0 0 1 1.5 1.5v8.9a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z" />
  </Glyph>
);

export const ScrollIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M6.75 3.5h10.5A1.5 1.5 0 0 1 18.75 5v14a1.5 1.5 0 0 1-1.5 1.5H6.75A1.5 1.5 0 0 1 5.25 19V5a1.5 1.5 0 0 1 1.5-1.5z" />
    <path d="M8.5 7.75h7M8.5 11.25h7M8.5 14.75h4.25" />
  </Glyph>
);

export const BallotIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M7.25 12.25V4.5h9.5v7.75" />
    <path d="M9.75 8.1 11.4 9.75 14.5 6.6" />
    <path d="M4.5 12.25h15V19a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5z" />
  </Glyph>
);

export const LandmarkIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.5 9.75 12 4.5l8.5 5.25" />
    <path d="M5.5 9.75v9M18.5 9.75v9" />
    <path d="M9.75 18.75v-5.5M14.25 18.75v-5.5" />
    <path d="M3.25 20.5h17.5" />
  </Glyph>
);

export const RandIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.25 16.5v-9h2.9a2.6 2.6 0 0 1 0 5.2H9.25" />
    <path d="M12.1 12.7l2.4 3.8" />
  </Glyph>
);

export const CreditCardIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.5 6.25h15A1.5 1.5 0 0 1 21 7.75v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.25v-8.5a1.5 1.5 0 0 1 1.5-1.5z" />
    <path d="M3 10.25h18" />
    <path d="M6.5 14h3.25" />
  </Glyph>
);

export const NewspaperIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.5 5.75h11.75a1.5 1.5 0 0 1 1.5 1.5V18.5H6a1.5 1.5 0 0 1-1.5-1.5z" />
    <path d="M17.75 9.5h1.75A1.5 1.5 0 0 1 21 11v6a1.5 1.5 0 0 1-1.5 1.5h-1.75" />
    <path d="M7.5 9.25h6.5M7.5 12.25h6.5M7.5 15.25h4" />
  </Glyph>
);

export const ChartIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.5 20.5h17" />
    <path d="M7.25 20.5v-7.75M12 20.5V6.5M16.75 20.5v-5" />
  </Glyph>
);

export const TrophyIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M7.75 4.5h8.5V9a4.25 4.25 0 0 1-8.5 0z" />
    <path d="M7.75 6.5H5.5a2.25 2.25 0 0 0 2.25 2.25" />
    <path d="M16.25 6.5h2.25a2.25 2.25 0 0 1-2.25 2.25" />
    <path d="M12 13.25v3.25M8.5 20.5h7" />
  </Glyph>
);

export const FlagIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M6 20.5V4" />
    <path d="M6 5h9.75l-1.5 3.25L15.75 11.5H6" />
  </Glyph>
);

export const BookIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 7.25S10.4 5.75 6.9 5.75a9.6 9.6 0 0 0-3.4.6v12a9.6 9.6 0 0 1 3.4-.6c3.5 0 5.1 1.5 5.1 1.5s1.6-1.5 5.1-1.5a9.6 9.6 0 0 1 3.4.6v-12a9.6 9.6 0 0 0-3.4-.6C13.6 5.75 12 7.25 12 7.25z" />
    <path d="M12 7.25v12" />
  </Glyph>
);

/* ── Faults, city and safety ────────────────────────────────────────────────── */

export const PotholeIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.5 16.5c1.75-1.5 4.5-2.4 8.5-2.4s6.75.9 8.5 2.4c-1.75 1.75-4.5 2.75-8.5 2.75s-6.75-1-8.5-2.75z" />
    <path d="M7.75 11.5 9.5 5.5M16.25 11.5 14.5 5.5" />
  </Glyph>
);

export const BoltIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M13.5 3.5 6.25 13.75h4.6L9.9 20.5l7.85-10.75h-4.6z" />
  </Glyph>
);

export const WifiIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.5 9.25a13 13 0 0 1 17 0" />
    <path d="M6.75 12.75a8.4 8.4 0 0 1 10.5 0" />
    <path d="M10 16.25a3.6 3.6 0 0 1 4 0" />
    <path d="M12 19.5h.01" />
  </Glyph>
);

export const DropletIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 3.75s5.5 5.1 5.5 9.4a5.5 5.5 0 0 1-11 0c0-4.3 5.5-9.4 5.5-9.4z" />
  </Glyph>
);

export const ConeIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 4.25 15.5 18h-7z" />
    <path d="M6.25 20.5h11.5" />
    <path d="M10 11.5h4" />
  </Glyph>
);

export const CityIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.25 20.5h17.5" />
    <path d="M5.5 20.5V9.5l4.5-3 4.5 3v11" />
    <path d="M14.5 20.5v-7h4.25v7" />
    <path d="M8.25 12h1.5M8.25 15.5h1.5" />
  </Glyph>
);

export const LightbulbIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M9 15.6a5.5 5.5 0 1 1 6 0V18h-6z" />
    <path d="M10 20.5h4" />
  </Glyph>
);

export const ShieldIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 3.5 4.75 6.25v5.5c0 4.1 3 7.6 7.25 8.75 4.25-1.15 7.25-4.65 7.25-8.75v-5.5z" />
  </Glyph>
);

export const ShieldCheckIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 3.5 4.75 6.25v5.5c0 4.1 3 7.6 7.25 8.75 4.25-1.15 7.25-4.65 7.25-8.75v-5.5z" />
    <path d="M9.25 11.75 11.4 13.9l3.6-3.9" />
  </Glyph>
);

export const LockIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M7.75 10.25V7.5a4.25 4.25 0 0 1 8.5 0v2.75" />
    <path d="M6.75 10.25h10.5a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H6.75a1 1 0 0 1-1-1v-7.5a1 1 0 0 1 1-1z" />
  </Glyph>
);

export const SearchIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="10.75" cy="10.75" r="6.25" />
    <path d="M15.4 15.4 20.5 20.5" />
  </Glyph>
);

export const MapPinIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 20.75s6.5-5.3 6.5-10.25a6.5 6.5 0 1 0-13 0C5.5 15.45 12 20.75 12 20.75z" />
    <circle cx="12" cy="10.25" r="2.4" />
  </Glyph>
);

export const PhoneIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.5 4.5h3l1.5 4.25-2.1 1.5a10.6 10.6 0 0 0 5.35 5.35l1.5-2.1 4.25 1.5v3a1.5 1.5 0 0 1-1.5 1.5A15.75 15.75 0 0 1 3 6a1.5 1.5 0 0 1 1.5-1.5z" />
  </Glyph>
);

export const MailIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.5 5.75h15A1.5 1.5 0 0 1 21 7.25v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.75v-9.5a1.5 1.5 0 0 1 1.5-1.5z" />
    <path d="m3.5 7 8.5 6 8.5-6" />
  </Glyph>
);

export const HousesIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M3.5 11.5 9 7l5.5 4.5v8a.75.75 0 0 1-.75.75H4.25a.75.75 0 0 1-.75-.75z" />
    <path d="M14.5 20.25h5.25a.75.75 0 0 0 .75-.75V12l-3.75-2.9-2 1.6" />
    <path d="M7.75 20.25v-4h2.5v4" />
  </Glyph>
);

/* ── Status & feedback ──────────────────────────────────────────────────────── */

export const BellIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M6.75 10.5a5.25 5.25 0 0 1 10.5 0c0 3 .85 4.5 1.75 5.25H5c.9-.75 1.75-2.25 1.75-5.25z" />
    <path d="M10.25 18.5a1.9 1.9 0 0 0 3.5 0" />
  </Glyph>
);

export const AlertTriangleIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M10.7 4.9a1.5 1.5 0 0 1 2.6 0l7.3 12.85a1.5 1.5 0 0 1-1.3 2.25H4.7a1.5 1.5 0 0 1-1.3-2.25z" />
    <path d="M12 9.75v4" />
    <path d="M12 16.6h.01" />
  </Glyph>
);

export const InfoIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11.25v5" />
    <path d="M12 7.9h.01" />
  </Glyph>
);

export const CheckIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="m5.25 12.5 4.5 4.5 9-10" />
  </Glyph>
);

export const CheckCircleIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.5 12.25 2.4 2.4 4.6-5" />
  </Glyph>
);

export const CloseIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="m6.75 6.75 10.5 10.5M17.25 6.75 6.75 17.25" />
  </Glyph>
);

export const ClockIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3.25 1.9" />
  </Glyph>
);

export const CalendarIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.75 6.5h14.5a1.5 1.5 0 0 1 1.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5H4.75A1.5 1.5 0 0 1 3.25 19V8a1.5 1.5 0 0 1 1.5-1.5z" />
    <path d="M8.25 3.5v3.5M15.75 3.5v3.5M3.25 10.75h17.5" />
  </Glyph>
);

export const PinIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M9.5 3.75h5l-.75 6 3 3v1.5H7.25v-1.5l3-3z" />
    <path d="M12 14.25v6.25" />
  </Glyph>
);

export const SparkIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M12 4 13.6 9.1 18.75 10.75 13.6 12.4 12 17.5 10.4 12.4 5.25 10.75 10.4 9.1z" />
    <path d="M18 17.25v3M16.5 18.75h3" />
  </Glyph>
);

export const RefreshIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M20 12a8 8 0 1 1-2.35-5.65" />
    <path d="M20.5 5v4h-4" />
  </Glyph>
);

export const SettingsIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4 8h16M4 16h16" />
    <circle cx="9.5" cy="8" r="2.25" />
    <circle cx="15" cy="16" r="2.25" />
  </Glyph>
);

export const ExternalLinkIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M14.25 4.5h5.25v5.25M19.5 4.5 12.25 11.75" />
    <path d="M18 13.5V18a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V7.5A1.5 1.5 0 0 1 6 6h4.5" />
  </Glyph>
);

/* ── Chevrons & arrows ──────────────────────────────────────────────────────── */

export const ChevronRightIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="m9.75 5.75 6.25 6.25-6.25 6.25" />
  </Glyph>
);

export const ChevronLeftIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="m14.25 5.75-6.25 6.25 6.25 6.25" />
  </Glyph>
);

export const ChevronDownIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="m5.75 9.75 6.25 6.25 6.25-6.25" />
  </Glyph>
);

export const ChevronUpIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="m5.75 14.25 6.25-6.25 6.25 6.25" />
  </Glyph>
);

export const ArrowRightIcon: IconComponent = (p) => (
  <Glyph {...p}>
    <path d="M4.25 12h15.5M13.5 5.75 19.75 12l-6.25 6.25" />
  </Glyph>
);
