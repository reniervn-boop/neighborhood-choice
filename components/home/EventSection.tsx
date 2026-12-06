'use client';

import Link from 'next/link';
import type { CommunityEvent } from '@/lib/types/community';
import { eventKindInfo, eventPhase } from '@/lib/types/community';
import { formatRelative, formatSpan } from '@/lib/services/eventService';
import { Chip, EmptyState, SectionHeader } from '@/components/ui';
import {
  CalendarIcon,
  ChevronRightIcon,
  HandshakeIcon,
  MapPinIcon,
  UsersIcon,
} from '@/components/icons';

interface Props {
  event: CommunityEvent | null;
  /** Clock reading from useHomeFeed — never read the clock during render. */
  now: number;
}

/**
 * The next event.
 *
 * What was here before: "Halloween Monster Walk is LIVE →" written into the
 * JSX with no date check. It told residents a 2025 Halloween event was live for
 * thirteen months — the loudest possible signal that nobody is home.
 *
 * Nothing on this card is evergreen. `eventPhase()` is derived from `startsAt`
 * and `endsAt` on every render, so an event cannot outlive itself, and
 * `fetchNextEvent()` returning null gives an honest empty state rather than
 * something left over.
 */
export default function EventSection({ event, now }: Props) {
  if (!event) {
    return (
      <section>
        <SectionHeader
          title="What's on"
          icon={<CalendarIcon className="w-4 h-4" />}
          href="/events"
          linkLabel="Calendar"
        />
        <EmptyState
          compact
          icon={<CalendarIcon className="w-5 h-5" />}
          title="Nothing on the calendar"
          body="Braais, clean-ups, markets and meetings show up here. Anyone can suggest one — the committee approves it."
        />
      </section>
    );
  }

  const phase = eventPhase(event, now);
  const onNow = phase === 'on_now';
  const kind = eventKindInfo(event.kind);

  return (
    <section>
      <SectionHeader
        title="What's on"
        note={onNow ? 'Happening now' : formatRelative(event, now)}
        icon={<CalendarIcon className="w-4 h-4" />}
        href="/events"
        linkLabel="Calendar"
      />

      <Link
        href={event.href ?? '/events'}
        className="block rounded-card border border-hairline bg-surface-card shadow-card overflow-hidden transition-transform duration-150 ease-emphasis active:scale-[0.99]"
      >
        {/* The kind's own accent, which is an existing --sx-* token rather than
            a new colour. One stripe per screen; this is it. */}
        <div className="h-1.5 w-full" style={{ backgroundColor: `var(${kind.accentVar})` }} />

        <div className="flex items-start gap-3 px-4 py-3.5">
          <div
            className={`w-11 h-11 rounded-tile flex items-center justify-center flex-shrink-0 ${
              onNow ? 'bg-primary-bg text-primary' : 'bg-surface-sunken text-body'
            }`}
          >
            <HandshakeIcon className="w-5 h-5" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-strong truncate">{event.title}</p>
              {onNow ? <Chip tone="brand">On now</Chip> : null}
              {event.status === 'cancelled' ? <Chip tone="critical">Cancelled</Chip> : null}
            </div>

            {event.summary ? (
              <p className="text-xs text-body leading-snug mt-0.5 line-clamp-2">{event.summary}</p>
            ) : null}

            <p className="text-2xs text-muted mt-1.5">{formatSpan(event.startsAt, event.endsAt)}</p>

            <p className="text-2xs text-muted mt-1 flex items-center gap-1 min-w-0">
              <MapPinIcon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">{event.location}</span>
              {event.rsvpEnabled && event.rsvpCount > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <UsersIcon className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="flex-shrink-0">
                    {event.rsvpCount} {event.rsvpCount === 1 ? 'household' : 'households'}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          <ChevronRightIcon className="w-4 h-4 flex-shrink-0 mt-1 text-muted" />
        </div>
      </Link>
    </section>
  );
}
