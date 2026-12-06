import Link from 'next/link';

/**
 * A page that is not there.
 *
 * Reached from a stale WhatsApp link, a mistyped address, or a feature that has
 * moved. Says so in those words and offers the two things people actually came
 * to do.
 */
export default function NotFound() {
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
              d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-gray-900">
            This page is not here
          </h1>
          <p className="text-sm text-gray-600 leading-relaxed">
            The link may be old, or the address may have a typo in it. Nothing is
            broken — this page simply does not exist.
          </p>
        </div>

        <Link
          href="/"
          className="block w-full text-white font-bold py-3.5 rounded-xl text-base shadow-sm"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          Go to the home screen
        </Link>

        <Link
          href="/report"
          className="block w-full border border-gray-200 font-bold py-3.5 rounded-xl text-sm text-gray-700"
        >
          Report a fault
        </Link>
      </div>
    </div>
  );
}
