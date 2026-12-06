import type { ReportCategory } from '@/lib/types';

/**
 * What a resident picks from, in two clearly separate lists.
 *
 * The old form put all eleven categories in one grid, which meant "Pavement"
 * sat next to "Pavement Care" and "Graffiti" next to "Poster Removal". Those
 * pairs mean opposite things — one is "something is broken, please fix it", the
 * other is "I fixed something, please give me my points" — and a single grid
 * made choosing wrong the most likely outcome.
 *
 * So the form asks one question first: are you reporting a problem, or telling
 * us about something you tidied up? Within each answer there is exactly one
 * sensible choice per real-world thing. The stored `ReportCategory` values are
 * unchanged, so existing reports, the SLA table and the agency routing all
 * still line up.
 */

export interface CategoryOption {
  value: ReportCategory;
  /** What the resident reads. Plain language, no municipal vocabulary. */
  label: string;
  icon: string;
  /** One line of help, shown under the grid when selected. */
  help?: string;
}

/** Things that are broken and belong to the City. */
export const FAULT_CATEGORIES: CategoryOption[] = [
  { value: 'Pothole', label: 'Pothole', icon: '🕳️', help: 'A hole or broken road surface.' },
  {
    value: 'Water Main',
    label: 'Water or burst pipe',
    icon: '💧',
    help: 'No water, a burst pipe, a leak running down the road, or a sewer problem.',
  },
  {
    value: 'Power Outage',
    label: 'Power is off',
    icon: '⚡',
    help: 'Your house or the whole street has no electricity, and it is not load-shedding.',
  },
  { value: 'Streetlight', label: 'Street light out', icon: '💡', help: 'A street light that is off, flickering or damaged.' },
  { value: 'Traffic Light', label: 'Robot not working', icon: '🚦', help: 'A traffic light that is out, stuck or flashing.' },
  {
    value: 'Stormwater',
    label: 'Blocked drain',
    icon: '🌧️',
    help: 'A blocked stormwater drain, or water standing in the road after rain.',
  },
  { value: 'Pavement', label: 'Pavement or kerb', icon: '🛤️', help: 'A broken pavement, missing kerb or dumped rubble on the verge.' },
  {
    value: 'Graffiti',
    label: 'Graffiti or posters',
    icon: '🎨',
    help: 'Graffiti, or illegal posters and advertising boards on poles.',
  },
  { value: 'Other', label: 'Something else', icon: '📌', help: 'Anything that does not fit above — tell us in the description.' },
];

/** Things a resident did themselves, which earn points. */
export const REWARD_CATEGORY_OPTIONS: CategoryOption[] = [
  {
    value: 'Pavement Care',
    label: 'I cleared a pavement',
    icon: '🌱',
    help: 'You cut the grass, swept or cleared the pavement outside a stand.',
  },
  {
    value: 'Poster Removal',
    label: 'I took down posters',
    icon: '🪧',
    help: 'You removed illegal posters or boards from poles in the suburb.',
  },
  {
    value: 'Garden/Greening',
    label: 'I planted or watered',
    icon: '🌸',
    help: 'You planted, watered or looked after a verge, island or public space.',
  },
];

export type ReportMode = 'fault' | 'reward';

export function optionsFor(mode: ReportMode): CategoryOption[] {
  return mode === 'fault' ? FAULT_CATEGORIES : REWARD_CATEGORY_OPTIONS;
}

export function optionFor(category: ReportCategory): CategoryOption | undefined {
  return [...FAULT_CATEGORIES, ...REWARD_CATEGORY_OPTIONS].find((o) => o.value === category);
}

/** The label used in copy, falling back to the stored value. */
export function categoryLabel(category: ReportCategory): string {
  return optionFor(category)?.label ?? category;
}

/**
 * A usable title when the resident did not type one. They may be standing in a
 * road in the rain wearing gloves; the category and the photo say more than a
 * title they were forced to invent.
 */
export function derivedTitle(category: ReportCategory, address?: string): string {
  const what = categoryLabel(category);
  const where = address?.trim();
  return where ? `${what} — ${where}`.slice(0, 100) : what;
}
