'use client';

/**
 * Events.
 *
 * What was here before: a hardcoded `EVENTS` constant with one entry —
 * "Monster Walk", subtitle "Halloween 2025", `status: 'active'` — still badged
 * **LIVE** in December 2026, thirteen months after it happened, and repeated
 * on the home screen. Underneath it, a line telling residents that "Committee
 * members can create events from the Committee Panel", which they could not,
 * because there was no event data model anywhere in the app.
 *
 * Now every event has a `startsAt` and an `endsAt` and nothing stores "live".
 * An event that is over renders as over because the clock says so. Residents
 * RSVP, so the committee knows how many people to cater for, and residents
 * propose events, which is the difference between a calendar and a notice
 * board.
 *
 * The Monster Walk pages are still the best thing in this app — every persona
 * said so, and the young family said it was the only feature that would get
 * them out of the house. They are linked at the bottom as what they are: a
 * past event whose pages still work. Nothing here invents a new one; the
 * committee creates the next real event and it appears.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { useEvents } from '@/lib/hooks/useEvents';
import {
  approveEvent,
  cancelEvent,
  declineEvent,
  fetchMyRsvp,
  fetchRsvps,
  formatRelative,
  formatSpan,
  saveRsvp,
  submitEvent,
} from '@/lib/services/eventService';
import {
  CommunityEvent,
  EVENT_KINDS,
  EventKind,
  EventRsvp,
  RsvpStatus,
  eventKindInfo,
  eventPhase,
  rsvpOpen,
} from '@/lib/types/community';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';

export default function EventsPage() {
  const router = useRouter();
  const { user, loading: authLoading, isCommittee } = useAuth();
  const events = useEvents(isCommittee);

  const [composing, setComposing] = useState(false);
  const [rsvpFor, setRsvpFor] = useState<CommunityEvent | null>(null);
  const [guestsFor, setGuestsFor] = useState<CommunityEvent | null>(null);

  if (authLoading) return <LoadingScreen message="Loading events…" />;
  if (!user) {
    router.push('/auth/login');
    return null;
  }

  const onNowOrSoon = events.upcoming;

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Events" showBrand />

      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-5">
        {events.loading && <p className="text-sm text-gray-400 text-center py-10">Loading…</p>}

        {events.error && (
          <div className="rounded-2xl p-4 text-center" style={{ backgroundColor: 'var(--sx-alert-warning-bg)' }}>
            <p className="text-sm font-semibold" style={{ color: 'var(--sx-alert-warning)' }}>
              {events.error}
            </p>
            <button
              onClick={events.refresh}
              className="mt-3 px-4 py-2 rounded-xl text-white text-xs font-bold"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              Try again
            </button>
          </div>
        )}

        {/* ── Coming up ────────────────────────────────────────────────────── */}
        {!events.loading && onNowOrSoon.length > 0 && (
          <section className="mb-7">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
              On now &amp; coming up
            </h2>
            <div className="space-y-3">
              {onNowOrSoon.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  isCommittee={isCommittee}
                  onRsvp={() => setRsvpFor(event)}
                  onGuests={() => setGuestsFor(event)}
                  onCancel={async () => {
                    const reason = window.prompt('Why is it cancelled? Residents will see this.');
                    if (!reason) return;
                    const result = await cancelEvent(event, { uid: user.uid, name: user.name }, reason);
                    if ('error' in result) {
                      toast.error(result.error);
                      return;
                    }
                    toast.success('Cancelled, and everybody has been told.');
                    events.refresh();
                  }}
                />
              ))}
            </div>
          </section>
        )}

        {!events.loading && onNowOrSoon.length === 0 && !events.error && (
          <EmptyEvents isCommittee={isCommittee} onStart={() => setComposing(true)} />
        )}

        {/* ── Committee: proposals ─────────────────────────────────────────── */}
        {isCommittee && events.proposed.length > 0 && (
          <section className="mb-7">
            <h2 className="text-xs font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--primary)' }}>
              Residents have suggested {events.proposed.length}{' '}
              {events.proposed.length === 1 ? 'event' : 'events'}
            </h2>
            <div className="space-y-3">
              {events.proposed.map((event) => (
                <ProposalRow
                  key={event.id}
                  event={event}
                  moderator={{ uid: user.uid, name: user.name }}
                  onDone={events.refresh}
                />
              ))}
            </div>
          </section>
        )}

        {/* ── Propose / create ─────────────────────────────────────────────── */}
        <button
          onClick={() => setComposing(true)}
          className="w-full py-3.5 rounded-xl text-white font-bold text-sm mb-3"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          {isCommittee ? 'Set up an event' : 'Suggest an event'}
        </button>
        {!isCommittee && (
          <p className="text-[11px] text-gray-400 text-center mb-7 leading-relaxed">
            Anyone can suggest one. A committee member checks it, and then it goes on the calendar
            with your name on it.
          </p>
        )}

        {/* ── Past ─────────────────────────────────────────────────────────── */}
        {events.past.length > 0 && (
          <section className="mb-7">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
              Already happened
            </h2>
            <div className="space-y-2">
              {events.past.map((event) => (
                <div
                  key={event.id}
                  className="rounded-2xl p-4 opacity-80"
                  style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl" aria-hidden>
                      {event.emoji || eventKindInfo(event.kind).emoji}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-gray-900">{event.title}</p>
                      <p className="text-[11px] text-gray-400">
                        {formatRelative(event)} · {event.location}
                        {event.rsvpCount > 0 ? ` · ${event.rsvpCount} households came` : ''}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── The Monster Walk pages ───────────────────────────────────────── */}
        <section>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            Event pages still up
          </h2>
          <Link
            href="/events/halloween"
            className="block rounded-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--sx-halloween-ground)' }}
          >
            <div className="h-1.5 w-full" style={{ backgroundColor: 'var(--sx-halloween)' }} />
            <div className="p-4 flex items-center gap-3">
              <span className="text-2xl" aria-hidden>
                🎃
              </span>
              <div className="min-w-0">
                <p
                  className="font-bold text-white leading-tight"
                  style={{ fontFamily: 'var(--font-spooky)' }}
                >
                  Monster Walk
                </p>
                <p className="text-[11px]" style={{ color: 'var(--sx-halloween)' }}>
                  Halloween 2025 · past event, pages still work
                </p>
              </div>
              <div className="flex-1" />
              <span className="text-xs font-semibold" style={{ color: 'var(--sx-halloween)' }}>
                Open →
              </span>
            </div>
          </Link>
          <p className="text-[11px] text-gray-400 mt-2 leading-relaxed">
            The monster index, the sightings map and the survival guide are all still there. When
            the committee sets up the next one, it goes at the top of this page with the date on
            it — and it will take ten minutes, not a rebuild.
          </p>
        </section>
      </div>

      {composing && (
        <EventForm
          isCommittee={isCommittee}
          userId={user.uid}
          userName={user.name}
          onClose={() => setComposing(false)}
          onDone={() => {
            setComposing(false);
            events.refresh();
          }}
        />
      )}

      {rsvpFor && (
        <RsvpSheet
          event={rsvpFor}
          userId={user.uid}
          userName={user.name}
          onClose={() => setRsvpFor(null)}
          onDone={() => {
            setRsvpFor(null);
            events.refresh();
          }}
        />
      )}

      {guestsFor && <GuestList event={guestsFor} onClose={() => setGuestsFor(null)} />}
    </div>
  );
}

// ─── cards ───────────────────────────────────────────────────────────────────

function EventCard({
  event,
  isCommittee,
  onRsvp,
  onGuests,
  onCancel,
}: {
  event: CommunityEvent;
  isCommittee: boolean;
  onRsvp: () => void;
  onGuests: () => void;
  onCancel: () => void;
}) {
  const info = eventKindInfo(event.kind);
  const accent = `var(${info.accentVar})`;
  const phase = eventPhase(event);
  const cancelled = event.status === 'cancelled';

  return (
    <article
      className="rounded-2xl overflow-hidden shadow-sm"
      style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
    >
      <div className="h-1.5 w-full" style={{ backgroundColor: cancelled ? 'var(--sx-gray-300)' : accent }} />

      <div className="p-5">
        <div className="flex items-start gap-4">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0"
            style={{ backgroundColor: 'var(--sx-gray-100)' }}
            aria-hidden
          >
            {event.emoji || info.emoji}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-extrabold text-gray-900 leading-tight">{event.title}</h3>
              {cancelled ? (
                <Badge label="CANCELLED" color="var(--sx-gray-500)" bg="var(--sx-gray-100)" />
              ) : phase === 'on_now' ? (
                <Badge label="HAPPENING NOW" color={accent} bg="var(--sx-gray-100)" />
              ) : null}
            </div>

            <p className="text-xs font-semibold mt-1" style={{ color: accent }}>
              {formatSpan(event.startsAt, event.endsAt)}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {event.location} · {formatRelative(event)}
            </p>
          </div>
        </div>

        <p className="text-sm text-gray-700 leading-relaxed mt-3">{event.summary}</p>

        {cancelled && event.cancelledReason && (
          <p className="text-xs text-gray-500 mt-2 italic">{event.cancelledReason}</p>
        )}

        {event.description && !cancelled && (
          <details className="mt-2">
            <summary className="text-xs font-bold cursor-pointer" style={{ color: accent }}>
              More detail
            </summary>
            <p className="text-sm text-gray-600 leading-relaxed mt-2 whitespace-pre-wrap">
              {event.description}
            </p>
          </details>
        )}

        {event.href && !cancelled && (
          <Link
            href={event.href}
            className="inline-block mt-3 text-xs font-bold"
            style={{ color: accent }}
          >
            Open the event pages →
          </Link>
        )}

        {!cancelled && event.rsvpEnabled && (
          <div className="mt-4 pt-3 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
            <p className="text-xs text-gray-500 mb-2">
              {event.rsvpCount === 0
                ? 'Nobody has said they are coming yet.'
                : `${event.rsvpCount} ${event.rsvpCount === 1 ? 'household' : 'households'} coming · ${event.rsvpGuestCount} people`}
            </p>
            <div className="flex gap-2">
              <button
                onClick={onRsvp}
                disabled={!rsvpOpen(event)}
                className="flex-1 py-3 rounded-xl text-white font-bold text-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {rsvpOpen(event) ? 'Are you coming?' : 'RSVPs closed'}
              </button>
              {isCommittee && (
                <button
                  onClick={onGuests}
                  className="px-4 py-3 rounded-xl text-xs font-bold border-2"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
                >
                  Who&rsquo;s coming
                </button>
              )}
            </div>
          </div>
        )}

        <p className="text-[11px] text-gray-400 mt-3">
          Organised by {event.approvedByName ?? event.proposedByName}
          {event.proposedBy !== event.approvedBy ? ` · suggested by ${event.proposedByName}` : ''}
        </p>

        {isCommittee && !cancelled && (
          <button
            onClick={onCancel}
            className="text-[11px] font-bold mt-2 underline"
            style={{ color: 'var(--sx-alert-critical)' }}
          >
            Cancel this event
          </button>
        )}
      </div>
    </article>
  );
}

function Badge({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <span
      className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0"
      style={{ backgroundColor: bg, color }}
    >
      {label}
    </span>
  );
}

function ProposalRow({
  event,
  moderator,
  onDone,
}: {
  event: CommunityEvent;
  moderator: { uid: string; name: string };
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <div
      className="rounded-2xl p-4"
      style={{ backgroundColor: 'var(--card)', border: '2px solid var(--primary)' }}
    >
      <p className="font-bold text-sm text-gray-900">
        {event.emoji || eventKindInfo(event.kind).emoji} {event.title}
      </p>
      <p className="text-xs font-semibold mt-1" style={{ color: 'var(--primary)' }}>
        {formatSpan(event.startsAt, event.endsAt)}
      </p>
      <p className="text-[11px] text-gray-500 mt-0.5">{event.location}</p>
      <p className="text-xs text-gray-600 mt-2 leading-relaxed whitespace-pre-wrap">
        {event.description}
      </p>
      <p className="text-[11px] text-gray-400 mt-2">Suggested by {event.proposedByName}</p>

      <div className="flex gap-2 mt-3">
        <button
          onClick={async () => {
            setBusy(true);
            try {
              await approveEvent(event, moderator);
              toast.success('On the calendar. Residents have been told.');
              onDone();
            } catch {
              toast.error('That did not go through.');
            } finally {
              setBusy(false);
            }
          }}
          disabled={busy}
          className="flex-1 py-2.5 rounded-xl text-white text-xs font-bold disabled:opacity-50"
          style={{ backgroundColor: 'var(--sx-success)' }}
        >
          Put it on the calendar
        </button>
        <button
          onClick={async () => {
            const reason = window.prompt('Why not? The resident will see this.');
            if (!reason) return;
            setBusy(true);
            const result = await declineEvent(event, moderator, reason);
            setBusy(false);
            if ('error' in result) {
              toast.error(result.error);
              return;
            }
            toast.success('The resident has been told.');
            onDone();
          }}
          disabled={busy}
          className="flex-1 py-2.5 rounded-xl text-xs font-bold border-2 disabled:opacity-50"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
        >
          Not this one
        </button>
      </div>
    </div>
  );
}

// ─── the form ────────────────────────────────────────────────────────────────

/** `datetime-local` wants `YYYY-MM-DDTHH:mm` in local time, not an ISO string. */
function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function EventForm({
  isCommittee,
  userId,
  userName,
  onClose,
  onDone,
}: {
  isCommittee: boolean;
  userId: string;
  userName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  // Default to the coming Saturday morning — the shape most of these take.
  const defaultStart = (() => {
    const d = new Date();
    d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7));
    d.setHours(10, 0, 0, 0);
    return d.getTime();
  })();

  const [kind, setKind] = useState<EventKind>('braai');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [startsAt, setStartsAt] = useState(toLocalInput(defaultStart));
  const [endsAt, setEndsAt] = useState(toLocalInput(defaultStart + 3 * 3600_000));
  const [rsvpEnabled, setRsvpEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const field = {
    backgroundColor: 'var(--sx-gray-50)',
    border: '1px solid var(--border-hairline)',
    color: 'var(--text-strong)',
  } as const;

  const submit = async () => {
    setSaving(true);
    const result = await submitEvent({
      kind,
      title,
      summary,
      description,
      location,
      startsAt: new Date(startsAt).getTime(),
      endsAt: new Date(endsAt).getTime(),
      rsvpEnabled,
      authorId: userId,
      authorName: userName,
      isCommittee,
    });
    setSaving(false);

    if ('error' in result) {
      toast.error(result.error);
      return;
    }
    toast.success(
      result.status === 'approved'
        ? 'On the calendar. Residents who asked for event notifications have been told.'
        : 'Sent to the committee. They will come back to you.',
    );
    onDone();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{ backgroundColor: 'rgba(6,7,9,0.55)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-extrabold text-gray-900 mb-1">
          {isCommittee ? 'Set up an event' : 'Suggest an event'}
        </h3>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          {isCommittee
            ? 'This goes straight onto the calendar and notifies residents who asked for event notifications.'
            : 'A committee member checks it first. If they put it on the calendar, your name goes on it as the person who suggested it.'}
        </p>

        <div className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
              What kind of event?
            </span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as EventKind)}
              className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
              style={field}
            >
              {EVENT_KINDS.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {k.emoji} {k.label}
                </option>
              ))}
            </select>
          </label>

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            placeholder="What is it called?"
            className="w-full px-4 py-3 rounded-xl text-sm outline-none"
            style={field}
          />

          <input
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            maxLength={140}
            placeholder="One line for the card — e.g. Bring your own meat, we do the fire"
            className="w-full px-4 py-3 rounded-xl text-sm outline-none"
            style={field}
          />

          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={5}
            maxLength={3000}
            placeholder="The detail: what is happening, what to bring, who to ask, what it costs."
            className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none"
            style={field}
          />

          <input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={120}
            placeholder="Where? Plain words — e.g. the park on Lark Road"
            className="w-full px-4 py-3 rounded-xl text-sm outline-none"
            style={field}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                Starts
              </span>
              <input
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
                style={field}
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                Ends
              </span>
              <input
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
                style={field}
              />
            </label>
          </div>
          <p className="text-[11px] text-gray-400 leading-relaxed">
            The end time is what makes the event disappear by itself when it is over. Nobody has
            to remember to take it down.
          </p>

          <label
            className="flex items-start gap-3 p-3 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--sx-gray-50)' }}
          >
            <input
              type="checkbox"
              checked={rsvpEnabled}
              onChange={(e) => setRsvpEnabled(e.target.checked)}
              className="mt-0.5 w-4 h-4 shrink-0"
            />
            <span className="text-xs text-gray-700 leading-relaxed">
              <strong>Ask people to RSVP.</strong> You will see how many households and how many
              people are coming, which is what you need to order food or chairs.
            </span>
          </label>

          <div className="flex gap-3 pt-1">
            <button
              onClick={onClose}
              disabled={saving}
              className="flex-1 py-3.5 rounded-xl border-2 font-bold text-sm disabled:opacity-50"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
            >
              Cancel
            </button>
            <button
              onClick={submit}
              disabled={saving}
              className="flex-1 py-3.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              {saving ? 'Sending…' : isCommittee ? 'Put it on the calendar' : 'Send to the committee'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── RSVP ────────────────────────────────────────────────────────────────────

function RsvpSheet({
  event,
  userId,
  userName,
  onClose,
  onDone,
}: {
  event: CommunityEvent;
  userId: string;
  userName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [previous, setPrevious] = useState<EventRsvp | null>(null);
  const [status, setStatus] = useState<RsvpStatus>('going');
  const [adults, setAdults] = useState(2);
  const [kids, setKids] = useState(0);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Load the existing RSVP so a resident can change their mind without the
  // counters double-counting them.
  useEffect(() => {
    let cancelled = false;
    fetchMyRsvp(event.id, userId).then((existing) => {
      if (cancelled || !existing) return;
      setPrevious(existing);
      setStatus(existing.status);
      setAdults(existing.adults);
      setKids(existing.kids);
      setNote(existing.note ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [event.id, userId]);

  const submit = async () => {
    setSaving(true);
    const result = await saveRsvp({
      event,
      uid: userId,
      name: userName,
      status,
      adults,
      kids,
      note,
      previous,
    });
    setSaving(false);
    if ('error' in result) {
      toast.error(result.error);
      return;
    }
    toast.success(status === 'going' ? 'Thanks — see you there.' : 'Noted, thank you.');
    onDone();
  };

  const field = {
    backgroundColor: 'var(--sx-gray-50)',
    border: '1px solid var(--border-hairline)',
    color: 'var(--text-strong)',
  } as const;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{ backgroundColor: 'rgba(6,7,9,0.55)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-extrabold text-gray-900 mb-1">{event.title}</h3>
        <p className="text-xs text-gray-500 mb-4">
          {formatSpan(event.startsAt, event.endsAt)} · {event.location}
        </p>

        <div className="grid grid-cols-3 gap-2 mb-4">
          {(['going', 'maybe', 'not_going'] as RsvpStatus[]).map((s) => (
            <button
              key={s}
              onClick={() => setStatus(s)}
              className="py-3 rounded-xl text-xs font-bold"
              style={{
                backgroundColor: status === s ? 'var(--primary)' : 'var(--sx-gray-50)',
                color: status === s ? 'var(--sx-white)' : 'var(--text-body)',
                border: `1px solid ${status === s ? 'var(--primary)' : 'var(--border-hairline)'}`,
              }}
            >
              {s === 'going' ? 'Coming' : s === 'maybe' ? 'Maybe' : "Can't"}
            </button>
          ))}
        </div>

        {status === 'going' && (
          <div className="grid grid-cols-2 gap-2 mb-3">
            <label className="block">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                Adults
              </span>
              <input
                type="number"
                min={0}
                max={20}
                value={adults}
                onChange={(e) => setAdults(Number(e.target.value))}
                className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
                style={field}
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                Children
              </span>
              <input
                type="number"
                min={0}
                max={20}
                value={kids}
                onChange={(e) => setKids(Number(e.target.value))}
                className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
                style={field}
              />
            </label>
          </div>
        )}

        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder="Bringing a salad? Can help set up? (optional)"
          className="w-full px-4 py-3 rounded-xl text-sm outline-none"
          style={field}
        />

        <p className="text-[11px] text-gray-400 mt-2 leading-relaxed">
          The committee sees your name and how many of you are coming, so they know what to
          organise. Other residents only see the totals.
        </p>

        <div className="flex gap-3 pt-4">
          <button
            onClick={onClose}
            disabled={saving}
            className="flex-1 py-3.5 rounded-xl border-2 font-bold text-sm disabled:opacity-50"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={saving}
            className="flex-1 py-3.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {saving ? 'Saving…' : previous ? 'Change my answer' : 'Send it'}
          </button>
        </div>
      </div>
    </div>
  );
}

function GuestList({ event, onClose }: { event: CommunityEvent; onClose: () => void }) {
  const [rsvps, setRsvps] = useState<EventRsvp[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchRsvps(event.id)
      .then((list) => {
        if (!cancelled) setRsvps(list);
      })
      .catch(() => {
        if (!cancelled) setRsvps([]);
      });
    return () => {
      cancelled = true;
    };
  }, [event.id]);

  const going = (rsvps ?? []).filter((r) => r.status === 'going');
  const maybe = (rsvps ?? []).filter((r) => r.status === 'maybe');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{ backgroundColor: 'rgba(6,7,9,0.55)' }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[88dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="font-extrabold text-gray-900 mb-1">Who&rsquo;s coming</h3>
        <p className="text-xs text-gray-500 mb-4">{event.title}</p>

        {rsvps === null && <p className="text-sm text-gray-400">Loading…</p>}

        {rsvps !== null && going.length === 0 && maybe.length === 0 && (
          <p className="text-sm text-gray-400">Nobody has answered yet.</p>
        )}

        {going.length > 0 && (
          <>
            <p className="text-xs font-bold text-gray-900 mb-2">
              Coming — {going.length} households, {going.reduce((n, r) => n + r.adults + r.kids, 0)}{' '}
              people
            </p>
            <ul className="space-y-1.5 mb-4">
              {going.map((r) => (
                <li key={r.id} className="text-xs text-gray-700">
                  <strong>{r.name}</strong> — {r.adults} adult{r.adults === 1 ? '' : 's'}
                  {r.kids > 0 ? `, ${r.kids} child${r.kids === 1 ? '' : 'ren'}` : ''}
                  {r.note ? ` · ${r.note}` : ''}
                </li>
              ))}
            </ul>
          </>
        )}

        {maybe.length > 0 && (
          <>
            <p className="text-xs font-bold text-gray-900 mb-2">Maybe — {maybe.length}</p>
            <ul className="space-y-1.5">
              {maybe.map((r) => (
                <li key={r.id} className="text-xs text-gray-600">
                  {r.name}
                  {r.note ? ` · ${r.note}` : ''}
                </li>
              ))}
            </ul>
          </>
        )}

        <button
          onClick={onClose}
          className="w-full mt-5 py-3.5 rounded-xl border-2 font-bold text-sm"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
        >
          Close
        </button>
      </div>
    </div>
  );
}

/**
 * The empty state.
 *
 * No invented events. "Nothing on the calendar" is the honest answer when the
 * calendar is empty, and it is a better answer than an event from last year
 * badged LIVE.
 */
function EmptyEvents({
  isCommittee,
  onStart,
}: {
  isCommittee: boolean;
  onStart: () => void;
}) {
  return (
    <div
      className="rounded-2xl p-6 text-center mb-7"
      style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border-hairline)' }}
    >
      <div className="text-4xl mb-3" aria-hidden>
        📅
      </div>
      <h2 className="font-extrabold text-gray-900 mb-2">Nothing on the calendar</h2>
      <p className="text-sm text-gray-500 leading-relaxed mb-4">
        The Monster Walk showed what this suburb will actually turn up for. A braai in the park, a
        market morning, a clean-up, a kids&rsquo; morning — it only needs somebody to pick a date.
      </p>
      <button
        onClick={onStart}
        className="px-6 py-3 rounded-xl text-white font-bold text-sm"
        style={{ backgroundColor: 'var(--primary)' }}
      >
        {isCommittee ? 'Set one up' : 'Suggest one'}
      </button>
    </div>
  );
}
