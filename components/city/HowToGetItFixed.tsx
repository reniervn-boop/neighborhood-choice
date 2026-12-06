'use client';

/**
 * "How to actually get this fixed."
 *
 * Dealing with the City is the single most frustrating thing about living in
 * Joburg, and most of the frustration is procedural: people phone the wrong
 * number, do not get a reference, and have nothing to chase with a week later.
 *
 * Each playbook is the order of operations, in plain language. Where the City's
 * official turnaround time could not be verified, nothing is claimed — making
 * up a service standard would set residents up to quote a number at a call
 * centre that has never heard of it.
 */

import { useState } from 'react';
import { FIX_IT_PLAYBOOKS, JRA_DEPOT } from '@/lib/data/cityConfig';
import type { FixItPlaybook } from '@/lib/types/city';

function Playbook({
  playbook,
  open,
  onToggle,
}: {
  playbook: FixItPlaybook;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{
        backgroundColor: 'var(--surface-card)',
        boxShadow: 'var(--shadow-sm)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-3.5 text-left"
      >
        <span className="text-xl leading-none flex-shrink-0 w-7 text-center" aria-hidden>
          {playbook.icon}
        </span>
        <span
          className="flex-1 font-bold leading-snug"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
        >
          {playbook.title}
        </span>
        <svg
          className="w-4 h-4 flex-shrink-0 transition-transform"
          style={{
            color: 'var(--text-muted)',
            transform: open ? 'rotate(180deg)' : 'none',
          }}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
          aria-hidden
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
        </svg>
      </button>

      {open && (
        <div className="px-4 pb-4">
          <ol className="space-y-3">
            {playbook.steps.map((step, index) => (
              <li key={step.heading} className="flex gap-3">
                <span
                  className="flex-shrink-0 flex items-center justify-center rounded-full font-extrabold"
                  style={{
                    width: '1.5rem',
                    height: '1.5rem',
                    backgroundColor: 'var(--primary-bg)',
                    color: 'var(--primary)',
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <p
                    className="font-bold leading-snug"
                    style={{
                      color: 'var(--text-strong)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {step.heading}
                  </p>
                  <p
                    className="leading-relaxed mt-0.5"
                    style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
                  >
                    {step.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          {playbook.expected && (
            <p
              className="mt-3 pt-2.5"
              style={{
                borderTop: '1px solid var(--border-hairline)',
                color: 'var(--text-muted)',
                fontSize: 'var(--text-xs)',
              }}
            >
              They are supposed to take: {playbook.expected}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function HowToGetItFixed() {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="space-y-2.5">
      {/* The one rule that makes the difference, said once, at the top. */}
      <div
        className="rounded-2xl px-4 py-3.5 flex items-start gap-3"
        style={{ backgroundColor: 'var(--sx-alert-warning-bg)' }}
      >
        <span className="text-xl leading-none flex-shrink-0" aria-hidden>
          📝
        </span>
        <div>
          <p
            className="font-extrabold"
            style={{
              color: 'var(--sx-alert-warning)',
              fontSize: 'var(--text-sm)',
            }}
          >
            Always get a reference number
          </p>
          <p
            className="leading-relaxed mt-0.5"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
          >
            If you put the phone down without one, there is no record that you
            phoned and nothing anybody can chase. Write it down and send it to
            the committee.
          </p>
        </div>
      </div>

      {FIX_IT_PLAYBOOKS.map((playbook) => (
        <Playbook
          key={playbook.id}
          playbook={playbook}
          open={openId === playbook.id}
          onToggle={() => setOpenId((current) => (current === playbook.id ? null : playbook.id))}
        />
      ))}

      {JRA_DEPOT && (
        <p
          className="text-center"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
        >
          Our JRA depot is {JRA_DEPOT.name} — {JRA_DEPOT.phone}
        </p>
      )}
    </div>
  );
}
