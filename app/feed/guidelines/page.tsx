'use client';

/**
 * The posted content rules.
 *
 * Published, not buried: linked from the feed header, the composer, the report
 * sheet and the empty state. The rules come from `CONTENT_RULES` in
 * `lib/types/community.ts`, so the words a resident reads here are the same
 * words the posting flow enforces.
 *
 * The response-time targets are a commitment the committee makes to residents.
 * The moderation queue measures against them and shows which reports have run
 * past, so the promise is checkable rather than decorative.
 */

import Link from 'next/link';
import AppHeader from '@/components/AppHeader';
import {
  CONTENT_RULES,
  MODERATION_TARGET,
  REPORT_REASONS,
} from '@/lib/types/community';

export default function GuidelinesPage() {
  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Feed rules" showBack backHref="/feed" />

      <div className="max-w-lg lg:max-w-2xl mx-auto px-4 lg:px-8 py-5">
        <div
          className="rounded-2xl p-5 mb-5"
          style={{ backgroundColor: 'var(--brand-black)', color: 'var(--on-brand)' }}
        >
          <h1 className="font-extrabold text-lg mb-2">How we keep this usable</h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--on-brand-muted)' }}>
            1 500 households share this feed. The whole point of it is that it does not become the
            suburb WhatsApp group. Seven rules, and the first one is not negotiable.
          </p>
        </div>

        {/* The hard rule, on its own */}
        <div
          className="rounded-2xl p-5 mb-5 border-2"
          style={{
            borderColor: 'var(--sx-alert-critical)',
            backgroundColor: 'var(--sx-alert-critical-bg)',
          }}
        >
          <p
            className="text-[10px] font-bold uppercase tracking-widest mb-2"
            style={{ color: 'var(--sx-alert-critical)' }}
          >
            The one rule with no exceptions
          </p>
          <h2 className="font-extrabold text-gray-900 mb-2">{CONTENT_RULES[0].heading}</h2>
          <p className="text-sm text-gray-700 leading-relaxed">{CONTENT_RULES[0].body}</p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className="rounded-xl p-3"
              style={{ backgroundColor: 'var(--sx-success-bg)' }}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--sx-success)' }}>
                Write this
              </p>
              <p className="text-xs text-gray-700 leading-relaxed">
                &ldquo;Two men in dark overalls tried the door handles of the white Toyota outside
                number 12 at about 21:40, then walked towards the shops. One was carrying a blue
                sling bag.&rdquo;
              </p>
            </div>
            <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--sx-gray-100)' }}>
              <p className="text-[10px] font-bold uppercase tracking-wider mb-1 text-gray-500">
                Not this
              </p>
              <p className="text-xs text-gray-500 leading-relaxed">
                A description built out of someone&rsquo;s race or nationality. It fits thousands of
                your neighbours and tells nobody anything about the person you saw.
              </p>
            </div>
          </div>
        </div>

        {/* The rest */}
        <div className="space-y-3 mb-6">
          {CONTENT_RULES.slice(1).map((rule, index) => (
            <div
              key={rule.id}
              className="rounded-2xl p-4"
              style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
            >
              <div className="flex items-start gap-3">
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0"
                  style={{ backgroundColor: 'var(--primary-bg)', color: 'var(--primary)' }}
                >
                  {index + 2}
                </span>
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-gray-900">{rule.heading}</h3>
                  <p className="text-xs text-gray-600 leading-relaxed mt-1">{rule.body}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* What happens when something is reported */}
        <section className="mb-6">
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            What happens when you report something
          </h2>
          <div
            className="rounded-2xl p-4 space-y-3"
            style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
          >
            <Step n={1} title="You report it">
              Every post, comment and directory listing has a Report button. The person you report
              is never told who reported them.
            </Step>
            <Step n={2} title="A committee member reads it">
              Anything about someone&rsquo;s safety — a race description, a personal attack, somebody
              else&rsquo;s private details — we aim to look at within{' '}
              <strong>{MODERATION_TARGET.urgentHours} hours</strong>. Everything else within{' '}
              <strong>{MODERATION_TARGET.normalHours} hours</strong>.
            </Step>
            <Step n={3} title="It is taken down, or it stays">
              Either way the decision is logged with the name of the committee member who made it.
              Nothing is ever deleted outright — the record stays so the committee can be held to
              what it did.
            </Step>
            <Step n={4} title="The person who posted it is told why">
              With the reason, in plain words, and a link to ask again.
            </Step>
            <Step n={5} title="They can appeal to someone else">
              The appeal goes to a committee member who was <strong>not</strong> the one who took it
              down. The app refuses a decision from the same person — it is not a matter of good
              manners, it is in the code.
            </Step>
          </div>
        </section>

        {/* Report reasons, listed honestly */}
        <section className="mb-6">
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            What you can report something for
          </h2>
          <div
            className="rounded-2xl divide-y"
            style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
          >
            {REPORT_REASONS.map((r) => (
              <div key={r.reason} className="p-3.5" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-gray-900">{r.label}</p>
                  {r.urgent && (
                    <span
                      className="text-[9px] font-bold px-1.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--sx-alert-critical-bg)',
                        color: 'var(--sx-alert-critical)',
                      }}
                    >
                      {MODERATION_TARGET.urgentHours}H
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">{r.hint}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-gray-400 mt-3 leading-relaxed">
            There is no &ldquo;suspicious person&rdquo; option, and there will not be one. If you
            genuinely believe a crime is happening, phone security or the police — that is what
            they are for, and a post on a noticeboard is not.
          </p>
        </section>

        <div className="flex flex-col gap-2">
          <Link
            href="/feed/new"
            className="w-full py-3.5 rounded-xl text-white font-bold text-sm text-center"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            Write a post
          </Link>
          <Link
            href="/report"
            className="w-full py-3.5 rounded-xl border-2 font-bold text-sm text-center"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
          >
            Report a fault to the City instead
          </Link>
        </div>
      </div>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span
        className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0"
        style={{ backgroundColor: 'var(--sx-gray-100)', color: 'var(--text-body)' }}
      >
        {n}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-gray-900">{title}</p>
        <p className="text-xs text-gray-600 leading-relaxed mt-0.5">{children}</p>
      </div>
    </div>
  );
}
