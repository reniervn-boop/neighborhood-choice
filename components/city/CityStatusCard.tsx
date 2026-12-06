'use client';

/**
 * The card that makes the home screen worth opening.
 *
 * Contract (BUILD-CONTRACT.md): default export, no required props. A4 drops it
 * straight onto the home screen as
 *   import CityStatusCard from '@/components/city/CityStatusCard';
 *
 * ── What it is for ──────────────────────────────────────────────────────────
 * Everyone in Johannesburg checks load-shedding two or three times a day. This
 * card is that habit, answered in one glance: is my power going off, and when.
 * It is read at 06:00, one-handed, half-awake, on a cracked screen — so the
 * answer is the biggest thing on it and nothing above it needs reading.
 *
 * ── What it will never do ───────────────────────────────────────────────────
 *  - Invent a time. If the schedule is not configured or not reachable it says
 *    so in a plain sentence. A wrong load-shedding time is worse than none:
 *    people plan their evening around it.
 *  - Hang on a spinner. The hook's `loadingDeadline` resolves `loading` no
 *    matter what the network does.
 */

import Link from 'next/link';
import { useCityNotices, useCountdown, useLoadShedding } from '@/lib/hooks/useCity';
import { loadSheddingProblemText } from '@/lib/services/cityService';
import { SUBURB } from '@/lib/data/cityConfig';
import { NOTICE_KIND_ICONS } from '@/lib/data/cityConfig';
import type { CityNotice } from '@/lib/types/city';
import {
  countdownText,
  severityColours,
  slotRange,
  stageWords,
  timeOf,
} from './cityFormat';

interface Props {
  /** Extra classes from the home screen's grid. */
  className?: string;
  /** Hide the outage-notice strip, for a tighter slot. Defaults to showing it. */
  showNotice?: boolean;
}

// ─── Shell ───────────────────────────────────────────────────────────────────

function Shell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href="/city"
      aria-label="Load-shedding and City services"
      className={`block rounded-2xl overflow-hidden transition-transform active:scale-[0.98] ${className ?? ''}`}
      style={{
        backgroundColor: 'var(--sx-black)',
        boxShadow: 'var(--shadow-brand)',
      }}
    >
      {children}
    </Link>
  );
}

function Eyebrow({ right }: { right?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 mb-2">
      <p
        className="text-[0.625rem] font-bold uppercase"
        style={{
          color: 'var(--on-brand-muted)',
          letterSpacing: 'var(--tracking-eyebrow)',
        }}
      >
        Power · {SUBURB.name}
      </p>
      {right}
    </div>
  );
}

// ─── Notice strip ────────────────────────────────────────────────────────────

function NoticeStrip({ notice }: { notice: CityNotice }) {
  const { fg, bg } = severityColours(notice.severity);
  const icon = NOTICE_KIND_ICONS[notice.kind] ?? '⚠️';

  return (
    <div
      className="flex items-center gap-2.5 px-4 py-2.5"
      style={{ backgroundColor: bg }}
    >
      <span className="text-lg leading-none flex-shrink-0" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-extrabold truncate" style={{ color: fg }}>
          {notice.title}
        </p>
        <p className="text-[0.6875rem] truncate" style={{ color: 'var(--sx-gray-600)' }}>
          {notice.endsAt
            ? `Expected back ${timeOf(notice.endsAt)}`
            : notice.source || 'Tap for details'}
        </p>
      </div>
    </div>
  );
}

// ─── Card ────────────────────────────────────────────────────────────────────

