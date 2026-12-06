'use client';

/**
 * Writing a post.
 *
 * The posting flow is where the one hard rule is enforced, not just published.
 * A resident choosing "something I saw" is shown, before they type a word,
 * what a useful description looks like and that race and nationality are not
 * part of one. If they write one anyway the post does not go, and they are
 * told exactly which words to change.
 *
 * Blocking rather than warning is deliberate. A warning that can be clicked
 * through teaches residents that the rule is decorative.
 */

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { publishPost, MAX_POST_PHOTO, ContentCheck } from '@/lib/services/postService';
import { POST_KIND_INFO, PostKind } from '@/lib/types/community';

interface Props {
  authorId: string;
  authorName: string;
  onPosted: (postId: string) => void;
  onCancel: () => void;
}

export default function PostComposer({ authorId, authorName, onPosted, onCancel }: Props) {
  const [kind, setKind] = useState<PostKind | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [street, setStreet] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pct, setPct] = useState(0);
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState<ContentCheck | null>(null);

  const chosen = POST_KIND_INFO.find((k) => k.kind === kind);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > MAX_POST_PHOTO) {
      toast.error('That photo is over 8 MB. Pick a smaller one.');
      return;
    }
    setFile(f);
  };

  const submit = async () => {
    if (!kind) return;
    setBlocked(null);
    setSaving(true);
    const result = await publishPost({
      authorId,
      fallbackName: authorName,
      kind,
      title,
      body,
      street: street.trim() || undefined,
      photoFile: file,
      onProgress: setPct,
      urgent,
    });
    setSaving(false);

    if ('error' in result) {
      if (result.contentCheck) {
        setBlocked(result.contentCheck);
        // Put the explanation where they are looking, not in a toast they lose.
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        toast.error(result.error);
      }
      return;
    }

    toast.success('Posted. Your neighbours can see it.');
    onPosted(result.id);
  };

  // ── step one: what kind of post ──────────────────────────────────────────
  if (!kind) {
    return (
      <div>
        <h2 className="font-extrabold text-gray-900 mb-1">What do you want to tell the neighbourhood?</h2>
        <p className="text-xs text-gray-400 mb-4 leading-relaxed">
          Five kinds, on purpose. If it is a pothole, a water leak or a streetlight,{' '}
          <Link href="/report" className="font-bold underline" style={{ color: 'var(--primary)' }}>
            report it as a fault
          </Link>{' '}
          instead — that one gets logged with the City and chased.
        </p>

        <div className="space-y-2">
          {POST_KIND_INFO.map((k) => (
            <button
              key={k.kind}
              onClick={() => setKind(k.kind)}
              className="w-full flex items-start gap-3 p-4 rounded-2xl border text-left"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--card)' }}
            >
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                style={{ backgroundColor: `var(${k.accentBgVar})` }}
                aria-hidden
              >
                {k.emoji}
              </span>
              <span className="min-w-0">
                <span className="block font-bold text-sm text-gray-900">{k.label}</span>
                <span className="block text-xs text-gray-500 mt-0.5 leading-relaxed">{k.hint}</span>
              </span>
            </button>
          ))}
        </div>

        <button
          onClick={onCancel}
          className="w-full mt-4 py-3.5 rounded-xl border-2 font-bold text-sm"
          style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-body)' }}
        >
          Cancel
        </button>
      </div>
    );
  }

  // ── step two: write it ───────────────────────────────────────────────────
  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <button
          onClick={() => setKind(null)}
          className="w-8 h-8 rounded-full flex items-center justify-center text-gray-500 bg-gray-100"
          aria-label="Back"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <h2 className="font-extrabold text-gray-900">
          {chosen?.emoji} {chosen?.label}
        </h2>
      </div>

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
            This post cannot go up as written
          </p>
          {blocked.matched && (
            <p className="text-xs text-gray-700 mb-2">
              The problem is the words <strong>&ldquo;{blocked.matched}&rdquo;</strong>.
            </p>
          )}
          <p className="text-xs text-gray-700 leading-relaxed">{blocked.message}</p>
          <Link
            href="/feed/guidelines"
            className="inline-block mt-2 text-xs font-bold underline"
            style={{ color: 'var(--sx-alert-critical)' }}
          >
            Read the rules
          </Link>
        </div>
      )}

      {kind === 'sighting' && (
        <div
          className="rounded-2xl p-4 mb-4"
          style={{ backgroundColor: 'var(--sx-gray-50)', border: '1px solid var(--border-hairline)' }}
        >
          <p className="text-xs font-bold text-gray-900 mb-1">Before you write this one</p>
          <p className="text-xs text-gray-600 leading-relaxed">
            Describe <strong>clothing, build, height, what they carried, which way they went</strong>,
            and the <strong>vehicle and its registration</strong>. Never a person&rsquo;s race or
            nationality — the app will not let the post through, and it would put you and the
            association on the wrong side of the law. No names, no house numbers, no accusations.
          </p>
        </div>
      )}

      <div className="space-y-3">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={90}
          placeholder="A short heading"
          className="w-full px-4 py-3 rounded-xl text-sm outline-none"
          style={{
            backgroundColor: 'var(--sx-gray-50)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-strong)',
          }}
        />

        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          maxLength={2000}
          placeholder={
            kind === 'sighting'
              ? 'What happened, where, and when. Clothing, vehicle, registration, direction.'
              : 'Tell your neighbours what they need to know.'
          }
          className="w-full px-4 py-3 rounded-xl text-sm resize-none outline-none"
          style={{
            backgroundColor: 'var(--sx-gray-50)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-strong)',
          }}
        />
        <p className="text-[11px] text-gray-400 text-right">{body.length} / 2000</p>

        <input
          value={street}
          onChange={(e) => setStreet(e.target.value)}
          maxLength={60}
          placeholder="Which road? (optional — road name only, no house number)"
          className="w-full px-4 py-3 rounded-xl text-sm outline-none"
          style={{
            backgroundColor: 'var(--sx-gray-50)',
            border: '1px solid var(--border-hairline)',
            color: 'var(--text-strong)',
          }}
        />

        {kind === 'sighting' && (
          <label
            className="flex items-start gap-3 p-3 rounded-xl cursor-pointer"
            style={{ backgroundColor: 'var(--sx-alert-warning-bg)' }}
          >
            <input
              type="checkbox"
              checked={urgent}
              onChange={(e) => setUrgent(e.target.checked)}
              className="mt-0.5 w-4 h-4 shrink-0"
            />
            <span className="text-xs leading-relaxed" style={{ color: 'var(--sx-alert-warning)' }}>
              <strong>This is happening right now.</strong> Puts the post at the top of the feed
              for 12 hours, then it drops back into place. Please only use it when it is true.
            </span>
          </label>
        )}

        {file && (
          <p className="text-xs text-gray-500">
            {file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)
          </p>
        )}
        {saving && pct > 0 && pct < 100 && (
          <p className="text-xs text-gray-500">Uploading photo {pct}%…</p>
        )}
        <input type="file" accept="image/*" onChange={handleFile} className="hidden" id="post-photo" />
        <label
          htmlFor="post-photo"
          className="flex items-center justify-center gap-2 w-full py-3 rounded-xl border-2 border-dashed text-sm font-semibold cursor-pointer"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--sx-gray-50)',
            color: 'var(--text-muted)',
          }}
        >
          {file ? 'Change photo' : 'Add a photo (optional, max 8 MB)'}
        </label>

        <p className="text-[11px] text-gray-400 leading-relaxed">
          Your name shows on the post. Anyone can report it, and the committee can take it down.{' '}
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
            disabled={saving}
            className="flex-1 py-3.5 rounded-xl text-white font-bold text-sm disabled:opacity-50"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {saving ? 'Posting…' : 'Post it'}
          </button>
        </div>
      </div>
    </div>
  );
}
