'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { storage } from '@/lib/firebase/config';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { createReport } from '@/lib/services/reportService';
import { useAuth } from '@/lib/hooks/useAuth';
import { ReportCategory, isRewardCategory } from '@/lib/types';
import { toast } from 'react-hot-toast';
import AppHeader from '@/components/AppHeader';
import LoadingScreen from '@/components/LoadingScreen';
import LocationPicker, { type LatLng } from '@/components/map/LocationPicker';
import {
  categoryLabel,
  derivedTitle,
  optionsFor,
  type ReportMode,
} from '@/components/report/categories';
import { compressImage, formatBytes } from '@/components/report/compressImage';
import {
  getAuthorityForCategory,
  buildMailtoLink,
  buildDialerLink,
  formatCallerScript,
  ReportSummary,
} from '@/lib/services/municipalityService';
import { slaWindowLabel } from '@/lib/services/slaService';
import { DEFAULT_WARD_NUMBER } from '@/lib/data/wardConfig';
import ShareTicket from '@/components/reports/ShareTicket';

/** A photo the resident picked, after compression. */
interface PickedPhoto {
  file: File;
  previewUrl: string;
  originalBytes: number;
}

export default function ReportPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [mode, setMode] = useState<ReportMode>('fault');
  const [category, setCategory] = useState<ReportCategory>('Pothole');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [point, setPoint] = useState<LatLng | null>(null);
  const [address, setAddress] = useState('');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [preparingPhotos, setPreparingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(true);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<ReportSummary | null>(null);
  const [scriptCopied, setScriptCopied] = useState(false);

  // ── Auth gate ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!loading && !user) router.push('/auth/login');
  }, [user, loading, router]);

  // ── Find the resident once ────────────────────────────────────────────────
  //
  // This used to live in the same effect as the auth gate, with
  // `[user, loading, router]` deps. `useAuth` settles in two steps during boot,
  // so the effect ran twice, geolocation was asked twice, and a resident with
  // location switched off got two identical red toasts stacked over the form.
  // One ref guard, no deps, and a toast id so react-hot-toast collapses
  // duplicates even if something else asks again.
  const askedForLocation = useRef(false);

  const locate = useCallback((announce: boolean) => {
    if (!('geolocation' in navigator)) {
      setLocating(false);
      setLocationNote('This phone will not share its location — tap the map instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPoint({ lat: position.coords.latitude, lng: position.coords.longitude });
        setLocating(false);
        setLocationNote(null);
        if (announce) toast.success('Found you — drag the pin if it is not exact.', { id: 'geo' });
      },
      () => {
        setLocating(false);
        setLocationNote('We could not get your location. Tap the map where the problem is.');
        toast.error('Could not get your location — tap the map instead.', { id: 'geo' });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, []);

  useEffect(() => {
    if (askedForLocation.current) return;
    askedForLocation.current = true;
    locate(false);
  }, [locate]);

  // ── Fall back to the address on their profile ─────────────────────────────
  //
  // Better than an empty box and a demand that the resident type their own
  // street again. They can change it — the pin is what the City works from.
  const prefillDone = useRef(false);
  const [addressFromProfile, setAddressFromProfile] = useState(false);
  useEffect(() => {
    if (prefillDone.current || !user) return;
    const saved = user.physicalAddress?.trim() || user.unitBlock?.trim();
    if (saved) {
      prefillDone.current = true;
      setAddress(saved);
      setAddressFromProfile(true);
    }
  }, [user]);

  // ── Photos ────────────────────────────────────────────────────────────────
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ''; // let the same file be picked again after a removal
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (images.length !== files.length) toast.error('Only photos can be added');
    if (images.length === 0) return;
    if (images.length + photos.length > 5) {
      toast.error('Five photos is the maximum');
      return;
    }

    setPreparingPhotos(true);
    try {
      const prepared: PickedPhoto[] = [];
      for (const image of images) {
        const result = await compressImage(image);
        prepared.push({
          file: result.file,
          previewUrl: URL.createObjectURL(result.file),
          originalBytes: result.originalBytes,
        });
      }
      setPhotos((current) => [...current, ...prepared]);

      const savedBytes = prepared.reduce((sum, p) => sum + (p.originalBytes - p.file.size), 0);
      if (savedBytes > 256 * 1024) {
        toast.success(`Photos made smaller — ${formatBytes(savedBytes)} less to upload`, {
          id: 'photo-shrink',
        });
      }
    } finally {
      setPreparingPhotos(false);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((current) => {
      const target = current[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return current.filter((_, i) => i !== index);
    });
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const titleRequired = photos.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      toast.error('You must be signed in');
      return;
    }
    if (!point) {
      toast.error('Tap the map to show us where it is', { id: 'need-pin' });
      return;
    }
    if (titleRequired && !title.trim()) {
      toast.error('Add a photo, or type a short title');
      return;
    }

    setSubmitting(true);
    try {
      const photoUrls: string[] = [];
      for (const photo of photos) {
        const photoRef = ref(storage, `reports/${user.uid}/${Date.now()}_${photo.file.name}`);
        await uploadBytes(photoRef, photo.file);
        photoUrls.push(await getDownloadURL(photoRef));
      }

      const finalAddress = address.trim() || `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
      const finalTitle = title.trim() || derivedTitle(category, address.trim() || undefined);

      const reportId = await createReport(user.uid, {
        category,
        title: finalTitle,
        description: description.trim(),
        location: { lat: point.lat, lng: point.lng, address: finalAddress },
        photos: photoUrls,
        status: 'submitted',
        points: 0,
      });

      setSubmittedReport({
        id: reportId,
        title: finalTitle,
        description: description.trim(),
        category,
        location: { lat: point.lat, lng: point.lng, address: finalAddress },
        photos: photoUrls,
        createdAt: Date.now(),
        reporterName: user.name,
        reporterBlock: user.unitBlock,
        // The cell goes in so the shared ticket carries it. Without this the
        // ticket read "Cell: Not supplied" while the number sat in the
        // resident's own profile — exactly the blank field the City used to
        // email us back about.
        reporterCell: user.cell ?? user.phone,
        wardNumber: DEFAULT_WARD_NUMBER,
      });
      toast.success('Logged. You can follow it from here on.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save your report');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen />;
  if (!user) return null;

  // ── Success screen shown after submission ─────────────────────────────────
  if (submittedReport) {
    const authority = getAuthorityForCategory(submittedReport.category);
    const isReward = isRewardCategory(submittedReport.category);

    const copyScript = () => {
      navigator.clipboard.writeText(formatCallerScript(submittedReport));
      setScriptCopied(true);
      setTimeout(() => setScriptCopied(false), 2500);
      toast.success('Script copied');
    };

    return (
      <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
        <AppHeader title="Report logged" />

        <main className="max-w-lg lg:max-w-4xl mx-auto px-4 lg:px-8 py-6 space-y-4">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 text-center">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl"
              style={{ backgroundColor: 'var(--primary-bg)' }}
            >
              ✅
            </div>
            <h2 className="text-xl font-extrabold text-gray-900 mb-1">Logged</h2>
            <p className="text-gray-500 text-sm leading-relaxed">
              Your {categoryLabel(submittedReport.category).toLowerCase()} is saved. The committee
              checks it, sends it to {authority.shortName} and you will see every step — with dates —
              on your report&apos;s own page.
            </p>
            {!isReward && (
              <p className="text-xs text-gray-400 mt-2">
                {authority.shortName} is supposed to deal with this kind of fault within{' '}
                {slaWindowLabel(submittedReport.category)}. If they don&apos;t, the app chases them
                and then hands it to the ward councillor.
              </p>
            )}
          </div>

          <Link
            href={`/reports/${submittedReport.id}`}
            className="block w-full text-center text-white font-bold py-4 rounded-2xl text-base shadow-sm"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            Follow this report →
          </Link>

          {/* Share it yourself — the street group, the complex manager, the
              call centre. Faults only: a reward submission is not a ticket
              anybody needs to chase. */}
          {!isReward && (
            <div className="shadow-sm border border-gray-100 rounded-2xl overflow-hidden">
              <ShareTicket report={submittedReport} heading="Send it on yourself" />
            </div>
          )}

          {/* Reward submissions: no municipality step — just a thank-you */}
          {isReward && (
            <div className="bg-green-50 rounded-2xl border border-green-100 p-4 text-center">
              <p className="text-sm text-green-700 leading-relaxed">
                🌟 Thank you for looking after the suburb. Once the committee approves your
                contribution you earn points and climb the leaderboard.
              </p>
            </div>
          )}

          {/* Municipality next step (faults only) */}
          {!isReward && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
              <div
                className="px-4 py-3 flex items-center gap-3"
                style={{ backgroundColor: authority.color + '22' }}
              >
                <span className="text-2xl">{authority.icon}</span>
                <div>
                  <p className="font-extrabold text-gray-900 text-sm">Want faster action?</p>
                  <p className="text-xs text-gray-500">Contact {authority.shortName} yourself too</p>
                </div>
              </div>

              <div className="p-4 space-y-3">
                {authority.method === 'dialer' && (
                  <>
                    <div className="bg-gray-50 rounded-xl p-3">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                          What to say
                        </p>
                        <button
                          onClick={copyScript}
                          className="text-xs font-bold"
                          style={{ color: 'var(--primary)' }}
                        >
                          {scriptCopied ? '✓ Copied' : 'Copy'}
                        </button>
                      </div>
                      <p className="text-xs text-gray-700 leading-relaxed font-mono whitespace-pre-wrap">
                        {formatCallerScript(submittedReport)}
                      </p>
                    </div>

                    {authority.portalUrl && (
                      <a
                        href={authority.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block w-full text-center border-2 font-bold py-3 rounded-xl text-sm"
                        style={{ borderColor: authority.color, color: authority.color }}
                      >
                        {authority.portalLabel ?? `Open ${authority.shortName} Portal`} ↗
                      </a>
                    )}

                    <a
                      href={buildDialerLink(authority)}
                      className="block w-full text-center text-white font-bold py-3.5 rounded-xl text-sm"
                      style={{ backgroundColor: authority.color }}
                    >
                      📞 Call {authority.shortName} — {authority.phoneAlt ?? authority.phone}
                    </a>
                  </>
                )}

                {authority.method === 'email' && (
                  <>
                    <p className="text-xs text-gray-500 leading-relaxed">{authority.methodNote}</p>
                    <a
                      href={buildMailtoLink(submittedReport, authority)}
                      className="block w-full text-center text-white font-bold py-3.5 rounded-xl text-sm"
                      style={{ backgroundColor: authority.color }}
                    >
                      📧 Email {authority.shortName}
                    </a>
                    {authority.portalUrl && (
                      <a
                        href={authority.portalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block w-full text-center border border-gray-200 font-semibold py-2.5 rounded-xl text-sm text-gray-600"
                      >
                        {authority.portalLabel ?? 'Open Self-Service Portal'} ↗
                      </a>
                    )}
                    <p className="text-xs text-gray-400 text-center">
                      {authority.email}
                      {authority.phoneAlt && ` · ${authority.phoneAlt}`}
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          <button
            onClick={() => router.push('/')}
            className="w-full border border-gray-200 bg-white text-gray-700 font-bold py-3.5 rounded-2xl text-sm"
          >
            Done — go home
          </button>
        </main>
      </div>
    );
  }

  const inputClass =
    'w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none text-sm';
  const focusStyle = (
    e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    e.target.style.borderColor = 'var(--primary)';
    e.target.style.boxShadow = '0 0 0 2px #e8501a22';
  };
  const blurStyle = (
    e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    e.target.style.borderColor = '#e5e7eb';
    e.target.style.boxShadow = 'none';
  };

  const options = optionsFor(mode);
  const selected = options.find((o) => o.value === category);

  const switchMode = (next: ReportMode) => {
    setMode(next);
    setCategory(optionsFor(next)[0].value);
  };

  return (
    <div className="min-h-dvh pb-24 lg:pb-8" style={{ backgroundColor: 'var(--background)' }}>
      <AppHeader title="Report an issue" showBack backHref="/" />

      <main className="max-w-lg lg:max-w-4xl mx-auto px-4 lg:px-8 py-4">
        {/* What kind of thing is this? */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          {(
            [
              { value: 'fault' as ReportMode, label: 'Something is broken', icon: '⚠️' },
              { value: 'reward' as ReportMode, label: 'I tidied something up', icon: '🌱' },
            ]
          ).map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => switchMode(m.value)}
              className="rounded-xl border-2 px-3 py-3 text-left"
              style={{
                backgroundColor: mode === m.value ? 'var(--primary-bg)' : 'white',
                borderColor: mode === m.value ? 'var(--primary)' : '#e5e7eb',
              }}
            >
              <span className="text-lg">{m.icon}</span>
              <p
                className="text-xs font-bold leading-tight mt-1"
                style={{ color: mode === m.value ? 'var(--primary)' : '#6b7280' }}
              >
                {m.label}
              </p>
            </button>
          ))}
        </div>

        {/* Category picker */}
        <div className="mb-4">
          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
            {mode === 'fault' ? 'What is the problem?' : 'What did you do?'}
          </label>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {options.map((cat) => (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategory(cat.value)}
                className="flex flex-col items-center gap-1 p-2 rounded-xl border-2 transition-all text-center"
                style={{
                  backgroundColor: category === cat.value ? 'var(--primary-bg)' : 'white',
                  borderColor: category === cat.value ? 'var(--primary)' : '#e5e7eb',
                }}
              >
                <span className="text-xl">{cat.icon}</span>
                <span
                  className="text-xs font-semibold leading-tight"
                  style={{ color: category === cat.value ? 'var(--primary)' : '#6b7280' }}
                >
                  {cat.label}
                </span>
              </button>
            ))}
          </div>

          {selected?.help && (
            <p className="text-xs text-gray-400 mt-2 leading-snug">{selected.help}</p>
          )}

          {mode === 'fault' && (
            <p className="text-xs text-gray-400 mt-1 leading-snug">
              {getAuthorityForCategory(category).shortName} handles this, and is supposed to deal
              with it within {slaWindowLabel(category)}.
            </p>
          )}

          {mode === 'reward' && (
            <div className="mt-2 p-3 rounded-xl bg-green-50 border border-green-100">
              <p className="text-xs text-green-700 leading-snug">
                🌟 <strong>Community reward:</strong> add a photo of the pavement you cleared, the
                pole you cleaned up or the garden you planted. The committee approves it and awards
                your points.
              </p>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Where ─ first, because it is the thing that matters most */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-gray-900">Where is it?</h2>
              {locating ? (
                <span className="text-xs text-gray-400 flex items-center gap-1">
                  <svg
                    className="animate-spin w-3 h-3"
                    style={{ color: 'var(--primary)' }}
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  Finding you…
                </span>
              ) : point ? (
                <span className="text-xs text-green-600 font-medium">✓ Pin placed</span>
              ) : null}
            </div>

            <LocationPicker
              value={point}
              onChange={setPoint}
              onLocateRequest={() => locate(true)}
              disabled={submitting}
              hint="Tap where the problem is"
            />

            {locationNote && <p className="text-xs text-gray-500 leading-snug">{locationNote}</p>}
            {point && (
              <p className="text-[11px] text-gray-400">
                Pin at {point.lat.toFixed(5)}, {point.lng.toFixed(5)} — drag it if it is not exact.
              </p>
            )}

            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                Street <span className="text-gray-300 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className={inputClass}
                onFocus={focusStyle}
                onBlur={blurStyle}
                placeholder="e.g. corner of Sundowner Ave and Poplar"
              />
              {addressFromProfile && (
                <p className="text-[11px] text-gray-400 mt-1">
                  Filled in from your profile — change it if the problem is somewhere else.
                </p>
              )}
            </div>
          </div>

          {/* Photos ─ second, because it is one tap and it is the evidence */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-gray-900">Photo</h2>
              <span
                className="text-xs font-bold px-2 py-1 rounded-full"
                style={{ backgroundColor: 'var(--primary-bg)', color: 'var(--primary)' }}
              >
                +5 bonus pts
              </span>
            </div>

            <label
              htmlFor="photo-upload"
              className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl p-6 cursor-pointer transition-colors ${
                photos.length >= 5
                  ? 'opacity-50 cursor-not-allowed border-gray-200'
                  : 'border-gray-200 hover:border-orange-300'
              }`}
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={{ backgroundColor: 'var(--primary-bg)' }}
              >
                <svg
                  className="w-5 h-5"
                  style={{ color: 'var(--primary)' }}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </div>
              <span className="text-sm font-semibold text-gray-600">
                {preparingPhotos
                  ? 'Getting the photo ready…'
                  : photos.length >= 5
                    ? 'Five photos is the maximum'
                    : 'Tap to add a photo'}
              </span>
              <span className="text-xs text-gray-400">
                {photos.length}/5 · photos are made smaller before upload to save your data
              </span>
              <input
                id="photo-upload"
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotoUpload}
                disabled={photos.length >= 5 || preparingPhotos}
                className="hidden"
              />
            </label>

            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2 mt-3">
                {photos.map((photo, index) => (
                  <div key={photo.previewUrl} className="relative aspect-square">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt={`Photo ${index + 1}`}
                      className="w-full h-full object-cover rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(index)}
                      className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center text-xs font-bold shadow"
                      aria-label={`Remove photo ${index + 1}`}
                    >
                      ×
                    </button>
                    <span className="absolute bottom-1 left-1 text-[10px] bg-black/60 text-white rounded px-1">
                      {formatBytes(photo.file.size)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Words ─ last, and mostly optional */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-4">
            <h2 className="font-bold text-gray-900">Anything to add?</h2>

            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                Title{' '}
                <span className="text-gray-300 font-normal">
                  {titleRequired ? '(needed if there is no photo)' : '(optional)'}
                </span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputClass}
                onFocus={focusStyle}
                onBlur={blurStyle}
                placeholder={derivedTitle(category, address.trim() || undefined)}
                maxLength={100}
              />
              <p className="text-[11px] text-gray-400 mt-1">
                {title.trim()
                  ? `${title.length}/100`
                  : `Left blank, we will call it “${derivedTitle(category, address.trim() || undefined)}”.`}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
                Description <span className="text-gray-300 font-normal">(optional)</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none text-sm resize-none"
                onFocus={focusStyle}
                onBlur={blurStyle}
                placeholder="How big is it? How long has it been like this? Anything the City should know."
                rows={3}
                maxLength={500}
              />
              <p className="text-xs text-gray-400 mt-1 text-right">{description.length}/500</p>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || preparingPhotos}
            className="w-full text-white font-bold py-4 rounded-xl transition-opacity text-base shadow-md disabled:opacity-60"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Saving…
              </span>
            ) : (
              'Log it'
            )}
          </button>
        </form>
      </main>
    </div>
  );
}
