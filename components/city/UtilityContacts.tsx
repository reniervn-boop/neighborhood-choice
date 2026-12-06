'use client';

/**
 * Tap-to-call, tap-to-WhatsApp, tap-to-email for the City entities that matter
 * in this suburb, plus the Ward 134 councillor.
 *
 * Numbers come from `lib/data/cityConfig.ts`, which cites its source for each
 * one. Nothing here is a plausible-looking guess: a contact with no verified
 * number renders without a call button rather than with a number that might
 * waste somebody's airtime at 03:00 with a burst pipe.
 */

import { UTILITIES } from '@/lib/data/cityConfig';
import { WARD } from '@/lib/data/wardConfig';
import type { UtilityContact } from '@/lib/types/city';
import { telLink, whatsappLink } from './cityFormat';

/** A round action button, matching the pattern in app/contacts/page.tsx. */
function ActionButton({
  href,
  label,
  tint,
  children,
}: {
  href: string;
  label: string;
  tint: string;
  children: React.ReactNode;
}) {
  const external = href.startsWith('http');
  return (
    <a
      href={href}
      aria-label={label}
      target={external ? '_blank' : undefined}
      rel={external ? 'noopener noreferrer' : undefined}
      className="flex items-center justify-center flex-shrink-0 rounded-full transition-transform active:scale-95"
      style={{
        backgroundColor: tint,
        width: 'var(--tap-target)',
        height: 'var(--tap-target)',
      }}
    >
      {children}
    </a>
  );
}

function PhoneIcon({ colour }: { colour: string }) {
  return (
    <svg
      className="w-5 h-5"
      style={{ color: colour }}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 5.25v1.5z"
      />
    </svg>
  );
}

function ChatIcon({ colour }: { colour: string }) {
  return (
    <svg
      className="w-5 h-5"
      style={{ color: colour }}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155"
      />
    </svg>
  );
}

function MailIcon({ colour }: { colour: string }) {
  return (
    <svg
      className="w-5 h-5"
      style={{ color: colour }}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
      />
    </svg>
  );
}

/**
 * The numbers and addresses beyond the headline one.
 *
 * The City publishes several per entity and they are not interchangeable —
 * Pikitup's illegal-dumping hotline will not take a missed collection, and the
 * bin-replacement line will not take either. These used to be dropped on the
 * floor because the config had one `phone` field, so a resident rang the call
 * centre for a stolen bin and was told to ring a different number tomorrow.
 *
 * Every number here is a real tel: link for the same reason the headline one
 * is: nobody copies a phone number off a screen by hand.
 */
