'use client';

import { useEffect } from 'react';
import './globals.css';

/**
 * The last resort: the root layout itself failed.
 *
 * This replaces the whole document, so it has to render its own <html> and
 * <body> and cannot rely on anything from the layout — no header, no nav, no
 * providers. It imports globals.css directly so the design tokens are still
 * there, but every style below also has a plain fallback in case even that
 * does not load.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('App failed to start:', error);
  }, [error]);

  return (
    <html lang="en-ZA">
      <body style={{ margin: 0, backgroundColor: '#ffffff' }}>
        <div
          style={{
            minHeight: '100dvh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem 1.5rem',
            fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
          }}
        >
          <div style={{ maxWidth: '22rem', textAlign: 'center' }}>
            <h1
              style={{
                fontSize: '1.25rem',
                fontWeight: 800,
                color: '#111827',
                margin: '0 0 0.75rem',
              }}
            >
              The app could not start
            </h1>
            <p
              style={{
                fontSize: '0.875rem',
                lineHeight: 1.6,
                color: '#4b5563',
                margin: '0 0 1.5rem',
              }}
            >
              This is a fault on our side. Close the app and open it again. If it
              still will not start, tell the committee and mention the code below.
            </p>

            <button
              onClick={reset}
              style={{
                width: '100%',
                padding: '0.875rem',
                borderRadius: '0.75rem',
                border: 'none',
                backgroundColor: 'var(--primary, #e8501a)',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '1rem',
                cursor: 'pointer',
              }}
            >
              Try again
            </button>

            {/*
              A full page load, not client-side navigation: the root layout is
              what failed, so the router cannot be trusted to recover.
            */}
            <button
              onClick={() => {
                window.location.href = '/';
              }}
              style={{
                display: 'block',
                width: '100%',
                marginTop: '0.75rem',
                padding: '0.875rem',
                borderRadius: '0.75rem',
                border: '1px solid #e5e7eb',
                backgroundColor: '#ffffff',
                color: '#374151',
                fontWeight: 700,
                fontSize: '0.875rem',
                cursor: 'pointer',
              }}
            >
              Go to the home screen
            </button>

            {error.digest && (
              <p
                style={{
                  marginTop: '1rem',
                  fontSize: '0.75rem',
                  color: '#9ca3af',
                  fontFamily: 'ui-monospace, monospace',
                }}
              >
                Code: {error.digest}
              </p>
            )}
          </div>
        </div>
      </body>
    </html>
  );
}
