'use client';

import { useEffect, useState } from 'react';
import { getAdminActions } from '@/lib/services/userService';
import type { AdminAction, AdminActionType } from '@/lib/types/auth';

/**
 * The committee's record of who changed whose permissions.
 *
 * `adminActions` is append-only in the security rules — nothing in the app can
 * edit or delete an entry — so this is a permanent record, and the people it
 * holds accountable are the people reading it. Say so on the screen.
 */

const LABELS: Record<AdminActionType, string> = {
  role_change: 'Changed a role',
  membership_status_change: 'Changed membership status',
  portfolio_change: 'Changed a portfolio',
  board_membership_change: 'Changed board membership',
  resident_verified: 'Verified a resident',
};

const ICONS: Record<AdminActionType, string> = {
  role_change: '🔑',
  membership_status_change: '💳',
  portfolio_change: '🧰',
  board_membership_change: '🏛',
  resident_verified: '✅',
};

function when(ms: number): string {
  if (!ms || Number.isNaN(ms)) return 'Date unknown';
  return new Date(ms).toLocaleString('en-ZA', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export default function AuditLogViewer() {
  const [entries, setEntries] = useState<AdminAction[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await getAdminActions(200);
        if (!cancelled) setEntries(rows);
      } catch (err) {
        console.error('[audit] could not load the log', err);
        if (!cancelled) {
          setError('Could not load the log. You need a committee or admin role to read it.');
          setEntries([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div>
      <h2 className="font-extrabold text-gray-900 mb-1">Audit log</h2>
      <p className="text-xs text-gray-500 leading-snug mb-4">
        Every change to a resident&apos;s role, membership status, portfolio or verification,
        newest first. Entries can never be edited or deleted — not by the committee,
        not by an admin, not from anywhere in this app.
      </p>

      {entries === null && (
        <p className="text-sm text-gray-400 py-8 text-center">Loading the log…</p>
      )}

      {error && (
        <div
          className="rounded-xl border-2 p-3 mb-4 text-xs leading-snug"
          style={{ borderColor: '#f59e0b', backgroundColor: '#fffbeb', color: '#92400e' }}
        >
          {error}
        </div>
      )}

      {entries !== null && entries.length === 0 && !error && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 text-center">
          <p className="font-bold text-gray-900 text-sm mb-1">Nothing recorded yet</p>
          <p className="text-xs text-gray-500 leading-snug">
            The log starts from the moment this version went live. Changes made before
            that were never recorded, so this being empty does not mean nothing happened.
          </p>
        </div>
      )}

      {entries !== null && entries.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
          {entries.map((e, i) => (
            <div key={e.id ?? `${e.createdAt}-${i}`} className="flex gap-3 px-4 py-3">
              <span className="text-lg flex-shrink-0 leading-none pt-0.5" aria-hidden="true">
                {ICONS[e.action] ?? '•'}
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-gray-900 text-sm">
                  {LABELS[e.action] ?? e.action}
                </p>
                <p className="text-xs text-gray-600 leading-snug">
                  {e.actorName ?? 'A staff member'} changed{' '}
                  <span className="font-semibold">{e.targetName ?? 'a resident'}</span>
                  {e.before || e.after ? (
                    <>
                      {' '}from <span className="font-mono">{e.before || '—'}</span> to{' '}
                      <span className="font-mono">{e.after || '—'}</span>
                    </>
                  ) : null}
                </p>
                {e.note && (
                  <p className="text-xs text-gray-400 leading-snug mt-0.5">{e.note}</p>
                )}
                <p className="text-xs text-gray-400 mt-1">{when(e.createdAt)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
