'use client';

/**
 * Committee tool for posting an outage notice.
 *
 * A member hears "Joburg Water says the Hornbill main is off until 18:00, ref
 * 12345", types it here once, and it is on every resident's home screen
 * immediately and pushed to anyone subscribed to city alerts.
 *
 * Two things this form insists on, because they are what the app is for:
 *  - A reference number. Without one nothing can be chased, so the field is
 *    prominent and the helper text says why.
 *  - An expiry. Every notice disappears on its own. A six-month-old
 *    noticeboard is why residents stopped opening this app; nothing posted
 *    here can add to that pile.
 *
 * Wiring: no props needed — `<CityNoticeManager />` is enough. `authorId` is
 * accepted for consistency with the other managers on the committee page.
 */

import { useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { useCityNotices, useNow } from '@/lib/hooks/useCity';
import {
  endCityNotice,
  postCityNotice,
  removeCityNotice,
} from '@/lib/services/cityService';
import {
  NOTICE_KEEP_FOR_HOURS,
  NOTICE_KIND_ICONS,
  NOTICE_KIND_LABELS,
} from '@/lib/data/cityConfig';
import type { CityNoticeKind, CityNoticeSeverity } from '@/lib/types/city';
import {
  agoText,
  dayTimeOf,
  severityColours,
  severityWord,
} from '@/components/city/cityFormat';

const KINDS: CityNoticeKind[] = ['water', 'power', 'loadshedding', 'roads'];

const SEVERITIES: { value: CityNoticeSeverity; hint: string }[] = [
  { value: 'info', hint: 'Planned work, nothing to do today' },
  { value: 'warning', hint: 'Affects people today' },
  { value: 'critical', hint: 'No water or power right now' },
];

/** `YYYY-MM-DDTHH:mm` for a `datetime-local` input, in the device's own zone. */
function toInputValue(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, '0');
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

/** Epoch ms from a `datetime-local` value, or null when it is empty or junk. */
function fromInputValue(value: string): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-3 py-2 rounded-xl text-xs font-bold transition-colors"
      style={{
        border: `2px solid ${active ? 'var(--primary)' : 'var(--border-hairline)'}`,
        backgroundColor: active ? 'var(--primary-bg)' : 'var(--surface-card)',
        color: active ? 'var(--primary)' : 'var(--text-body)',
      }}
    >
      {children}
    </button>
  );
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-1">
      <label
        className="block text-xs font-bold uppercase"
        style={{
          color: 'var(--text-muted)',
          letterSpacing: 'var(--tracking-eyebrow)',
        }}
      >
        {children}
      </label>
      {hint && (
        <p
          className="leading-snug mt-0.5"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
        >
          {hint}
        </p>
      )}
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  border: '2px solid var(--border-hairline)',
  color: 'var(--text-strong)',
  backgroundColor: 'var(--surface-card)',
};

interface Props {
  /** Optional; falls back to the signed-in user. */
  authorId?: string;
}

