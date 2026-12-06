'use client';

/**
 * "Is the internet down, or is it just me?"
 *
 * ── The decision this component exists to get right ─────────────────────────
 * Atomic's status page reported ONEPARTIALOUTAGE on the day this was built,
 * and rendering that badge would have told the suburb their internet was
 * broken. It was not: every fibre network and the ISP core were operational,
 * and the single degraded component was Atomic's support chat, on an incident
 * that had been open for 87 days.
 *
 * So the headline here answers only the connectivity question, and the help
 * desk gets a separate, quieter line that matters only once you already know
 * something is wrong. Incidents older than NETWORK_STALE_INCIDENT_MS are shown
 * with their real age and demoted, because a three-month-old "INVESTIGATING"
 * banner presented as news teaches people to ignore the card.
 */

import { useState } from 'react';
import { Card } from '@/components/ui';
import { NETWORK_STALE_INCIDENT_MS } from '@/lib/data/cityConfig';
import {
  TROUBLESHOOT_OUTCOMES,
  TROUBLESHOOT_STEPS,
} from '@/lib/data/networkTroubleshooting';
import NetworkChain, { healthColour, healthLabel } from '@/components/city/NetworkChain';
import ProviderRow from '@/components/city/ProviderRow';
import type {
  NetworkHealth,
  NetworkProviderView,
  NetworkStatusView,
} from '@/lib/types/city';

interface Props {
  view: NetworkStatusView | null;
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
  now: number;
  /**
   * 'line'  — only the providers on the path to this house. The City screen
   *           uses this: somebody there is asking about their own internet.
   * 'all'   — adds the wider-internet providers. The Outages screen uses it.
   */
  scope?: 'line' | 'all';
}

// ─── Words and colours ───────────────────────────────────────────────────────

/** Plain-language headline for the connectivity question. */
function connectivityWords(health: NetworkHealth): { title: string; body: string } {
  switch (health) {
    case 'operational':
      return {
        title: 'No reported outage',
        body: 'Your provider reports the fibre networks and its own network as working normally. If yours is down, it is likely something at the house — the steps below are in the order that finds it fastest.',
      };
    case 'degraded':
      return {
        title: 'Running slowly',
        body: 'Your provider reports degraded performance. Connections should work but may be slow.',
      };
    case 'partial-outage':
      return {
        title: 'Partial outage',
        body: 'Your provider reports part of the network is down. Some people are affected and some are not.',
      };
    case 'major-outage':
      return {
        title: 'Major outage',
        body: 'Your provider reports a major outage. This is on their side — rebooting will not help.',
      };
    case 'maintenance':
      return {
        title: 'Planned maintenance',
        body: 'Your provider has scheduled work in progress. Service may drop while it runs.',
      };
    default:
      return {
        title: 'Not known right now',
        body: 'The status page could not be read, so this app will not guess. Try the provider’s own page.',
      };
  }
}

/** "3 days", "87 days", "4 hours" — an incident's age, said plainly. */
function ageWords(ms: number): string {
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return 'less than an hour';
  if (hours < 48) return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  const days = Math.floor(hours / 24);
  return `${days} days`;
}

function Dot({ health }: { health: NetworkHealth }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-2 h-2 rounded-full flex-shrink-0"
      style={{ backgroundColor: healthColour(health) }}
    />
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="font-bold uppercase tracking-wide mb-1"
      style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
    >
      {children}
    </p>
  );
}

// ─── Troubleshooting dropdown ────────────────────────────────────────────────

