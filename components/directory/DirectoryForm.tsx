'use client';

/**
 * Adding someone to the directory.
 *
 * Think about who is being added before you change anything here. Many of
 * these people are domestic workers, gardeners and one-person businesses who
 * have not asked to be in a database that 1 500 households can read. So the
 * form:
 *
 *   • has no address field — there is nowhere to put one, by design;
 *   • will not submit until the resident confirms they asked the person;
 *   • says in plain words what will be published and that the person can have
 *     the listing taken down at any time, with no reason needed.
 *
 * The consent tick is not legal cover. It is there because a resident who has
 * to read that sentence and tick it will usually go and ask.
 */

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { addListing, DIRECTORY_AREAS } from '@/lib/services/directoryService';
import { ContentCheck } from '@/lib/services/postService';
import { TRADES, Trade } from '@/lib/types/community';

interface Props {
  userId: string;
  userName: string;
  onAdded: (id: string) => void;
  onCancel: () => void;
}

export default function DirectoryForm({ userId, userName, onAdded, onCancel }: Props) {
  const [trade, setTrade] = useState<Trade>('plumber');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [description, setDescription] = useState('');
  const [areas, setAreas] = useState<string[]>([]);
  const [myArea, setMyArea] = useState<string>(DIRECTORY_AREAS[DIRECTORY_AREAS.length - 1]);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState<ContentCheck | null>(null);

  const toggleArea = (area: string) =>
    setAreas((previous) =>
      previous.includes(area) ? previous.filter((a) => a !== area) : [...previous, area],
    );

  const submit = async () => {
    setBlocked(null);
    setSaving(true);
    const result = await addListing({
      trade,
      name,
      phone,
      whatsapp: whatsapp.trim() || undefined,
      description,
      areas,
      addedBy: userId,
      addedByName: userName,
      consentConfirmed: consent,
      endorserArea: myArea,
    });
    setSaving(false);

    if ('error' in result) {
      if (result.contentCheck) setBlocked(result.contentCheck);
      else toast.error(result.error);
      return;
    }

    toast.success('Added. Your recommendation is counted as the first one.');
    onAdded(result.id);
  };

  const field = {
    backgroundColor: 'var(--sx-gray-50)',
    border: '1px solid var(--border-hairline)',
    color: 'var(--text-strong)',
  } as const;

  return (
    <div>
      <h2 className="font-extrabold text-gray-900 mb-1">Add someone to the directory</h2>
      <p className="text-xs text-gray-400 mb-4 leading-relaxed">
        Only add someone you have actually used, and only after you have asked them. Their name,
        number and what they do will be visible to every signed-in resident.
      </p>

      {blocked && (
        <div
          className="rounded-2xl p-4 mb-4 border-2"
          style={{
            borderColor: 'var(--sx-alert-critical)',
            backgroundColor: 'var(--sx-alert-critical-bg)',
          }}
          role="alert"
        >
          <p className="font-extrabold text-sm mb-1" style={{ color: 'var(--sx-alert-critical)' }}>
            This listing cannot go up as written
          </p>
          <p className="text-xs text-gray-700 leading-relaxed">{blocked.message}</p>
        </div>
      )}

      <div className="space-y-3">
        <label className="block">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
            What do they do?
          </span>
          <select
            value={trade}
            onChange={(e) => setTrade(e.target.value as Trade)}
            className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
            style={field}
          >
            {TRADES.map((t) => (
              <option key={t.trade} value={t.trade}>
                {t.emoji} {t.label}
              </option>
            ))}
          </select>
        </label>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
          placeholder="Their name (a first name is enough)"
          className="w-full px-4 py-3 rounded-xl text-sm outline-none"
          style={field}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            maxLength={20}
            placeholder="Phone — 0XX XXX XXXX"
            className="w-full px-4 py-3 rounded-xl text-sm outline-none"
            style={field}
          />
          <input
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            inputMode="tel"
            maxLength={20}
            placeholder="WhatsApp (optional)"
            className="w-full px-4 py-3 rounded-xl text-sm outline-none"
            style={field}
          />
        </div>

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          maxLength={600}
          placeholder="What they did for you and how they were to deal with. Prices if you know them."
          className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none"
          style={field}
        />

        <div>
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider mb-2">
            Which areas do they work in?
          </p>
          <div className="flex flex-wrap gap-2">
            {DIRECTORY_AREAS.map((area) => (
              <button
                key={area}
                type="button"
                onClick={() => toggleArea(area)}
                className="px-3 py-1.5 rounded-full text-xs font-bold"
                style={{
                  backgroundColor: areas.includes(area) ? 'var(--primary)' : 'var(--card)',
                  color: areas.includes(area) ? 'var(--sx-white)' : 'var(--text-body)',
                  border: `1px solid ${areas.includes(area) ? 'var(--primary)' : 'var(--border-hairline)'}`,
                }}
              >
                {area}
              </button>
            ))}
          </div>
        </div>

        <label className="block">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
            Where are you? (so your recommendation counts for your area)
          </span>
          <select
            value={myArea}
            onChange={(e) => setMyArea(e.target.value)}
            className="w-full mt-1 px-4 py-3 rounded-xl text-sm outline-none"
            style={field}
          >
            {DIRECTORY_AREAS.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
        </label>

        {/* The consent gate */}
        <label
          className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
          style={{
            backgroundColor: 'var(--sx-alert-warning-bg)',
            border: `2px solid ${consent ? 'var(--sx-success)' : 'var(--sx-alert-warning)'}`,
          }}
        >
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 w-4 h-4 shrink-0"
          />
          <span className="text-xs leading-relaxed text-gray-800">
            <strong>I have asked them and they are happy to be listed.</strong> They know their
            name and number will be visible to residents of this suburb, and that they can have
            the listing taken down at any time by telling any resident or committee member — no
            reason needed, and it comes down straight away.
          </span>
        </label>

        <p className="text-[11px] text-gray-400 leading-relaxed">
          We never publish anyone&rsquo;s address. Your name shows as the person who added the
          listing.{' '}
          <Link href="/feed/guidelines" className="font-bold underline">
            The rules
          </Link>
          .
        </p>

        <div className="flex gap-3 pt-1">
          <button
            onClick={onCancel}
            disabled={saving}
            className="flex-1 py-3.5 rounded-xl border-2 font-bold text-sm disabled:opacity-50"
            style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={saving || !consent}
            className="flex-1 py-3.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {saving ? 'Adding…' : 'Add them'}
          </button>
        </div>
      </div>
    </div>
  );
}
