'use client';

/**
 * The full load-shedding screen for this block.
 *
 * The card answers "am I off and when". This answers the follow-ups: what is
 * the national stage, what is left today, what is coming tomorrow, and what
 * does the block's standing pattern look like.
 *
 * The pattern table is a pass-through of what EskomSePush sends, labelled with
 * ESP's own stage names. It is never used to work out whether the power is off
 * — see app/api/city/normalise.ts for why that distinction matters.
 */

import { useState } from 'react';
import type { LoadSheddingSlot, LoadSheddingView } from '@/lib/types/city';
import { loadSheddingProblemText } from '@/lib/services/cityService';
import { LOADSHEDDING, SUBURB } from '@/lib/data/cityConfig';
import { useCountdown, useNow } from '@/lib/hooks/useCity';
import {
  agoText,
  countdownText,
  dateOf,
  slotLength,
  slotRange,
  stageWords,
  timeOf,
} from './cityFormat';

interface Props {
  view: LoadSheddingView | null;
  loading: boolean;
  failed: boolean;
  onRefresh: () => void;
  /** Committee members see the diagnostics block. */
  isCommittee?: boolean;
}

function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl p-4 ${className ?? ''}`}
      style={{
        backgroundColor: 'var(--surface-card)',
        boxShadow: 'var(--shadow-sm)',
        border: '1px solid var(--border-hairline)',
      }}
    >
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3
      className="text-xs font-bold uppercase mb-2"
      style={{
        color: 'var(--text-muted)',
        letterSpacing: 'var(--tracking-eyebrow)',
      }}
    >
      {children}
    </h3>
  );
}

function SlotRow({ slot, now }: { slot: LoadSheddingSlot; now: number }) {
  const past = slot.end <= now;
  const live = slot.start <= now && slot.end > now;

  return (
    <li
      className="flex items-center gap-3 py-2.5"
      style={{
        borderTop: '1px solid var(--border-hairline)',
        opacity: past ? 0.45 : 1,
      }}
    >
      <div
        className="w-1.5 self-stretch rounded-full flex-shrink-0"
        style={{
          backgroundColor: live ? 'var(--sx-red)' : 'var(--sx-gray-300)',
          minHeight: '2.25rem',
        }}
        aria-hidden
      />
      <div className="flex-1 min-w-0">
        <p
          className="font-extrabold tabular-nums"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-lg)' }}
        >
          {slotRange(slot.start, slot.end)}
        </p>
        <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
          {slot.note} · {slotLength(slot.start, slot.end)}
          {past && ' · done'}
          {live && ' · happening now'}
        </p>
      </div>
    </li>
  );
}

function SlotList({
  title,
  slots,
  emptyText,
  now,
}: {
  title: string;
  slots: LoadSheddingSlot[];
  emptyText: string;
  now: number;
}) {
  return (
    <Card>
      <SectionLabel>{title}</SectionLabel>
      {slots.length === 0 ? (
        <p style={{ color: 'var(--text-body)', fontSize: 'var(--text-sm)' }}>
          {emptyText}
        </p>
      ) : (
        <ul>
          {slots.map((slot) => (
            <SlotRow key={`${slot.start}-${slot.end}`} slot={slot} now={now} />
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function LoadSheddingPanel({
  view,
  loading,
  failed,
  onRefresh,
  isCommittee = false,
}: Props) {
  const [showPattern, setShowPattern] = useState(false);
  const now = useNow(30_000);

  const countdownTarget =
    view?.status === 'ok'
      ? (view.offNow?.end ?? view.nextSlot?.start ?? null)
      : null;
  const remaining = useCountdown(countdownTarget);

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading && !view) {
    return (
      <Card>
        <SectionLabel>Load-shedding</SectionLabel>
        <div
          className="h-10 w-48 rounded-lg animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
        <div
          className="h-4 w-32 rounded mt-2 animate-pulse"
          style={{ backgroundColor: 'var(--sx-gray-100)' }}
        />
      </Card>
    );
  }

  // ── Honest unknown ────────────────────────────────────────────────────────
  if (!view || failed || view.status === 'problem') {
    const { heading, detail } = loadSheddingProblemText(
      view?.problem ?? 'unreachable',
    );
    return (
      <Card>
        <SectionLabel>Load-shedding</SectionLabel>
        <p
          className="font-extrabold"
          style={{ color: 'var(--text-strong)', fontSize: 'var(--text-lg)' }}
        >
          {heading}
        </p>
        <p
          className="mt-1.5 leading-relaxed"
          style={{ color: 'var(--text-body)', fontSize: 'var(--text-sm)' }}
        >
          {detail}
        </p>
        <div className="flex gap-2 mt-3">
          <button
            type="button"
            onClick={onRefresh}
            className="font-bold rounded-xl px-4 py-2.5 text-sm"
            style={{
              backgroundColor: 'var(--primary-bg)',
              color: 'var(--primary)',
            }}
          >
            Try again
          </button>
          <a
            href="https://esp.info/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold rounded-xl px-4 py-2.5 text-sm"
            style={{
              border: '1px solid var(--border-hairline)',
              color: 'var(--text-body)',
            }}
          >
            Check EskomSePush
          </a>
        </div>
      </Card>
    );
  }

  const stage = stageWords(view.effectiveStage);
  const blockName = view.scheduleName ?? LOADSHEDDING.scheduleId;

  return (
    <div className="space-y-3">
      {/* ── The answer ─────────────────────────────────────────────────── */}
      <div
        className="rounded-2xl px-4 py-5"
        style={{
          background: view.offNow
            ? 'linear-gradient(135deg, var(--sx-red-dark) 0%, var(--sx-black) 85%)'
            : 'var(--sx-black)',
          boxShadow: 'var(--shadow-brand)',
        }}
      >
        <p
          className="text-[0.625rem] font-bold uppercase"
          style={{
            color: 'var(--on-brand-muted)',
            letterSpacing: 'var(--tracking-eyebrow)',
          }}
        >
          {SUBURB.name}
          {blockName ? ` · ${blockName}` : ''}
        </p>

        {view.offNow ? (
          <>
            <p
              className="font-display leading-none mt-1.5"
              style={{ color: 'var(--on-brand)', fontSize: 'var(--text-3xl)' }}
            >
              POWER OFF NOW
            </p>
            <p
              className="mt-2 font-bold"
              style={{ color: 'var(--on-brand)', fontSize: 'var(--text-lg)' }}
            >
              Back at {timeOf(view.offNow.end)}
              {remaining !== null && remaining > 0 && (
                <span style={{ color: 'var(--on-brand-muted)' }}>
                  {' '}
                  · {countdownText(remaining)}
                </span>
              )}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-end gap-2 flex-wrap mt-1">
              <p
                className="font-display leading-none"
                style={{ color: 'var(--on-brand)', fontSize: 'var(--text-display)' }}
              >
                {stage.big}
              </p>
              <p
                className="pb-1 font-semibold"
                style={{ color: 'var(--on-brand-muted)', fontSize: 'var(--text-sm)' }}
              >
                {stage.small}
              </p>
            </div>
            {view.nextSlot ? (
              <div
                className="mt-3 rounded-xl px-3 py-2.5"
                style={{ backgroundColor: 'rgba(255,255,255,0.10)' }}
              >
                <p
                  className="text-[0.625rem] font-bold uppercase"
                  style={{
                    color: 'var(--on-brand-muted)',
                    letterSpacing: 'var(--tracking-eyebrow)',
                  }}
                >
                  Next off
                </p>
                <p
                  className="font-extrabold tabular-nums"
                  style={{ color: 'var(--on-brand)', fontSize: 'var(--text-2xl)' }}
                >
                  {slotRange(view.nextSlot.start, view.nextSlot.end)}
                </p>
                <p
                  className="font-semibold"
                  style={{
                    color: 'var(--on-brand-muted)',
                    fontSize: 'var(--text-xs)',
                  }}
                >
                  {dateOf(view.nextSlot.start)} · {countdownText(remaining)}
                </p>
              </div>
            ) : (
              <p
                className="mt-2.5 font-semibold"
                style={{ color: 'var(--on-brand-muted)', fontSize: 'var(--text-sm)' }}
              >
                Nothing scheduled for your block.
              </p>
            )}
          </>
        )}

        <div className="flex items-center justify-between gap-2 mt-3">
          <p
            style={{ color: 'var(--on-brand-muted)', fontSize: 'var(--text-2xs)' }}
          >
            Checked {agoText(view.fetchedAt, now)}
            {view.cached && ' · saved copy'}
          </p>
          <button
            type="button"
            onClick={onRefresh}
            className="text-[0.6875rem] font-bold px-3 py-1.5 rounded-full"
            style={{
              backgroundColor: 'rgba(255,255,255,0.15)',
              color: 'var(--on-brand)',
            }}
          >
            Refresh
          </button>
        </div>
      </div>

      {/* ── Today / tomorrow ───────────────────────────────────────────── */}
      <SlotList
        title="Still to come today"
        slots={view.today}
        emptyText="Nothing left today for your block."
        now={now}
      />
      <SlotList
        title="Tomorrow"
        slots={view.tomorrow}
        emptyText="Nothing scheduled for tomorrow yet."
        now={now}
      />

      {/* ── Who declared the stage ─────────────────────────────────────── */}
      {(view.national || view.municipal) && (
        <Card>
          <SectionLabel>Where this comes from</SectionLabel>
          <ul className="space-y-1.5">
            {view.national && (
              <li
                className="flex justify-between gap-3"
                style={{ fontSize: 'var(--text-sm)' }}
              >
                <span style={{ color: 'var(--text-body)' }}>
                  {view.national.name} (national)
                </span>
                <span className="font-bold" style={{ color: 'var(--text-strong)' }}>
                  Stage {view.national.stage}
                </span>
              </li>
            )}
            {view.municipal && (
              <li
                className="flex justify-between gap-3"
                style={{ fontSize: 'var(--text-sm)' }}
              >
                <span style={{ color: 'var(--text-body)' }}>
                  {view.municipal.name}
                </span>
                <span className="font-bold" style={{ color: 'var(--text-strong)' }}>
                  Stage {view.municipal.stage}
                </span>
              </li>
            )}
          </ul>
          <p
            className="mt-2.5 leading-relaxed"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
          >
            Times come from EskomSePush. They are the published schedule — City
            Power can still switch the block off for a fault at any other time.
          </p>
          {/*
            The confusion this card used to invite.

            Load reduction is NOT load-shedding. It is City Power switching
            high-demand suburbs off at peak — typically early morning and early
            evening — to stop substations failing, and it runs whether or not
            Eskom has declared a stage. EskomSePush does not publish it: there
            is no feed for it anywhere, checked 2026-12-06 (citypower.co.za is
            a static Angular shell that makes no API calls, and points people
            at @CityPowerJhb).

            So this card can honestly say "No load-shedding right now" while
            the power is off for load reduction, which to a resident standing
            in the dark reads as the app being broken. Saying the two are
            different, in one line, costs nothing and prevents that.
          */}
          <p
            className="mt-2 leading-relaxed"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
          >
            <strong>Load reduction is not load-shedding.</strong> City Power
            switches some suburbs off at peak times to protect the substations,
            and nobody publishes a schedule for it. If your power is off while
            this says nothing is scheduled, that is usually what it is — check
            the City Power Randburg channel below.
          </p>
        </Card>
      )}

      {/* ── The standing pattern ───────────────────────────────────────── */}
      {view.pattern.length > 0 && (
        <Card>
          <button
            type="button"
            onClick={() => setShowPattern((open) => !open)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <span
              className="font-bold"
              style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
            >
              Your block&apos;s schedule, by stage
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
              {showPattern ? 'Hide' : 'Show'}
            </span>
          </button>

          {showPattern && (
            <div className="mt-3 space-y-3">
              <p
                className="leading-relaxed"
                style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
              >
                This is the published pattern for each stage, straight from
                EskomSePush. What actually applies depends on the stage announced
                on the day — use the times above for that.
              </p>
              {view.pattern.map((day) => (
                <div key={day.date}>
                  <p
                    className="font-bold"
                    style={{
                      color: 'var(--text-strong)',
                      fontSize: 'var(--text-sm)',
                    }}
                  >
                    {day.dayName || day.date}
                  </p>
                  {day.byStage.map((entry) => (
                    <p
                      key={`${day.date}-${entry.stageName}`}
                      className="flex gap-2 tabular-nums"
                      style={{
                        color: 'var(--text-body)',
                        fontSize: 'var(--text-xs)',
                      }}
                    >
                      <span
                        className="font-semibold flex-shrink-0"
                        style={{ minWidth: '5rem' }}
                      >
                        {entry.stageName}
                      </span>
                      <span>
                        {entry.slots
                          .map((slot) => slotRange(slot.start, slot.end))
                          .join(', ')}
                      </span>
                    </p>
                  ))}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* ── Committee diagnostics ──────────────────────────────────────── */}
      {isCommittee && (
        <Card>
          <SectionLabel>Committee only</SectionLabel>
          <dl
            className="space-y-1"
            style={{ color: 'var(--text-body)', fontSize: 'var(--text-xs)' }}
          >
            <div className="flex justify-between gap-3">
              <dt>EskomSePush credits left today</dt>
              <dd className="font-bold tabular-nums">
                {view.quotaRemaining ?? 'unknown'}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Schedule id in use</dt>
              <dd className="font-mono">{LOADSHEDDING.scheduleId || '—'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Municipal key in use</dt>
              <dd className="font-mono">
                {LOADSHEDDING.municipalityKey || 'none (using national)'}
              </dd>
            </div>
          </dl>
          <p
            className="mt-2 leading-relaxed"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
          >
            Keys EskomSePush returned on this call:{' '}
            <span className="font-mono">
              {view.availableMunicipalityKeys.join(', ') || 'none'}
            </span>
            . If one of those is Johannesburg, put it in{' '}
            <span className="font-mono">LOADSHEDDING.municipalityKey</span> in{' '}
            <span className="font-mono">lib/data/cityConfig.ts</span>.
          </p>
        </Card>
      )}
    </div>
  );
}