export default function CityNoticeManager({ authorId }: Props) {
  const { user } = useAuth();
  const uid = authorId ?? user?.uid ?? '';

  const [kind, setKind] = useState<CityNoticeKind>('water');
  const [severity, setSeverity] = useState<CityNoticeSeverity>('warning');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [source, setSource] = useState('');
  const [startsNow, setStartsNow] = useState(true);
  const [startsAtInput, setStartsAtInput] = useState(() => toInputValue(Date.now()));
  const [endsKnown, setEndsKnown] = useState(true);
  const [endsAtInput, setEndsAtInput] = useState(() =>
    toInputValue(Date.now() + 4 * 3_600_000),
  );
  const [keepForHours, setKeepForHours] = useState(NOTICE_KEEP_FOR_HOURS);
  const [saving, setSaving] = useState(false);

  // Includes expired notices so the committee can see what has already lapsed.
  const { notices } = useCityNotices({ limitCount: 30, includeExpired: true });

  // A ticking clock rather than Date.now() in render — see useNow for why.
  const now = useNow(30_000);

  // Shown live under the time fields, formatted the way a resident will see it.
  // If the committee member's phone is on the wrong timezone, they spot it here
  // rather than after four hundred people have been told the wrong time.
  const preview = useMemo(() => {
    const start = startsNow ? now : fromInputValue(startsAtInput);
    const end = endsKnown ? fromInputValue(endsAtInput) : null;
    if (start === null) return null;
    return {
      start: dayTimeOf(start),
      end: end === null ? 'not said' : dayTimeOf(end),
    };
  }, [now, startsNow, startsAtInput, endsKnown, endsAtInput]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();

    if (!uid) {
      toast.error('Sign in again before posting — we need to record who posted it.');
      return;
    }

    const startsAt = startsNow ? Date.now() : fromInputValue(startsAtInput);
    if (startsAt === null) {
      toast.error('Choose when it starts.');
      return;
    }
    const endsAt = endsKnown ? fromInputValue(endsAtInput) : null;

    setSaving(true);
    const result = await postCityNotice({
      kind,
      title,
      body,
      severity,
      startsAt,
      endsAt,
      source,
      createdBy: uid,
      keepForHours,
    });
    setSaving(false);

    if ('error' in result) {
      toast.error(result.error);
      return;
    }

    toast.success('Posted — it is on every resident’s home screen now.');
    setTitle('');
    setBody('');
    setSource('');
  }

  async function takeDown(id: string) {
    try {
      await endCityNotice(id);
      toast.success('Taken down.');
    } catch {
      toast.error('Could not take it down. Try again.');
    }
  }

  async function remove(id: string) {
    // Deleting is for a notice posted in error. Ending it is the usual action,
    // which is why that one is not behind a confirmation and this one is.
    if (!window.confirm('Delete this notice completely? This cannot be undone.')) {
      return;
    }
    try {
      await removeCityNotice(id);
      toast.success('Deleted.');
    } catch {
      toast.error('Could not delete it. Try again.');
    }
  }

  return (
    <div className="space-y-6">
      {/* ── The form ──────────────────────────────────────────────────────── */}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <Label>What is off</Label>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((option) => (
              <Chip
                key={option}
                active={kind === option}
                onClick={() => setKind(option)}
              >
                {NOTICE_KIND_ICONS[option]} {NOTICE_KIND_LABELS[option]}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <Label>How serious</Label>
          <div className="flex flex-wrap gap-2">
            {SEVERITIES.map((option) => (
              <Chip
                key={option.value}
                active={severity === option.value}
                onClick={() => setSeverity(option.value)}
              >
                {severityWord(option.value)}
              </Chip>
            ))}
          </div>
          <p
            className="mt-1"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
          >
            {SEVERITIES.find((option) => option.value === severity)?.hint}
          </p>
        </div>

        <div>
          <Label hint="Say the street, not the suburb. Residents scan for their own road.">
            Heading
          </Label>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Water off in Hornbill and Lark"
            maxLength={90}
            required
            className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
            style={inputStyle}
          />
          <p
            className="text-right mt-0.5"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            {title.length}/90
          </p>
        </div>

        <div>
          <Label hint="What is happening, and anything useful — tankers, which side of the road, whether to boil it.">
            Details
          </Label>
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Joburg Water is replacing a burst main at the Hornbill / Lark corner. Both roads are dry until they finish. A tanker will stand at the shops from 14:00."
            maxLength={600}
            rows={4}
            required
            className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none resize-none"
            style={inputStyle}
          />
          <p
            className="text-right mt-0.5"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            {body.length}/600
          </p>
        </div>

        <div>
          <Label hint="Without a reference number nobody can chase it. Put it here and the whole street can quote it.">
            Reference number
          </Label>
          <input
            value={source}
            onChange={(event) => setSource(event.target.value)}
            placeholder="Joburg Water ref 12345"
            maxLength={120}
            className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
            style={inputStyle}
          />
        </div>

        <div>
          <Label>When it started</Label>
          <div className="flex gap-2 mb-2">
            <Chip active={startsNow} onClick={() => setStartsNow(true)}>
              Now
            </Chip>
            <Chip active={!startsNow} onClick={() => setStartsNow(false)}>
              Pick a time
            </Chip>
          </div>
          {!startsNow && (
            <input
              type="datetime-local"
              value={startsAtInput}
              onChange={(event) => setStartsAtInput(event.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
              style={inputStyle}
            />
          )}
        </div>

        <div>
          <Label>When it is expected back</Label>
          <div className="flex gap-2 mb-2">
            <Chip active={endsKnown} onClick={() => setEndsKnown(true)}>
              They gave a time
            </Chip>
            <Chip active={!endsKnown} onClick={() => setEndsKnown(false)}>
              Nobody said
            </Chip>
          </div>
          {endsKnown && (
            <input
              type="datetime-local"
              value={endsAtInput}
              onChange={(event) => setEndsAtInput(event.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
              style={inputStyle}
            />
          )}
          {preview && (
            <p
              className="mt-1.5"
              style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
            >
              Residents will read: starts{' '}
              <strong>{preview.start}</strong>, expected back{' '}
              <strong>{preview.end}</strong>.
            </p>
          )}
        </div>

        <div>
          <Label hint="The notice disappears on its own this long after it ends, so nothing goes stale.">
            Keep it up for
          </Label>
          <div className="flex flex-wrap gap-2">
            {[2, 6, 12, 24].map((hours) => (
              <Chip
                key={hours}
                active={keepForHours === hours}
                onClick={() => setKeepForHours(hours)}
              >
                {hours} hours after
              </Chip>
            ))}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full text-white font-bold py-3.5 rounded-xl text-sm disabled:opacity-50"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          {saving ? 'Posting…' : 'Post and notify residents'}
        </button>
      </form>

      {/* ── What is already up ────────────────────────────────────────────── */}
      <div>
        <h3
          className="text-xs font-bold uppercase mb-2"
          style={{
            color: 'var(--text-muted)',
            letterSpacing: 'var(--tracking-eyebrow)',
          }}
        >
          Notices posted
        </h3>

        {notices.length === 0 ? (
          <p style={{ color: 'var(--text-body)', fontSize: 'var(--text-sm)' }}>
            Nothing posted yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {notices.map((notice) => {
              const live = notice.expiresAt > now;
              const { fg, bg } = severityColours(notice.severity);
              return (
                <li
                  key={notice.id}
                  className="rounded-xl px-3.5 py-3"
                  style={{
                    backgroundColor: 'var(--surface-card)',
                    border: '1px solid var(--border-hairline)',
                    opacity: live ? 1 : 0.55,
                  }}
                >
                  <div className="flex items-start gap-2">
                    <span className="text-base leading-none" aria-hidden>
                      {NOTICE_KIND_ICONS[notice.kind]}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p
                        className="font-bold leading-snug"
                        style={{
                          color: 'var(--text-strong)',
                          fontSize: 'var(--text-sm)',
                        }}
                      >
                        {notice.title}
                      </p>
                      <p
                        style={{
                          color: 'var(--text-muted)',
                          fontSize: 'var(--text-xs)',
                        }}
                      >
                        {dayTimeOf(notice.startsAt)} · posted{' '}
                        {agoText(notice.createdAt, now)}
                        {notice.source ? ` · ${notice.source}` : ''}
                      </p>
                    </div>
                    <span
                      className="text-[0.625rem] font-bold px-2 py-0.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: bg, color: fg }}
                    >
                      {live ? 'Up' : 'Finished'}
                    </span>
                  </div>

                  <div className="flex gap-2 mt-2.5">
                    {live && (
                      <button
                        type="button"
                        onClick={() => void takeDown(notice.id)}
                        className="font-bold rounded-lg px-3 py-1.5 text-xs"
                        style={{
                          backgroundColor: 'var(--primary-bg)',
                          color: 'var(--primary)',
                        }}
                      >
                        It is back on — take it down
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void remove(notice.id)}
                      className="font-bold rounded-lg px-3 py-1.5 text-xs"
                      style={{
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
