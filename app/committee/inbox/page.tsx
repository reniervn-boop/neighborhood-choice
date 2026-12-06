'use client';

/**
 * The WhatsApp inbox — where a forwarded outage message becomes a notice.
 *
 * ── The problem this solves ─────────────────────────────────────────────────
 * The fastest outage information in Randburg is a WhatsApp post, and no
 * software can read it. Meta's Groups API caps a group at 8 participants and
 * sees only groups your own number made; the public channel page serves no
 * posts at all. Both checked, not assumed.
 *
 * So the committee was retyping. Somebody reads "Reference No: RB2026120612,
 * Sundowner Ext 7, ETR 18:00" on their phone, switches app, and types it in
 * again — which is slow at 06:00 and is how reference numbers get a digit
 * wrong, and a reference number with a digit wrong cannot be chased.
 *
 * Here they paste it, or forward it to the app's number, and everything the
 * parser could find is filled in. Then they read it and press publish.
 *
 * ── The one rule ────────────────────────────────────────────────────────────
 * Nothing on this screen reaches a resident until a human presses the button.
 * Every field is editable first, every guess the parser was unsure about is
 * shown as a warning, and the message that arrived is always displayed in full
 * underneath so the approver can see what they are approving.
 */

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { auth } from '@/lib/firebase/config';
import { useAuth } from '@/lib/hooks/useAuth';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import { Card, Chip, EmptyState, SkeletonCard, relativeTime } from '@/components/ui';
import { ChatIcon } from '@/components/icons';
import { postCityNotice } from '@/lib/services/cityService';
import {
  discardInboxItem,
  getPendingInbox,
  markInboxPublished,
} from '@/lib/repositories/whatsappInboxRepository';
import type {
  CityNoticeKind,
  CityNoticeSeverity,
  InboxItem,
} from '@/lib/types/city';

const KIND_LABELS: Record<CityNoticeKind, string> = {
  loadshedding: 'Load-shedding',
  power: 'Power',
  water: 'Water',
  roads: 'Roads',
};

const SEVERITY_LABELS: Record<CityNoticeSeverity, string> = {
  info: 'Good to know',
  warning: 'Affects you today',
  critical: 'Act now',
};

/** What the committee member is about to publish. Starts as the parse. */
interface Editable {
  kind: CityNoticeKind;
  severity: CityNoticeSeverity;
  title: string;
  body: string;
  source: string;
  endsAt: number | null;
}

function editableFrom(item: InboxItem): Editable {
  return {
    kind: item.suggested.kind,
    severity: item.suggested.severity,
    title: item.suggested.title,
    body: item.text,
    // The reference number is the single most valuable thing in the message:
    // it is what turns "the water is off" into something that can be chased.
    source: item.suggested.reference
      ? `WhatsApp · ref ${item.suggested.reference}`
      : 'Forwarded on WhatsApp',
    endsAt: item.suggested.endsAt,
  };
}

