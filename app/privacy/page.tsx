import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy notice — SX7RA',
  description:
    'What the Sundowner Ext 7 Residents Association does with your details, and what you can ask us to do about it.',
};

/**
 * POPIA privacy notice.
 *
 * Written to be read by the people it is about, not by a lawyer. Every claim
 * here has to stay true of the actual app — if a future change starts sharing
 * something with someone new, this page changes in the same commit.
 *
 * The information officer's address comes from an env var so the committee can
 * set a real one. With nothing configured the page says so and points at the
 * Contacts screen, rather than printing an address that may not be watched.
 */
const INFO_OFFICER_EMAIL = process.env.NEXT_PUBLIC_POPIA_CONTACT_EMAIL ?? '';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-extrabold text-gray-900">{title}</h2>
      <div className="text-sm text-gray-600 leading-relaxed space-y-2">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-white">
      <div className="px-6 pt-8 pb-6" style={{ backgroundColor: 'var(--primary)' }}>
        <Link href="/" className="text-white/80 text-sm font-semibold">
          ← Back
        </Link>
        <h1 className="text-2xl font-extrabold text-white mt-3">Privacy notice</h1>
        <p className="text-white/70 text-sm mt-1">
          How the Sundowner Ext 7 Residents Association handles your details.
        </p>
      </div>

      <div className="px-6 py-7 max-w-2xl mx-auto space-y-7 pb-24">
        <p className="text-sm text-gray-600 leading-relaxed">
          This is the plain-language version, and it is the whole of it. The
          Association is bound by the Protection of Personal Information Act
          (POPIA), which means we have to tell you what we keep, why we keep it,
          and what you can ask us to do about it.
        </p>

        <Section title="What we keep">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Your name, street address and email address.</li>
            <li>Your cell number and erf number, if you give them to us.</li>
            <li>
              Any proof-of-residency document you upload, so a committee member can
              confirm you live here.
            </li>
            <li>
              The faults you report — what, where, a photo if you add one — and the
              points you earn for reporting them.
            </li>
            <li>
              Anything you post to the community feed or the trusted-trades directory.
            </li>
            <li>
              If you turn on notifications, a device token so we can send them. No
              message content and no contacts.
            </li>
          </ul>
        </Section>

        <Section title="Why we keep it">
          <p>
            To run the association: to know who is a member, to report faults to the
            City and the Joburg Roads Agency on your behalf, to count votes at an AGM
            one per household, to send you a newsletter and a notice when something
            happens in the street.
          </p>
          <p>
            We do not sell your details and we do not hand them to advertisers.
          </p>
        </Section>

        <Section title="Who can see it">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <span className="font-bold text-gray-900">You</span> can see everything on
              your own record.
            </li>
            <li>
              <span className="font-bold text-gray-900">Committee members</span> can see
              the members&rsquo; register — name, address, contact details, membership
              status — because that is what running the association needs. Every change
              they make to a role, a membership status or a verification is recorded
              with their name against it.
            </li>
            <li>
              <span className="font-bold text-gray-900">Other residents</span> who are
              signed in can see only your name, your points, your badges and whether
              you are verified. They cannot see your email, your cell number, your
              address or your proof of residency.
            </li>
            <li>
              <span className="font-bold text-gray-900">The City and the JRA</span> get
              the detail of a fault you report — what it is and where — when we send it
              on. Your name is not part of that unless the report needs it.
            </li>
          </ul>
        </Section>

        <Section title="Where it is stored">
          <p>
            The app runs on Google Firebase, which stores the data on Google&rsquo;s
            infrastructure. Google processes it on our instruction and nothing else.
            Photos and documents you upload sit in Firebase Storage.
          </p>
        </Section>

        <Section title="How long we keep it">
          <p>
            Your record stays while you are a member and for five years after you
            leave, because the Association has to be able to answer questions about
            past membership, votes and money. Fault reports stay indefinitely — they
            are the record of what we have asked the City to fix, and that history is
            the point of keeping them.
          </p>
          <p>Ask us to delete your record sooner and we will, unless the law says we may not.</p>
        </Section>

        <Section title="What you can ask for">
          <ul className="list-disc pl-5 space-y-1.5">
            <li>A copy of everything we hold about you.</li>
            <li>A correction, if something is wrong.</li>
            <li>Deletion of your record.</li>
            <li>That we stop sending you notifications or the newsletter.</li>
          </ul>
          <p>
            You can also complain to the Information Regulator of South Africa if you
            are not happy with how we answered.
          </p>
        </Section>

        <Section title="How to ask">
          {INFO_OFFICER_EMAIL ? (
            <p>
              Email the Association&rsquo;s information officer at{' '}
              <a
                href={`mailto:${INFO_OFFICER_EMAIL}`}
                className="font-bold underline"
                style={{ color: 'var(--primary)' }}
              >
                {INFO_OFFICER_EMAIL}
              </a>
              . We will come back to you within 30 days.
            </p>
          ) : (
            <p>
              Speak to the Secretary — the contact details are on the{' '}
              <Link
                href="/contacts"
                className="font-bold underline"
                style={{ color: 'var(--primary)' }}
              >
                Contacts
              </Link>{' '}
              screen. The Association has not yet published a dedicated address for
              privacy requests, so we are not going to print one here.
            </p>
          )}
        </Section>

        <Section title="Things this app is not">
          <p>
            SX7RA is a voluntary residents association. It is not a homeowners&rsquo;
            association, a body corporate or an estate, and nothing in this app gives
            it authority over your property. Membership is voluntary and you can leave.
          </p>
        </Section>

        <div className="pt-4 border-t border-gray-100">
          <Link
            href="/"
            className="inline-block text-white font-bold px-6 py-3 rounded-xl text-sm"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            Back to the app
          </Link>
        </div>
      </div>
    </div>
  );
}
