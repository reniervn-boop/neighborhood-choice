/**
 * The route-level loading state.
 *
 * Deliberately quiet: a spinner and four words. This shows for a fraction of a
 * second on a good connection and several seconds on mobile data in a Joburg
 * tunnel, so it must look calm in both cases — no progress bar that lies, no
 * "almost there".
 *
 * Note for A4: components/LoadingScreen.tsx is the richer in-page version with
 * a message prop. This file exists because Next.js needs a server-rendered
 * fallback at the route boundary.
 */
export default function Loading() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-white">
      <svg
        className="animate-spin w-8 h-8"
        style={{ color: 'var(--primary)' }}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle
          className="opacity-20"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="3"
        />
        <path
          className="opacity-90"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V1C5.925 1 1 5.925 1 12h3z"
        />
      </svg>
      <p className="text-sm text-gray-500">Loading…</p>
      <span className="sr-only" role="status">
        Loading the page
      </span>
    </div>
  );
}