function Troubleshooter() {
  const [open, setOpen] = useState(false);
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [openOutcome, setOpenOutcome] = useState<string | null>(null);

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ border: '1px solid var(--border-hairline)' }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left"
        style={{ backgroundColor: 'var(--surface-card)' }}
      >
        <span>
          <span
            className="block font-bold"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
          >
            My internet is down — what do I check?
          </span>
          <span
            className="block mt-0.5"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            Six steps, cheapest first, ending in whether to log a fault
          </span>
        </span>
        <span
          aria-hidden="true"
          className="flex-shrink-0 transition-transform"
          style={{
            color: 'var(--text-muted)',
            transform: open ? 'rotate(180deg)' : 'none',
          }}
        >
          ▾
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4" style={{ backgroundColor: 'var(--surface-card)' }}>
          <ol className="space-y-2">
            {TROUBLESHOOT_STEPS.map((step, index) => {
              const isOpen = openStep === step.id;
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    onClick={() => setOpenStep(isOpen ? null : step.id)}
                    aria-expanded={isOpen}
                    className="w-full flex items-start gap-3 text-left rounded-xl p-3"
                    style={{ backgroundColor: 'var(--surface-page)' }}
                  >
                    <span
                      className="flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center font-bold"
                      style={{
                        backgroundColor: 'var(--primary-bg)',
                        color: 'var(--primary)',
                        fontSize: 'var(--text-2xs)',
                      }}
                    >
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className="block font-bold"
                        style={{
                          color: 'var(--text-strong)',
                          fontSize: 'var(--text-sm)',
                        }}
                      >
                        {step.title}
                      </span>
                      <span
                        className="block mt-1 leading-relaxed"
                        style={{
                          color: 'var(--text-body)',
                          fontSize: 'var(--text-2xs)',
                        }}
                      >
                        {step.body}
                      </span>
                      {isOpen && step.detail && (
                        <span
                          className="block mt-2 leading-relaxed whitespace-pre-line rounded-lg p-2.5"
                          style={{
                            color: 'var(--text-body)',
                            fontSize: 'var(--text-2xs)',
                            backgroundColor: 'var(--surface-card)',
                            border: '1px solid var(--border-hairline)',
                          }}
                        >
                          {step.detail}
                        </span>
                      )}
                      {step.detail && !isOpen && (
                        <span
                          className="block mt-1 font-bold"
                          style={{
                            color: 'var(--primary)',
                            fontSize: 'var(--text-2xs)',
                          }}
                        >
                          More detail
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <p
            className="mt-4 mb-2 font-bold uppercase tracking-wide"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            Then, depending on what you found
          </p>

          <div className="space-y-2">
            {TROUBLESHOOT_OUTCOMES.map((outcome) => {
              const isOpen = openOutcome === outcome.id;
              return (
                <button
                  key={outcome.id}
                  type="button"
                  onClick={() => setOpenOutcome(isOpen ? null : outcome.id)}
                  aria-expanded={isOpen}
                  className="w-full text-left rounded-xl p-3"
                  style={{
                    backgroundColor: 'var(--surface-page)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span
                      className="font-bold"
                      style={{
                        color: 'var(--text-strong)',
                        fontSize: 'var(--text-sm)',
                      }}
                    >
                      {outcome.title}
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        color: 'var(--text-muted)',
                        transform: isOpen ? 'rotate(180deg)' : 'none',
                      }}
                    >
                      ▾
                    </span>
                  </span>
                  {isOpen && (
                    <>
                      <span
                        className="block mt-2 leading-relaxed"
                        style={{
                          color: 'var(--text-body)',
                          fontSize: 'var(--text-2xs)',
                        }}
                      >
                        {outcome.body}
                      </span>
                      {outcome.checklist && (
                        <ul className="mt-2 space-y-1">
                          {outcome.checklist.map((item) => (
                            <li
                              key={item}
                              className="flex items-start gap-2 leading-relaxed"
                              style={{
                                color: 'var(--text-body)',
                                fontSize: 'var(--text-2xs)',
                              }}
                            >
                              <span aria-hidden="true" style={{ color: 'var(--primary)' }}>
                                •
                              </span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <p
            className="mt-3 leading-relaxed"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            These steps are written for a fibre line. Which fibre network you are on
            matters more than who you pay — the indicator lights in step 6 differ by
            network. If you are on LTE or a different provider, the cabling and reboot
            steps still apply but the lights will not match.
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Provider block ──────────────────────────────────────────────────────────

function ProviderBlock({ provider, now }: { provider: NetworkProviderView; now: number }) {
  const [showComponents, setShowComponents] = useState(false);
  const words = connectivityWords(provider.connectivity);

  const fresh = provider.incidents.filter(
    (i) => now - i.startedAt < NETWORK_STALE_INCIDENT_MS,
  );
  const stale = provider.incidents.filter(
    (i) => now - i.startedAt >= NETWORK_STALE_INCIDENT_MS,
  );

  return (
    <div className="space-y-3">
      {/* The answer */}
      <div
        className="rounded-2xl px-4 py-5"
        style={{
          background:
            provider.connectivity === 'operational' || provider.connectivity === 'unknown'
              ? 'var(--sx-black)'
              : 'linear-gradient(135deg, var(--sx-red-dark) 0%, var(--sx-black) 85%)',
          boxShadow: 'var(--shadow-brand)',
        }}
      >
        <p
          className="font-bold uppercase tracking-wide"
          style={{ color: 'rgba(255,255,255,0.55)', fontSize: 'var(--text-2xs)' }}
        >
          {provider.name}
        </p>
        <p
          className="font-extrabold text-white mt-1"
          style={{ fontSize: 'var(--text-xl)' }}
        >
          {words.title}
        </p>
        <p
          className="mt-1.5 leading-relaxed"
          style={{ color: 'rgba(255,255,255,0.72)', fontSize: 'var(--text-sm)' }}
        >
          {words.body}
        </p>

        {/* The help desk, kept deliberately separate from the headline. */}
        {provider.support !== 'operational' && provider.support !== 'unknown' && (
          <p
            className="mt-3 pt-3 leading-relaxed"
            style={{
              borderTop: '1px solid rgba(255,255,255,0.14)',
              color: 'rgba(255,255,255,0.72)',
              fontSize: 'var(--text-2xs)',
            }}
          >
            Separately, their own help desk is affected:{' '}
            {provider.supportComponents
              .filter((c) => c.status !== 'operational')
              .map((c) => c.name)
              .join(', ')}
            . That does not affect your connection, but it may be the slow way to
            reach them.
          </p>
        )}
      </div>

      {/* Live incidents */}
      {fresh.length > 0 && (
        <Card tone="warn">
          <SectionLabel>Reported now</SectionLabel>
          {fresh.map((incident) => (
            <div key={incident.id} className="mt-1">
              <p
                className="font-bold"
                style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
              >
                {incident.name}
              </p>
              {incident.lastMessage && (
                <p
                  className="mt-1 leading-relaxed"
                  style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
                >
                  {incident.lastMessage}
                </p>
              )}
              <p
                className="mt-1"
                style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
              >
                Open {ageWords(now - incident.startedAt)}
                {incident.stage ? ` · ${incident.stage.toLowerCase()}` : ''}
              </p>
            </div>
          ))}
        </Card>
      )}

      {/* Long-open incidents, demoted on purpose */}
      {stale.length > 0 && (
        <Card>
          <SectionLabel>Still open on their page</SectionLabel>
          {stale.map((incident) => (
            <p
              key={incident.id}
              className="mt-1 leading-relaxed"
              style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
            >
              <span className="font-bold">{incident.name}</span> — logged{' '}
              {ageWords(now - incident.startedAt)} ago and not closed off. Old entries
              like this are usually not what is affecting you today.
            </p>
          ))}
        </Card>
      )}

      {/* The path from the house outwards, with the inventory folded away */}
      <Card>
        <SectionLabel>Where a problem would be</SectionLabel>
        <NetworkChain
          chain={provider.chain}
          allClear={provider.connectivity === 'operational'}
        />

        <button
          type="button"
          onClick={() => setShowComponents((v) => !v)}
          aria-expanded={showComponents}
          className="w-full flex items-center justify-between gap-2 text-left mt-3 pt-3"
          style={{ borderTop: '1px solid var(--border-hairline)' }}
        >
          <span
            className="font-bold"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
          >
            Every part they publish (
            {provider.connectivityComponents.length + provider.supportComponents.length}
            )
          </span>
          <span
            aria-hidden="true"
            style={{
              color: 'var(--text-muted)',
              transform: showComponents ? 'rotate(180deg)' : 'none',
            }}
          >
            ▾
          </span>
        </button>

        {showComponents && (
          <div className="mt-3 space-y-3">
            <div>
              <SectionLabel>Getting online</SectionLabel>
              <ul className="space-y-1.5">
                {provider.connectivityComponents.map((c) => (
                  <li key={c.id} className="flex items-center gap-2">
                    <Dot health={c.status} />
                    <span
                      className="flex-1 min-w-0 truncate"
                      style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
                    >
                      {c.name}
                      {c.group ? (
                        <span style={{ color: 'var(--text-muted)' }}> · {c.group}</span>
                      ) : null}
                    </span>
                    <span
                      className="flex-shrink-0 font-bold"
                      style={{
                        color: healthColour(c.status),
                        fontSize: 'var(--text-2xs)',
                      }}
                    >
                      {healthLabel(c.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {provider.supportComponents.length > 0 && (
              <div>
                <SectionLabel>Reaching their help desk</SectionLabel>
                <ul className="space-y-1.5">
                  {provider.supportComponents.map((c) => (
                    <li key={c.id} className="flex items-center gap-2">
                      <Dot health={c.status} />
                      <span
                        className="flex-1 min-w-0 truncate"
                        style={{
                          color: 'var(--text-body)',
                          fontSize: 'var(--text-2xs)',
                        }}
                      >
                        {c.name}
                      </span>
                      <span
                        className="flex-shrink-0 font-bold"
                        style={{
                          color: healthColour(c.status),
                          fontSize: 'var(--text-2xs)',
                        }}
                      >
                        {healthLabel(c.status)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <a
              href={provider.statusPageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block font-bold"
              style={{ color: 'var(--primary)', fontSize: 'var(--text-2xs)' }}
            >
              Open {provider.name}’s status page ↗
            </a>
          </div>
        )}
      </Card>
    </div>
  );
}

// ─── The panel ───────────────────────────────────────────────────────────────

export default function NetworkStatusPanel({
  view,
  loading,
  failed,
  onRefresh,
  now,
  scope = 'line',
}: Props) {
  if (loading && !view) {
    return (
      <Card>
        <SectionLabel>Internet</SectionLabel>
        <div
          className="h-10 w-48 rounded-lg animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
      </Card>
    );
  }

  if (!view || failed || view.status === 'problem') {
    return (
      <div className="space-y-3">
        <Card>
          <SectionLabel>Internet</SectionLabel>
          <p
            className="font-extrabold"
            style={{ color: 'var(--text-strong)', fontSize: 'var(--text-lg)' }}
          >
            Could not read the status page
          </p>
          <p
            className="mt-1.5 leading-relaxed"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-sm)' }}
          >
            This app will not guess whether your provider has an outage. The steps
            below still apply, and they are what you would do anyway.
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="mt-3 font-bold rounded-xl px-4 py-2.5 text-sm"
            style={{ backgroundColor: 'var(--primary-bg)', color: 'var(--primary)' }}
          >
            Try again
          </button>
        </Card>
        <Troubleshooter />
      </div>
    );
  }

  const line = view.providers.filter((p) => p.audience === 'line');
  const internet = view.providers.filter((p) => p.audience === 'internet');

  // The first `line` provider is this suburb's own ISP and the only one that
  // gets a hero card and a chain. The rest of the path — national backbone,
  // undersea cable — is real and worth showing, but giving it equal weight
  // would blur the one question the hero exists to answer.
  const [primary, ...otherLine] = line;

  return (
    <div className="space-y-3">
      {primary && <ProviderBlock provider={primary} now={now} />}

      {otherLine.length > 0 && (
        <div className="space-y-2">
          <SectionLabel>Further up the line</SectionLabel>
          {otherLine.map((provider) => (
            <ProviderRow key={provider.id} provider={provider} now={now} />
          ))}
        </div>
      )}

      <Troubleshooter />

      {scope === 'all' && internet.length > 0 && (
        <div className="space-y-2">
          <SectionLabel>Apps and websites</SectionLabel>
          <p
            className="leading-relaxed -mt-0.5 mb-1"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            None of these is your line. They are the services a lot of apps and
            websites are built on — when one of them is having a bad day, things stop
            working on a connection that is perfectly healthy, and it is easy to spend
            an hour rebooting a router that was never the problem.
          </p>
          {internet.map((provider) => (
            <ProviderRow key={provider.id} provider={provider} now={now} />
          ))}
        </div>
      )}

      <p
        className="leading-relaxed"
        style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
      >
        Status comes from each provider’s own page. If your household is with a
        different ISP, the top card does not describe your line — but the
        troubleshooting steps still do.
      </p>
    </div>
  );
}
