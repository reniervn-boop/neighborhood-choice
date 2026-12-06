'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/lib/hooks/useAuth';
import { usePetitions } from '@/lib/hooks/usePetitions';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import {
  WARD,
  WARD_LABEL,
  hasCouncillorContact,
  hasNamedCouncillor,
  wardConfigGaps,
} from '@/lib/data/wardConfig';
import { createPetition, deletePetition } from '@/lib/services/petitionService';
import { fetchPublishedStats } from '@/app/scoreboard/_lib/publish';
import type { ScoreboardStats } from '@/lib/types/reports';

export default function WardPage() {
  const router = useRouter();
  const { user, loading, isCommittee } = useAuth();
  const { activePetitions, loading: petitionsLoading } = usePetitions();

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', url: '' });
  const [saving, setSaving] = useState(false);

  // The suburb's headline numbers, read from the same published document the
  // public Scoreboard reads. Null means nobody has published them yet, which
  // this page says out loud rather than showing zeros.
  const [stats, setStats] = useState<ScoreboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchPublishedStats()
      .then((published) => {
        if (!cancelled) setStats(published);
      })
      .catch(() => {
        if (!cancelled) setStats(null);
      })
      .finally(() => {
        if (!cancelled) setStatsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loading && !user) router.push('/auth/login');
  }, [loading, user, router]);

  if (loading) return <LoadingScreen message="Loading ward…" />;
  if (!user) return null;

  const c = WARD.councillor;
  const hasContact = hasCouncillorContact();
  const gaps = wardConfigGaps();

  const submitPetition = async () => {
    if (!form.title.trim() || !form.url.trim()) {
      toast.error('Title and link are required');
      return;
    }
    setSaving(true);
    const res = await createPetition({
      title: form.title,
      description: form.description,
      url: form.url,
      createdBy: user.uid,
      createdByName: user.name,
    });
    setSaving(false);
    if ('error' in res) {
      toast.error(res.error);
      return;
    }
    toast.success('Petition added');
    setForm({ title: '', description: '', url: '' });
    setShowForm(false);
  };

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title={WARD_LABEL} showBack backHref="/" />

      <div className="max-w-lg lg:max-w-4xl mx-auto px-4 lg:px-8 py-5 space-y-6">
        {/* ── What the City has actually done ────────────────── */}
        <section>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            What the City has done for this ward
          </h2>

          {statsLoading ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <p className="text-sm text-gray-400">Loading the numbers…</p>
            </div>
          ) : !stats || stats.sampleSize === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <p className="text-sm font-semibold text-gray-700">No figures yet</p>
              <p className="text-xs text-gray-400 mt-1 leading-snug">
                {stats
                  ? 'No faults have been logged in the app yet, so there is nothing to count. Nothing on this page is made up — the numbers appear as soon as there are reports.'
                  : 'The suburb figures have not been published yet. They appear here once the committee has worked through the first reports.'}
              </p>
              <Link
                href="/report"
                className="inline-block mt-3 text-xs font-bold underline"
                style={{ color: 'var(--primary)' }}
              >
                Log a fault
              </Link>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-xl font-extrabold text-gray-900 leading-none">
                    {stats.totals.logged}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-1 leading-tight">faults logged</p>
                </div>
                <div>
                  <p className="text-xl font-extrabold leading-none" style={{ color: '#047857' }}>
                    {stats.totals.resolved}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-1 leading-tight">confirmed fixed</p>
                </div>
                <div>
                  <p
                    className="text-xl font-extrabold leading-none"
                    style={{ color: stats.totals.escalated > 0 ? '#9F1239' : '#111827' }}
                  >
                    {stats.totals.escalated}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-1 leading-tight">
                    chased to the councillor
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-gray-400 mt-3 leading-snug">
                {stats.medianDaysToResolve === null
                  ? stats.resolvedSample === 0
                    ? 'Nothing has been confirmed fixed yet, so there is no typical repair time to show.'
                    : `Only ${stats.resolvedSample} faults have been fixed — too few to quote a typical repair time.`
                  : `Typical time to fix: ${stats.medianDaysToResolve} days (middle value of ${stats.resolvedSample} fixed).`}{' '}
                {stats.totals.openAndOverdue > 0 && (
                  <>
                    {stats.totals.openAndOverdue} open fault
                    {stats.totals.openAndOverdue === 1 ? ' is' : 's are'} already past the time the
                    City is supposed to take.
                  </>
                )}
              </p>

              <Link
                href="/scoreboard"
                className="inline-block mt-2 text-xs font-bold underline"
                style={{ color: 'var(--primary)' }}
              >
                See the full public Scoreboard →
              </Link>
            </div>
          )}
        </section>

        {/* ── Councillor ──────────────────────────────────────── */}
        <section>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            Ward Councillor
          </h2>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <div className="flex items-center gap-3 mb-3">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl flex-shrink-0"
                style={{ backgroundColor: 'var(--primary-bg)' }}
              >
                🏛️
              </div>
              <div className="min-w-0">
                <p className="font-extrabold text-gray-900">
                  {hasNamedCouncillor() ? c.name : `${WARD_LABEL} Councillor`}
                </p>
                <p className="text-xs text-gray-400">
                  {WARD_LABEL} · {WARD.suburb}
                  {c.party ? ` · ${c.party}` : ''}
                </p>
              </div>
            </div>

            {hasContact ? (
              <div className="space-y-2">
                {c.phone && (
                  <a
                    href={`tel:${c.phone.replace(/\s/g, '')}`}
                    className="flex items-center gap-2 text-sm text-gray-700"
                  >
                    <span>📞</span> {c.phone}
                  </a>
                )}
                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="flex items-center gap-2 text-sm text-gray-700 break-all"
                  >
                    <span>✉️</span> {c.email}
                  </a>
                )}
                {c.whatsApp && (
                  <a
                    href={`https://wa.me/${c.whatsApp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-sm text-green-700"
                  >
                    <span>💬</span> WhatsApp the councillor
                  </a>
                )}
                {c.officeHours && <p className="text-xs text-gray-500 pt-1">{c.officeHours}</p>}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-3">
                <p className="text-xs text-gray-500 leading-snug">
                  We have not published contact details for the councillor yet. Rather than show a
                  number we are not sure of, this space stays empty until the committee confirms
                  it. In the meantime you can look the ward up on the{' '}
                  <a
                    href={WARD.iecUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline"
                  >
                    IEC website
                  </a>
                  .
                </p>
              </div>
            )}

            {!WARD.councillor.email?.trim() && (
              <p className="text-[11px] text-gray-400 mt-2 leading-snug">
                ⓘ Faults the City runs out of time on are flagged for the councillor, but the app
                cannot email them automatically until that address is captured.
              </p>
            )}
          </div>

          {/* Committee view: the blanks, as a to-do list */}
          {isCommittee && gaps.length > 0 && (
            <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs font-bold text-amber-900">Committee: still to fill in</p>
              <ul className="list-disc list-inside text-[11px] text-amber-800 mt-1 space-y-0.5">
                {gaps.map((gap) => (
                  <li key={gap}>{gap}</li>
                ))}
              </ul>
              <p className="text-[11px] text-amber-700 mt-1.5">
                These live in <code>lib/data/wardConfig.ts</code> — until they are filled in, each
                one shows an honest blank to residents.
              </p>
            </div>
          )}
        </section>

        {/* ── Petitions ───────────────────────────────────────── */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Petitions</h2>
            {isCommittee && (
              <button
                onClick={() => setShowForm((s) => !s)}
                className="text-xs font-bold px-2.5 py-1 rounded-full text-white"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {showForm ? 'Cancel' : '+ Add'}
              </button>
            )}
          </div>

          {showForm && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-3 space-y-3">
              <input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Petition title"
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none"
              />
              <input
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Short description (optional)"
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none"
              />
              <input
                value={form.url}
                onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                placeholder="Petition link (https://…)"
                className="w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none"
              />
              <button
                onClick={submitPetition}
                disabled={saving}
                className="w-full py-2.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {saving ? 'Saving…' : 'Publish petition'}
              </button>
            </div>
          )}

          {petitionsLoading ? (
            <p className="text-center py-6 text-gray-400 text-sm">Loading…</p>
          ) : activePetitions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 text-center">
              <div className="text-3xl mb-2">📋</div>
              <p className="text-sm font-semibold text-gray-700">
                Nothing to sign at the moment
              </p>
              <p className="text-xs text-gray-400 mt-1 leading-snug">
                When the committee runs a petition it appears here with the link.
                {isCommittee ? ' Add one with the button above.' : ''}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {activePetitions.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 flex items-center gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-gray-900 text-sm hover:underline"
                    >
                      {p.title}
                    </a>
                    {p.description && (
                      <p className="text-xs text-gray-400 mt-0.5">{p.description}</p>
                    )}
                  </div>
                  {isCommittee && (
                    <button
                      onClick={async () => {
                        await deletePetition(p.id);
                        toast.success('Removed');
                      }}
                      className="text-xs px-2 py-1 rounded-lg"
                      style={{ color: 'var(--primary)' }}
                    >
                      Delete
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Useful links ────────────────────────────────────── */}
        <section>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            Useful Links
          </h2>
          <div className="space-y-2">
            <Link
              href="/scoreboard"
              className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 shadow-sm border border-gray-100"
            >
              <span className="text-2xl">📊</span>
              <div className="flex-1">
                <p className="font-bold text-gray-900 text-sm">Public Service Scoreboard</p>
                <p className="text-xs text-gray-400">
                  Share it with anyone — no sign-in needed
                </p>
              </div>
              <span className="text-gray-300">→</span>
            </Link>

            <a
              href={WARD.iecUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 shadow-sm border border-gray-100"
            >
              <span className="text-2xl">🗳️</span>
              <div className="flex-1">
                <p className="font-bold text-gray-900 text-sm">IEC Website</p>
                <p className="text-xs text-gray-400">Voter registration &amp; ward lookup</p>
              </div>
              <span className="text-gray-300">↗</span>
            </a>

            {WARD.whatsAppGroupUrl ? (
              <a
                href={WARD.whatsAppGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 shadow-sm border border-gray-100"
              >
                <span className="text-2xl">💬</span>
                <div className="flex-1">
                  <p className="font-bold text-gray-900 text-sm">Community WhatsApp Group</p>
                  <p className="text-xs text-gray-400">Join the ward chat</p>
                </div>
                <span className="text-gray-300">↗</span>
              </a>
            ) : (
              <div className="flex items-center gap-3 bg-white/60 rounded-xl px-4 py-3 border border-dashed border-gray-200">
                <span className="text-2xl opacity-40">💬</span>
                <p className="text-xs text-gray-400 leading-snug">
                  There is no community WhatsApp group link in the app yet.
                  {isCommittee
                    ? ' Add it to wardConfig.ts and it appears here.'
                    : ' Ask a committee member if one exists.'}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
