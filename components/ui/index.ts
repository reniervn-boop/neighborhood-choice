/**
 * SX7RA UI primitives.
 *
 * Built because app/globals.css defined ~110 design tokens and exposed five of
 * them to Tailwind, so 65 of 67 component files reached for `style={{}}`
 * instead — 499 inline style props and 432 hardcoded hex values, 93 of them
 * distinct. The tokens are now utilities (see the @theme bridge in globals.css)
 * and these eight components are the shapes those utilities make.
 *
 * Import from the barrel:
 *   import { Card, Button, Chip, SectionHeader } from '@/components/ui';
 *
 * House rules:
 *   · No inline `style` in a component that uses these. The one exception is a
 *     genuinely dynamic colour coming from data (Card's `stripe`).
 *   · No hex values. If a colour is missing, add a token in globals.css and
 *     expose it through @theme — do not hardcode it here.
 *   · Anything tappable clears 44px: `min-h-tap` / `min-w-tap`.
 *   · Icon-only controls carry an aria-label. Always.
 */

export { default as Button } from './Button';
export type { ButtonProps, ButtonVariant, ButtonSize } from './Button';

export { default as Card } from './Card';
export type { CardTone } from './Card';

export { default as Chip } from './Chip';
export type { ChipTone } from './Chip';

export { default as Sheet } from './Sheet';

export { default as EmptyState } from './EmptyState';

export { default as SectionHeader } from './SectionHeader';

export { default as Skeleton, SkeletonText, SkeletonCard, LoadingAnnouncement } from './Skeleton';

export { default as StatTile } from './StatTile';
export type { StatTone } from './StatTile';

export {
  relativeTime,
  timeUntil,
  shortDate,
  clockTime,
  dayName,
  isRecent,
  stalenessNote,
  newSinceNote,
} from './relativeTime';