/** `datetime-local` wants local wall-clock time, not an ISO instant. */
function toLocalInput(ms: number | null): string {
  if (ms === null) return '';
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function fromLocalInput(value: string): number | null {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

// ─── One forwarded message ───────────────────────────────────────────────────

function InboxCard({
  item,
  uid,
  onDone,
}: {
  item: InboxItem;
  uid: string;
  onDone: (id: string) => void;
}) {
  const [draft, setDraft] = useState<Editable>(() => editableFrom(item));
  const [busy, setBusy] = useState(false);
  const [showRaw, setShowRaw] = useState(false);

  const publish = async () => {
    setBusy(true);
    const result = await postCityNotice({
      kind: draft.kind,
      title: draft.title,
      body: draft.body,
      severity: draft.severity,
      startsAt: item.receivedAt,
      endsAt: draft.endsAt,
      source: draft.source,
      createdBy: uid,
    });

    if ('error' in result) {
      toast.error(result.error);
      setBusy(false);
      return;
    }

    try {
      await markInboxPublished(item.id, uid, result.id);
    } catch (err) {
      // The notice is live, which is what matters. The inbox row staying
      // behind is untidy, not harmful, and saying so is better than implying
      // the publish failed and inviting a duplicate.
      console.error('[inbox] published but could not mark handled', err);
      toast('Published. The inbox row could not be cleared — ignore it.');
      onDone(item.id);
      return;
    }

    toast.success('Published to the City screen.');
    onDone(item.id);
  };

  const discard = async () => {
    setBusy(true);
    try {
      await discardInboxItem(item.id);
      onDone(item.id);
    } catch {
      toast.error('Could not discard that.');
      setBusy(false);
    }
  };

  return (
    <Card>
      <div className="flex items-center justify-between gap-2 mb-2">
        <p
          className="font-bold uppercase"
          style={{
            color: 'var(--text-muted)',
            fontSize: 'var(--text-2xs)',
            letterSpacing: 'var(--tracking-eyebrow)',
          }}
        >
          From {item.fromLabel}
        </p>
        <p style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
          {relativeTime(item.receivedAt)}
        </p>
      </div>

      {item.suggested.warnings.length > 0 && (
        <div
          className="rounded-tile px-3 py-2 mb-3"
          style={{ backgroundColor: 'var(--warn-bg)' }}
        >
          <p
            className="font-bold mb-0.5"
            style={{ color: 'var(--warn)', fontSize: 'var(--text-2xs)' }}
          >
            Check before publishing
          </p>
          <ul className="list-disc pl-4 space-y-0.5">
            {item.suggested.warnings.map((w) => (
              <li key={w} style={{ color: 'var(--warn)', fontSize: 'var(--text-2xs)' }}>
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}

      <label className="block mb-2">
        <span
          className="block font-bold mb-1"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
        >
          Heading
        </span>
        <input
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          maxLength={90}
          className="w-full rounded-tile border border-hairline px-3 py-2 font-bold"
          style={{ fontSize: 'var(--text-sm)', color: 'var(--text-strong)' }}
        />
      </label>

      <div className="grid grid-cols-2 gap-2 mb-2">
        <label className="block">
          <span
            className="block font-bold mb-1"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            What it is about
          </span>
          <select
            value={draft.kind}
            onChange={(e) =>
              setDraft({ ...draft, kind: e.target.value as CityNoticeKind })
            }
            className="w-full rounded-tile border border-hairline px-3 py-2"
            style={{ fontSize: 'var(--text-xs)' }}
          >
            {(Object.keys(KIND_LABELS) as CityNoticeKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span
            className="block font-bold mb-1"
            style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
          >
            How loudly
          </span>
          <select
            value={draft.severity}
            onChange={(e) =>
              setDraft({ ...draft, severity: e.target.value as CityNoticeSeverity })
            }
            className="w-full rounded-tile border border-hairline px-3 py-2"
            style={{ fontSize: 'var(--text-xs)' }}
          >
            {(Object.keys(SEVERITY_LABELS) as CityNoticeSeverity[]).map((s) => (
              <option key={s} value={s}>
                {SEVERITY_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block mb-2">
        <span
          className="block font-bold mb-1"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
        >
          Expected back (leave empty if nobody has said)
        </span>
        <input
          type="datetime-local"
          value={toLocalInput(draft.endsAt)}
          onChange={(e) =>
            setDraft({ ...draft, endsAt: fromLocalInput(e.target.value) })
          }
          className="w-full rounded-tile border border-hairline px-3 py-2"
          style={{ fontSize: 'var(--text-xs)' }}
        />
      </label>

      <label className="block mb-2">
        <span
          className="block font-bold mb-1"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-2xs)' }}
        >
          Where it came from
        </span>
        <input
          value={draft.source}
          onChange={(e) => setDraft({ ...draft, source: e.target.value })}
          maxLength={120}
          className="w-full rounded-tile border border-hairline px-3 py-2"
          style={{ fontSize: 'var(--text-xs)' }}
        />
      </label>

      {item.suggested.areas.length > 0 && (
        <div className="flex gap-1.5 flex-wrap mb-2">
          {item.suggested.areas.map((a) => (
            <Chip key={a} tone="info">
              {a}
            </Chip>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => setShowRaw((v) => !v)}
        className="font-bold mb-2"
        style={{ color: 'var(--primary)', fontSize: 'var(--text-2xs)' }}
      >
        {showRaw ? 'Hide' : 'Show'} the message that arrived
      </button>

      {showRaw && (
        <pre
          className="rounded-tile px-3 py-2 mb-2 whitespace-pre-wrap break-words"
          style={{
            backgroundColor: 'var(--surface-sunken, rgba(0,0,0,0.04))',
            color: 'var(--text-body)',
            fontSize: 'var(--text-2xs)',
            fontFamily: 'inherit',
          }}
        >
          {item.text}
        </pre>
      )}

      <div className="flex gap-2 mt-1">
        <button
          type="button"
          onClick={() => void discard()}
          disabled={busy}
          className="flex-1 min-h-tap rounded-tile border border-hairline font-bold disabled:opacity-50"
          style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}
        >
          Discard
        </button>
        <button
          type="button"
          onClick={() => void publish()}
          disabled={busy || draft.title.trim().length === 0}
          className="flex-1 min-h-tap rounded-tile font-bold text-on-brand disabled:opacity-50"
          style={{ backgroundColor: 'var(--primary)', fontSize: 'var(--text-xs)' }}
        >
          {busy ? 'Working…' : 'Publish'}
        </button>
      </div>
    </Card>
  );
}

// ─── The paste box ───────────────────────────────────────────────────────────

/**
 * Paste a message in by hand.
 *
 * iPhone has no share target, and the forward-to-our-number inbox needs a Meta
 * Business account that may never happen. This needs neither: it runs the same
 * parser server-side and produces the same editable draft, so the feature is
 * useful on the day it ships rather than on the day the account is approved.
 */
function PasteBox({ onParsed }: { onParsed: (item: InboxItem) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const parse = async () => {
    const current = auth.currentUser;
    if (!current) return;
    setBusy(true);
    try {
      const token = await current.getIdToken();
      const response = await fetch('/api/whatsapp/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text }),
      });
      const data = (await response.json()) as
        | { error: string }
        | InboxItem['suggested'] & { body: string };

      if (!response.ok || 'error' in data) {
        toast.error('error' in data ? data.error : 'Could not read that.');
        return;
      }

      // A pasted message is not in Firestore and never will be: it was never
      // forwarded to us, so there is nothing to keep a record of. It becomes a
      // card in the list with a local id, and either gets published or
      // vanishes when the screen does.
      onParsed({
        id: `pasted-${Date.now()}`,
        status: 'pending',
        text: data.body,
        fromLabel: 'Pasted in',
        fromHash: '',
        receivedAt: Date.now(),
        suggested: {
          kind: data.kind,
          severity: data.severity,
          title: data.title,
          reference: data.reference,
          areas: data.areas,
          endsAt: data.endsAt,
          warnings: data.warnings,
        },
        handledBy: null,
        handledAt: null,
        noticeId: null,
        expiresAt: 0,
      });
      setText('');
    } catch {
      toast.error('Could not read that.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card tone="quiet">
      <p
        className="font-bold mb-1"
        style={{ color: 'var(--text-strong)', fontSize: 'var(--text-sm)' }}
      >
        Paste a message from WhatsApp
      </p>
      <p
        className="mb-2 leading-snug"
        style={{ color: 'var(--text-body)', fontSize: 'var(--text-2xs)' }}
      >
        Long-press the City Power or Joburg Water message, copy it, and paste it
        here. The reference number, the areas and the expected time get filled in
        for you — you still check it before it goes out.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder="Paste the whole message…"
        className="w-full rounded-tile border border-hairline px-3 py-2 mb-2"
        style={{ fontSize: 'var(--text-xs)' }}
      />
      <button
        type="button"
        onClick={() => void parse()}
        disabled={busy || text.trim().length < 20}
        className="w-full min-h-tap rounded-tile font-bold text-on-brand disabled:opacity-50"
        style={{ backgroundColor: 'var(--primary)', fontSize: 'var(--text-xs)' }}
      >
        {busy ? 'Reading…' : 'Turn it into a notice'}
      </button>
    </Card>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function InboxPage() {
  const { user, loading, isStaff } = useAuth();
  const router = useRouter();

  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/auth/login');
    if (!loading && user && !isStaff) router.replace('/');
  }, [loading, user, isStaff, router]);

  const load = useCallback(async () => {
    if (!isStaff) return;
    try {
      setItems(await getPendingInbox());
      setFailed(false);
    } catch (err) {
      // The commonest cause by far is that the webhook has never been
      // connected, so the collection does not exist yet. That is not an error
      // worth shouting about, and the empty state below says what to do.
      console.warn('[inbox] could not read the inbox', err);
      setItems([]);
      setFailed(true);
    }
  }, [isStaff]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = (id: string) =>
    setItems((current) => (current ?? []).filter((i) => i.id !== id));

  if (loading || !user || !isStaff) return <LoadingScreen message="Loading…" />;

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="WhatsApp inbox" showBack backHref="/committee" />

      <div className="max-w-lg lg:max-w-3xl mx-auto px-4 lg:px-8 py-5 space-y-4">
        <PasteBox onParsed={(item) => setItems((c) => [item, ...(c ?? [])])} />

        {items === null && <SkeletonCard />}

        {items !== null && items.length === 0 && (
          <EmptyState
            icon={<ChatIcon className="w-6 h-6" />}
            title="Nothing waiting"
            body={
              failed
                ? 'Nothing has been forwarded to the app yet, or the WhatsApp number is not connected. The paste box above works either way.'
                : 'When somebody forwards a City Power or Joburg Water message to the app’s WhatsApp number, it lands here as a draft for you to check and publish.'
            }
          />
        )}

        {items?.map((item) => (
          <InboxCard key={item.id} item={item} uid={user.uid} onDone={remove} />
        ))}
      </div>
    </div>
  );
}
