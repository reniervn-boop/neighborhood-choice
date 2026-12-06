'use client';

/**
 * Copy the ticket, or hand it to WhatsApp, in the agreed format.
 *
 * Why a resident needs this at all when the app emails the City itself: the
 * email only goes to the agency that owns the category. Residents also want to
 * put the fault in the street WhatsApp group, send it to the complex manager,
 * or read it to a call centre agent who has their own form to fill in. Before
 * this they retyped it, and a retyped fault loses the GPS and the reference —
 * the two things that make it findable later.
 *
 * Both buttons produce exactly the same text, built by one formatter, so the
 * ticket a resident pastes into a group is the same ticket the committee
 * escalates. That is the whole point of having a format.
 */

import { useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  formatTicketForSharing,
  whatsappShareUrl,
  type ReportSummary,
} from '@/lib/services/municipalityService';

export default function ShareTicket({
  report,
  /** Shown above the buttons. Null for no heading. */
  heading = 'Share this fault',
  /** A number to aim WhatsApp at. Omitted, WhatsApp asks who to send it to. */
  whatsappTo,
}: {
  report: ReportSummary;
  heading?: string | null;
  whatsappTo?: string;
}) {
  const [copied, setCopied] = useState(false);
  const [showText, setShowText] = useState(false);

  const whatsappText = formatTicketForSharing(report, { style: 'whatsapp' });
  const plainText = formatTicketForSharing(report, { style: 'plain' });

  const copy = async () => {
    // The clipboard API needs a secure context and can be refused outright.
    // When it fails the text is revealed instead, so the resident can select
    // it by hand — never a dead button with no explanation.
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      toast.success('Ticket copied — paste it anywhere');
    } catch {
      setShowText(true);
      toast('Your browser would not let us copy. The text is below — select and copy it.');
    }
  };

  return (
    <div className="bg-white rounded-2xl p-4">
      {heading && <h2 className="font-extrabold text-gray-900 text-sm mb-1">{heading}</h2>}
      <p className="text-xs text-gray-500 leading-relaxed mb-3">
        The same wording the Association sends the City — with the address, GPS and your
        reference already in it.
      </p>

      <div className="flex gap-2">
        <button
          onClick={copy}
          className="flex-1 font-bold px-3 py-2.5 rounded-xl text-xs border border-gray-300 text-gray-800"
        >
          {copied ? '✓ Copied' : 'Copy ticket'}
        </button>
        <a
          href={whatsappShareUrl(whatsappText, whatsappTo)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 text-center text-white font-bold px-3 py-2.5 rounded-xl text-xs"
          style={{ backgroundColor: '#25D366' }}
        >
          Share on WhatsApp
        </a>
      </div>

      <button
        onClick={() => setShowText((v) => !v)}
        className="mt-2 text-xs font-semibold text-gray-400"
      >
        {showText ? 'Hide the wording' : 'See the wording first'}
      </button>

      {showText && (
        <pre className="mt-2 text-[11px] text-gray-700 bg-gray-50 rounded-xl p-3 whitespace-pre-wrap font-sans leading-relaxed select-all">
          {plainText}
        </pre>
      )}
    </div>
  );
}
