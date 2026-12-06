'use client';

import type { ReactNode } from 'react';

interface Props {
  /** An icon component from @/components/icons, sized w-6 h-6. */
  icon?: ReactNode;
  title: string;
  /** Say what will appear here and, if you can, who puts it there. */
  body?: string;
  /** A single way forward. Two actions in an empty state is one too many. */
  action?: ReactNode;
  /**
   * "Nothing here" and "nothing here for two months" are different facts and
   * the app should not present the second as the first. Pass the stale note and
   * it is shown plainly instead of being dressed up as current.
   */
  staleNote?: string;
  compact?: boolean;
}

/**
 * The honest empty state.
 *
 * Day 1 and day 30 of this app looked identical, and an empty section looked
 * exactly like a broken one. An empty state has to say three things: that it is
 * empty on purpose, what will appear here, and what to do now.
 */
export default function EmptyState({ icon, title, body, action, staleNote, compact }: Props) {
  return (
    <div
      className={`rounded-card border border-dashed border-hairline bg-surface-sunken text-center ${
        compact ? 'px-4 py-5' : 'px-5 py-8'
      }`}
    >
      {icon ? (
        <div className="mx-auto mb-2.5 w-10 h-10 rounded-tile bg-surface-card border border-hairline flex items-center justify-center text-muted">
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-bold text-strong">{title}</p>
      {body ? <p className="text-xs text-muted leading-relaxed mt-1 max-w-xs mx-auto">{body}</p> : null}
      {staleNote ? (
        <p className="text-2xs font-semibold text-warn mt-2 uppercase tracking-wide">{staleNote}</p>
      ) : null}
      {action ? <div className="mt-3.5 flex justify-center">{action}</div> : null}
    </div>
  );
}
