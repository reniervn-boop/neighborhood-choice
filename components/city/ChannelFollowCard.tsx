'use client';

/**
 * "Follow this on WhatsApp."
 *
 * The app cannot read a WhatsApp channel — nobody can, without being logged
 * into WhatsApp (see lib/data/whatsappChannels.ts for what the public channel
 * page actually serves, which is nothing but a name and a follower count).
 *
 * What the app can do is stop pretending it is the only place to look. The
 * City Power Randburg channel is faster and more detailed than anything this
 * project will ever build, it is free, and 36 000 people already use it. The
 * honest move is to hand the resident the link and say so plainly.
 *
 * Deliberately understated: a bordered row, not a banner. It is a useful
 * pointer, not a thing the app is selling.
 */

import { ExternalLinkIcon } from '@/components/icons';
import type { WhatsAppChannel } from '@/lib/data/whatsappChannels';

interface Props {
  channels: WhatsAppChannel[];
  /** Overrides the default heading, e.g. "Faster than any of this". */
  heading?: string;
  className?: string;
}

export default function ChannelFollowCard({ channels, heading, className }: Props) {
  if (channels.length === 0) return null;

  return (
    <div
      className={`rounded-card border border-hairline p-3.5 ${className ?? ''}`}
      style={{ backgroundColor: 'var(--surface-sunken, rgba(0,0,0,0.03))' }}
    >
      <p
        className="font-bold uppercase mb-2"
        style={{
          color: 'var(--text-muted)',
          fontSize: 'var(--text-2xs)',
          letterSpacing: 'var(--tracking-eyebrow)',
        }}
      >
        {heading ?? 'Straight from the source'}
      </p>

      <div className="space-y-2">
        {channels.map((channel) => (
          <a
            key={channel.id}
            href={channel.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-start gap-3 rounded-tile px-3 py-2.5 border border-hairline"
            style={{ backgroundColor: 'var(--surface-card)' }}
          >
            {/* WhatsApp's own green, so the row is recognisable before it is
                read. Drawn rather than imported: no new dependency, and no
                hotlinked brand asset. */}
            <span
              aria-hidden="true"
              className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-0.5"
              style={{ backgroundColor: '#25D366' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="white" aria-hidden>
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 1.67c2.2 0 4.27.86 5.83 2.41a8.2 8.2 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.25 8.24a8.23 8.23 0 0 1-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.26-8.24Zm-2.6 4.1c-.17 0-.43.06-.66.31-.23.25-.86.84-.86 2.05s.88 2.38 1 2.54c.12.17 1.72 2.63 4.18 3.68.58.25 1.04.4 1.4.52.59.18 1.12.16 1.54.1.47-.07 1.45-.59 1.65-1.17.2-.57.2-1.07.14-1.17-.06-.1-.23-.17-.48-.29-.25-.13-1.45-.72-1.68-.8-.22-.08-.39-.12-.55.12-.17.25-.63.8-.77.96-.14.17-.28.19-.53.06-.25-.12-1.04-.38-1.98-1.22-.73-.65-1.23-1.46-1.37-1.7-.14-.26-.02-.39.11-.52.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.09-.17.04-.31-.02-.44-.06-.12-.55-1.33-.76-1.82-.2-.47-.4-.41-.55-.41l-.47-.01Z" />
              </svg>
            </span>

            <div className="min-w-0 flex-1">
              <p
                className="font-bold leading-snug"
                style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
              >
                {channel.name}
              </p>
              <p
                className="mt-0.5 leading-snug"
                style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
              >
                {channel.why}
              </p>
              <p
                className="mt-1 flex items-center gap-1"
                style={{ color: 'var(--text-muted)', fontSize: '10px' }}
              >
                {channel.operator} · {channel.followersAtCheck} followers
                <ExternalLinkIcon className="w-3 h-3" aria-hidden="true" />
              </p>
            </div>
          </a>
        ))}
      </div>

      <p
        className="mt-2.5 leading-snug"
        style={{ color: 'var(--text-muted)', fontSize: '10px' }}
      >
        These are official WhatsApp channels. Following one is one tap and it
        does not share your number with anybody — a channel is one-way, and the
        people who run it cannot see who follows.
      </p>
    </div>
  );
}
