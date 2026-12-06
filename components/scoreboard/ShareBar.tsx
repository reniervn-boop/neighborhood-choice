'use client';

import { useState } from 'react';

/**
 * Copy the link, or hand it to the phone's own share sheet.
 *
 * The Scoreboard is the page a resident screenshots and sends to a cousin in
 * another suburb, so getting the link out of the app has to be one tap. No
 * sign-in is involved, so the link works for whoever receives it.
 */
export default function ShareBar({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const link = url || window.location.href;
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share({ title, url: link });
        return;
      } catch {
        // Cancelled or unsupported — fall through to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={share}
        className="px-4 py-2.5 rounded-xl text-white text-sm font-bold"
        style={{ backgroundColor: 'var(--primary)' }}
      >
        {copied ? '✓ Link copied' : 'Share this page'}
      </button>
      <span className="text-xs text-gray-400">
        Anyone can open it — no sign-in, no app needed.
      </span>
    </div>
  );
}