function ExtraDetails({ contact }: { contact: UtilityContact }) {
  const { extraNumbers, extraEmails, sms, hours, walkIn, xHandle, whatsappNote } = contact;
  const hasAny =
    (extraNumbers?.length ?? 0) > 0 ||
    (extraEmails?.length ?? 0) > 0 ||
    !!sms ||
    !!hours ||
    !!walkIn ||
    !!xHandle ||
    !!whatsappNote;
  if (!hasAny) return null;

  const line = { color: 'var(--text-muted)', fontSize: 'var(--text-xs)' } as const;

  return (
    <div className="mt-1.5 space-y-0.5">
      {extraNumbers?.map((n) => (
        <p key={n.phone + n.label} style={line} className="leading-snug">
          {n.label}:{' '}
          <a
            href={telLink(n.phone) ?? '#'}
            className="font-bold tabular-nums"
            style={{ color: 'var(--primary)' }}
          >
            {n.phone}
          </a>
        </p>
      ))}
      {sms && (
        <p style={line} className="leading-snug">
          SMS: <span className="font-bold tabular-nums">{sms}</span>
        </p>
      )}
      {whatsappNote && (
        <p style={line} className="leading-snug">
          WhatsApp: {whatsappNote}
        </p>
      )}
      {extraEmails?.map((e) => (
        <p key={e.email + e.label} style={line} className="leading-snug break-all">
          {e.label}:{' '}
          <a href={`mailto:${e.email}`} className="font-bold" style={{ color: 'var(--primary)' }}>
            {e.email}
          </a>
        </p>
      ))}
      {hours && (
        <p style={line} className="leading-snug">
          Answered {hours}.
        </p>
      )}
      {walkIn && (
        <p style={line} className="leading-snug">
          In person: {walkIn}
        </p>
      )}
      {xHandle && (
        <p style={line} className="leading-snug">
          On X:{' '}
          <a
            href={`https://x.com/${xHandle.replace(/^@/, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold"
            style={{ color: 'var(--primary)' }}
          >
            {xHandle}
          </a>
        </p>
      )}
    </div>
  );
}

function ContactRow({ contact }: { contact: UtilityContact }) {
  const tel = telLink(contact.phone);
  const wa = whatsappLink(
    contact.whatsapp,
    `Good day, I would like to report a fault in ${'Sundowner Ext 7, Randburg'}.`,
  );

  return (
    <div
      className="rounded-2xl px-4 py-3.5"
      style={{
        backgroundColor: 'var(--surface-card)',
        boxShadow: 'var(--shadow-sm)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none flex-shrink-0 w-8 text-center" aria-hidden>
          {contact.icon}
        </span>

        <div className="flex-1 min-w-0">
          <p
            className="font-extrabold"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-base)' }}
          >
            {contact.name}
          </p>
          <p
            className="leading-snug"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
          >
            {contact.handles}
          </p>
          {contact.phone ? (
            <p
              className="font-bold tabular-nums mt-1"
              style={{ color: 'var(--primary)', fontSize: 'var(--text-sm)' }}
            >
              {contact.phone}
            </p>
          ) : (
            /* Only an apology when there is genuinely no way through. Traffic
               signals are email-only by design, and telling someone we have
               "no confirmed number" for a contact that was never meant to
               have one reads as a gap in the app rather than a fact. */
            !contact.email &&
            !contact.whatsapp && (
              <p
                className="mt-1"
                style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
              >
                No confirmed number yet — use Joburg Connect below.
              </p>
            )
          )}
          {contact.phoneNote && (
            <p
              className="mt-0.5 leading-snug"
              style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
            >
              {contact.phoneNote}
            </p>
          )}

          <ExtraDetails contact={contact} />
        </div>

        <div className="flex gap-2 flex-shrink-0">
          {tel && (
            <ActionButton
              href={tel}
              label={`Call ${contact.name}`}
              tint="var(--primary-bg)"
            >
              <PhoneIcon colour="var(--primary)" />
            </ActionButton>
          )}
          {wa && (
            <ActionButton
              href={wa}
              label={`WhatsApp ${contact.name}`}
              tint="var(--sx-success-bg)"
            >
              <ChatIcon colour="var(--sx-success)" />
            </ActionButton>
          )}
          {contact.email && (
            <ActionButton
              href={`mailto:${contact.email}`}
              label={`Email ${contact.name}`}
              tint="var(--sx-finance-bg)"
            >
              <MailIcon colour="var(--sx-finance)" />
            </ActionButton>
          )}
        </div>
      </div>

      {contact.portalUrl && (
        <a
          href={contact.portalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 mt-3 pt-2.5 font-bold"
          style={{
            borderTop: '1px solid var(--border-hairline)',
            color: 'var(--primary)',
            fontSize: 'var(--text-xs)',
          }}
        >
          {contact.portalLabel ?? 'Open their website'}
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
            />
          </svg>
        </a>
      )}
    </div>
  );
}

/** The ward councillor, who only appears once the committee has captured them. */
function CouncillorRow() {
  const { councillor, wardNumber } = WARD;
  const tel = telLink(councillor.phone ?? null);
  const wa = whatsappLink(councillor.whatsApp ?? null);
  const hasAnyContact = Boolean(tel || wa || councillor.email);

  return (
    <div
      className="rounded-2xl px-4 py-3.5"
      style={{
        backgroundColor: 'var(--surface-card)',
        boxShadow: 'var(--shadow-sm)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none flex-shrink-0 w-8 text-center" aria-hidden>
          🏛️
        </span>
        <div className="flex-1 min-w-0">
          <p
            className="font-extrabold"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-base)' }}
          >
            Ward {wardNumber} councillor
          </p>
          <p
            className="leading-snug"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
          >
            {hasAnyContact
              ? 'For a reference number that has gone cold. Go through the committee so it arrives as one list.'
              : 'The committee has not captured the councillor’s details yet. Ask at the next meeting, or use Joburg Connect above.'}
          </p>
          {councillor.phone && (
            <p
              className="font-bold tabular-nums mt-1"
              style={{ color: 'var(--primary)', fontSize: 'var(--text-sm)' }}
            >
              {councillor.phone}
            </p>
          )}
        </div>
        <div className="flex gap-2 flex-shrink-0">
          {tel && (
            <ActionButton
              href={tel}
              label="Call the ward councillor"
              tint="var(--primary-bg)"
            >
              <PhoneIcon colour="var(--primary)" />
            </ActionButton>
          )}
          {wa && (
            <ActionButton
              href={wa}
              label="WhatsApp the ward councillor"
              tint="var(--sx-success-bg)"
            >
              <ChatIcon colour="var(--sx-success)" />
            </ActionButton>
          )}
          {councillor.email && (
            <ActionButton
              href={`mailto:${councillor.email}`}
              label="Email the ward councillor"
              tint="var(--sx-finance-bg)"
            >
              <MailIcon colour="var(--sx-finance)" />
            </ActionButton>
          )}
        </div>
      </div>
    </div>
  );
}

export default function UtilityContacts() {
  return (
    <div className="space-y-2.5">
      {UTILITIES.map((contact) => (
        <ContactRow key={contact.id} contact={contact} />
      ))}
      <CouncillorRow />
      <p
        className="text-center leading-relaxed px-2"
        style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
      >
        Emergency numbers — police, ambulance, fire — are on the Contacts page.
      </p>
    </div>
  );
}
