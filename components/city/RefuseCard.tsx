'use client';

/**
 * Refuse collection day for this suburb.
 *
 * The day is not filled in yet and is NOT guessed — a wrong bin day means a bin
 * standing on the verge all weekend. Until the committee confirms it, this card
 * says so and points at Pikitup. See `REFUSE` in lib/data/cityConfig.ts.
 */

import { REFUSE, UTILITIES, refuseDayName } from '@/lib/data/cityConfig';
import { telLink, whatsappLink } from './cityFormat';

const WEEKDAY_INDEX: Record<string, number> = {
  Sunday: 0,
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
};

/** "Today", "Tomorrow", or "in 3 days" — the bit a resident actually wants. */
function whenNext(dayName: string, now = new Date()): string {
  const target = WEEKDAY_INDEX[dayName];
  if (target === undefined) return '';
  const diff = (target - now.getDay() + 7) % 7;
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `In ${diff} days`;
}

export default function RefuseCard() {
  const dayName = refuseDayName();
  const pikitup = UTILITIES.find((utility) => utility.id === 'pikitup');
  const tel = telLink(pikitup?.phone ?? null);
  const wa = whatsappLink(
    pikitup?.whatsapp ?? null,
    'Good day, which day is refuse collected in Sundowner Ext 7, Randburg?',
  );

  return (
    <div
      className="rounded-2xl px-4 py-3.5 flex items-start gap-3"
      style={{
        backgroundColor: 'var(--surface-card)',
        boxShadow: 'var(--shadow-sm)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <span className="text-2xl leading-none flex-shrink-0 w-8 text-center" aria-hidden>
        ♻️
      </span>

      <div className="flex-1 min-w-0">
        <p
          className="text-[0.625rem] font-bold uppercase"
          style={{
            color: 'var(--text-muted)',
            letterSpacing: 'var(--tracking-eyebrow)',
          }}
        >
          Bin day
        </p>

        {dayName ? (
          <>
            <p
              className="font-display leading-none mt-0.5"
              style={{ color: 'var(--text-strong)', fontSize: 'var(--text-2xl)' }}
            >
              {dayName}
            </p>
            <p
              className="font-semibold"
              style={{ color: 'var(--primary)', fontSize: 'var(--text-xs)' }}
            >
              {whenNext(dayName)}
            </p>
            {REFUSE.note && (
              <p
                className="mt-1 leading-snug"
                style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
              >
                {REFUSE.note}
              </p>
            )}
          </>
        ) : (
          <>
            <p
              className="font-extrabold mt-0.5"
              style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
            >
              Not confirmed yet
            </p>
            <p
              className="mt-1 leading-relaxed"
              style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
            >
              The committee has not confirmed which day Pikitup collects in this
              street, and a wrong day means your bin stands out all weekend. Ask
              Pikitup, or tell the committee which morning the truck comes.
            </p>
            <div className="flex gap-2 mt-2">
              {tel && (
                <a
                  href={tel}
                  className="font-bold rounded-lg px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--primary-bg)',
                    color: 'var(--primary)',
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  Phone Pikitup
                </a>
              )}
              {wa && (
                <a
                  href={wa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold rounded-lg px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--sx-success-bg)',
                    color: 'var(--sx-success)',
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  WhatsApp them
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