export default function CityStatusCard({ className, showNotice = true }: Props) {
  const { view, loading, failed } = useLoadShedding();
  const { headline } = useCityNotices({ limitCount: 10 });

  // The countdown runs to the end of the current slot when the power is off
  // (people want "how much longer"), and to the start of the next one when it
  // is on (people want "how long have I got").
  const countdownTarget =
    view?.status === 'ok'
      ? (view.offNow?.end ?? view.nextSlot?.start ?? null)
      : null;
  const remaining = useCountdown(countdownTarget);

  const notice = showNotice ? headline : null;

  // ── Still loading ─────────────────────────────────────────────────────────
  // A short, quiet skeleton. It cannot last: the hook's deadline resolves
  // `loading` within 8 seconds whatever the network does.
  if (loading && !view) {
    return (
      <Shell className={className}>
        <div className="px-4 py-5">
          <Eyebrow />
          <div
            className="h-9 w-40 rounded-lg animate-pulse"
            style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
          />
          <div
            className="h-3 w-28 rounded mt-2.5 animate-pulse"
            style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
          />
        </div>
      </Shell>
    );
  }

  // ── Nothing to show, and we say why ───────────────────────────────────────
  if (!view || failed || view.status === 'problem') {
    const { heading, detail } = loadSheddingProblemText(
      view?.problem ?? 'unreachable',
    );
    return (
      <Shell className={className}>
        <div className="px-4 py-5">
          <Eyebrow />
          <p
            className="font-extrabold leading-snug"
            style={{ color: 'var(--on-brand)', fontSize: 'var(--text-lg)' }}
          >
            {heading}
          </p>
          <p
            className="mt-1.5 leading-normal"
            style={{ color: 'var(--on-brand-muted)', fontSize: 'var(--text-xs)' }}
          >
            {detail}
          </p>
        </div>
        {notice && <NoticeStrip notice={notice} />}
      </Shell>
    );
  }

  // ── Power is off right now ────────────────────────────────────────────────
  if (view.offNow) {
    return (
      <Shell className={className}>
        <div
          className="px-4 py-5"
          style={{
            // A red wash so "off now" is recognisable before a single word is
            // read. The gradient keeps the white type above AA contrast.
            background:
              'linear-gradient(135deg, var(--sx-red-dark) 0%, var(--sx-black) 85%)',
          }}
        >
          <Eyebrow
            right={
              <span
                className="text-[0.625rem] font-bold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.18)',
                  color: 'var(--on-brand)',
                }}
              >
                {view.offNow.note}
              </span>
            }
          />
          <p
            className="font-display leading-none"
            style={{ color: 'var(--on-brand)', fontSize: 'var(--text-3xl)' }}
          >
            POWER OFF NOW
          </p>
          <p
            className="mt-2 font-bold"
            style={{ color: 'var(--on-brand)', fontSize: 'var(--text-base)' }}
          >
            Back at {timeOf(view.offNow.end)}
            {remaining !== null && remaining > 0 && (
              <span style={{ color: 'var(--on-brand-muted)' }}>
                {' '}
                · {countdownText(remaining)}
              </span>
            )}
          </p>
        </div>
        {notice && <NoticeStrip notice={notice} />}
      </Shell>
    );
  }

  // ── Power is on ───────────────────────────────────────────────────────────
  const stage = stageWords(view.effectiveStage);
  const next = view.nextSlot;

  return (
    <Shell className={className}>
      <div className="px-4 py-5">
        <Eyebrow
          right={
            view.cached ? (
              <span
                className="text-[0.625rem]"
                style={{ color: 'var(--on-brand-muted)' }}
              >
                saved copy
              </span>
            ) : undefined
          }
        />

        <div className="flex items-end gap-2 flex-wrap">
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

        {next ? (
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
              Your block goes off
            </p>
            <p
              className="font-extrabold mt-0.5"
              style={{ color: 'var(--on-brand)', fontSize: 'var(--text-xl)' }}
            >
              {slotRange(next.start, next.end)}
            </p>
            {remaining !== null && (
              <p
                className="font-semibold"
                style={{ color: 'var(--on-brand-muted)', fontSize: 'var(--text-xs)' }}
              >
                {countdownText(remaining)}
              </p>
            )}
          </div>
        ) : (
          <p
            className="mt-2.5 font-semibold"
            style={{ color: 'var(--on-brand-muted)', fontSize: 'var(--text-sm)' }}
          >
            Nothing scheduled for your block today or tomorrow.
          </p>
        )}
      </div>
      {notice && <NoticeStrip notice={notice} />}
    </Shell>
  );
}
