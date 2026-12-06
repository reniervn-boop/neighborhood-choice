'use client';

import { useEffect } from 'react';
import Link from 'next/link';

/**
 * What a resident sees when a screen throws.
 *
 * Before this there was no error boundary anywhere in the app: a single bad
 * Firestore document or a failed fetch took the whole screen to a blank page
 * with the React error overlay in development and nothing at all in
 * production.
 *
 * The copy is deliberately plain. "An unexpected error occurred" tells a
 * diesel mechanic on a cracked phone nothing he can act on. "Try again" and
 * "go home" are things he can act on.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // No error-reporting service is wired up yet, so the console is the record.
    console.error('Screen failed:', error);
  }, [error]);

  return (
    <div className="min-h-dvh flex items-center justify-center px-6 py-10 bg-white">
      <div className="w-full max-w-sm text-center space-y-5">
        <div
          className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center"
          style={{ backgroundColor: 'var(--primary-bg, #fdece6)' }}
        >
          <svg
            className="w-8 h-8"
            style={{ color: 'var(--primary)' }}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
            />
          </svg>
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-gray-900">This screen did not load</h1>
          <p className="text-sm text-gray-600 leading-relaxed">
            Something went wrong on our side, not yours. Nothing you did was lost.
            Try loading it again — if it keeps happening, tell the committee and
            mention the code below.
          </p>
        </div>

        <button
          onClick={reset}
          className="w-full text-white font-bold py-3.5 rounded-xl text-base shadow-sm"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          Try again
        </button>

        <Link
          href="/"
          className="block w-full border border-gray-200 font-bold py-3.5 rounded-xl text-sm text-gray-700"
        >
          Go to the home screen
        </Link>

        {error.digest && (
          <p className="text-xs text-gray-400 font-mono pt-2">Code: {error.digest}</p>
        )}
      </div>
    </div>
  );
}
