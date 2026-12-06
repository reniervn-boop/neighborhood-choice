'use client';

import { useState, useEffect } from 'react';
import { createUserWithEmailAndPassword, sendEmailVerification } from 'firebase/auth';
import { auth } from '@/lib/firebase/config';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { createUser } from '@/lib/services/userService';
import { useAuth } from '@/lib/hooks/useAuth';
import { toast } from 'react-hot-toast';

export default function SignupPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [popiaConsent, setPopiaConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  /**
   * Set once the account exists and the verification email has been sent.
   * Signing up also signs you in, so without this the redirect below would
   * whisk the resident to the home screen and they would never learn that an
   * email is waiting for them.
   */
  const [createdFor, setCreatedFor] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);
  const [resending, setResending] = useState(false);
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated && !createdFor) router.push('/');
  }, [isAuthenticated, createdFor, router]);

  if (isAuthenticated && !createdFor) return null;

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    if (!popiaConsent) {
      toast.error('Please tick the box to say how we may use your details.');
      return;
    }

    setLoading(true);

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);

      // Send the verification email before anything else can fail. If the
      // profile write is rejected we still want them able to confirm the
      // address they just gave us.
      let sent = false;
      try {
        await sendEmailVerification(userCredential.user);
        sent = true;
      } catch (mailError) {
        console.warn('Verification email could not be sent:', mailError);
      }

      try {
        await createUser(userCredential.user.uid, {
          email,
          name,
          // Both fields carry the street address: `streetAddress` is the real
          // one going forward, `unitBlock` keeps older screens working until
          // they are migrated.
          streetAddress: streetAddress.trim(),
          unitBlock: streetAddress.trim(),
          // Verification means the committee has confirmed this person lives
          // in Sundowner Ext 7. It is not something a signup form can grant
          // itself, invite code or no invite code.
          verified: false,
          points: 0,
          badges: [],
          notificationPrefs: {
            realTime: true,
            weeklyDigest: true,
          },
          role: 'resident',
          membershipStatus: 'non-paying',
          canVote: false,
          canStandForOffice: false,
          popiaConsentAt: Date.now(),
          ...(inviteCode.trim() ? { inviteCode: inviteCode.trim() } : {}),
        });
      } catch (dbError) {
        console.warn('Profile creation delayed:', dbError);
        // Profile will be created on first login if the Firestore write failed
      }

      setCreatedFor(email);
      setVerificationSent(sent);
    } catch (error: unknown) {
      const code = (error as { code?: string }).code;
      console.error('Signup error:', error);
      if (code === 'auth/email-already-in-use') {
        toast.error(
          (t) => (
            <span>
              An account with this email already exists.{' '}
              <a
                href="/auth/login"
                onClick={() => toast.dismiss(t.id)}
                style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
              >
                Sign in
              </a>{' '}
              or{' '}
              <a
                href="/auth/forgot-password"
                onClick={() => toast.dismiss(t.id)}
                style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'underline' }}
              >
                reset your password
              </a>
              .
            </span>
          ),
          { duration: 8000 }
        );
      } else if (code === 'auth/weak-password') {
        toast.error('Password must be at least 6 characters.');
      } else {
        toast.error('Signup failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!auth.currentUser) {
      toast.error('Please sign in first, then ask for a new link.');
      return;
    }
    setResending(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
      toast.success('Sent. Have a look in your inbox.');
    } catch (err) {
      console.warn('Resend failed:', err);
      toast.error('Could not send it just now. Try again in a minute.');
    } finally {
      setResending(false);
    }
  };

  const inputClass = "w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none text-base";
  const onFocusStyle = (e: React.FocusEvent<HTMLInputElement>) => {
    e.target.style.borderColor = 'var(--primary)';
    e.target.style.boxShadow = '0 0 0 2px #e8501a33';
  };
  const onBlurStyle = (e: React.FocusEvent<HTMLInputElement>) => {
    e.target.style.borderColor = '#e5e7eb';
    e.target.style.boxShadow = 'none';
  };

  // ─── Account made: tell them exactly what happened and what is next ───────
  if (createdFor) {
    return (
      <div className="min-h-dvh flex flex-col" style={{ backgroundColor: 'var(--primary)' }}>
        <div className="px-6 pt-10 pb-6 text-white">
          <div className="flex justify-center mb-4">
            <div className="bg-white rounded-2xl px-5 py-3 shadow-lg shadow-black/20">
              <img src="/sx7ra-logo.svg" alt="SX7RA" className="w-44 h-auto" draggable={false} />
            </div>
          </div>
          <h1 className="text-2xl font-extrabold">Your account is made</h1>
        </div>

        <div className="bg-white rounded-t-3xl px-6 pt-7 pb-12 shadow-xl flex-1 space-y-5">
          {verificationSent ? (
            <>
              <h2 className="font-extrabold text-gray-900 text-lg">Check your email</h2>
              <p className="text-gray-600 text-sm leading-relaxed">
                We sent a link to <span className="font-bold text-gray-900">{createdFor}</span>.
                Click it to confirm this is your address. If it is not in your inbox, have a
                look in your spam or junk folder.
              </p>
            </>
          ) : (
            <>
              <h2 className="font-extrabold text-gray-900 text-lg">
                We could not send the email
              </h2>
              <p className="text-gray-600 text-sm leading-relaxed">
                Your account is made and you are signed in, but the confirmation email to{' '}
                <span className="font-bold text-gray-900">{createdFor}</span> did not go out.
                You can try again below.
              </p>
            </>
          )}

          <div className="bg-gray-50 rounded-xl p-4">
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
              What happens next
            </p>
            <p className="text-sm text-gray-600 leading-relaxed">
              You can use the app straight away. A committee member still has to confirm you
              live in Sundowner Ext 7 before you show on the leaderboard or vote at an AGM —
              they do that by hand, so give it a day or two.
            </p>
          </div>

          <button
            onClick={handleResend}
            disabled={resending}
            className="w-full border border-gray-200 font-bold py-3.5 rounded-xl text-sm text-gray-700 disabled:opacity-60"
          >
            {resending ? 'Sending…' : 'Send the link again'}
          </button>

          <button
            onClick={() => router.push('/')}
            className="w-full text-white font-bold py-4 rounded-xl text-base shadow-sm"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            Go to the app
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col" style={{ backgroundColor: 'var(--primary)' }}>
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 pt-6 pb-2">
        <Link
          href="/"
          className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-white"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
      </div>

      <div className="px-6 py-4 text-white">
        {/* Official logo */}
        <div className="flex justify-center mb-4">
          <div className="bg-white rounded-2xl px-5 py-3 shadow-lg shadow-black/20">
            <img src="/sx7ra-logo.svg" alt="SX7RA" className="w-44 h-auto" draggable={false} />
          </div>
        </div>
        <h1 className="text-2xl font-extrabold">Join the Community</h1>
        <p className="text-white/70 text-sm mt-1">Create your account to start making a difference</p>
      </div>

      {/* Form card */}
      <div className="bg-white rounded-t-3xl px-6 pt-6 pb-12 shadow-xl flex-1">
        <form onSubmit={handleSignup} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
                onFocus={onFocusStyle}
                onBlur={onBlurStyle}
                placeholder="Your full name"
                required
              />
            </div>

            <div className="col-span-2">
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Street Address</label>
              <input
                type="text"
                value={streetAddress}
                onChange={(e) => setStreetAddress(e.target.value)}
                className={inputClass}
                onFocus={onFocusStyle}
                onBlur={onBlurStyle}
                placeholder="e.g. 14 Hornbill Street"
                required
              />
              <p className="text-xs text-gray-400 mt-1.5">
                Your house number and street in Sundowner Ext 7.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              onFocus={onFocusStyle}
              onBlur={onBlurStyle}
              placeholder="you@example.com"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">
              Invite Code <span className="text-gray-300 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              className={inputClass}
              onFocus={onFocusStyle}
              onBlur={onBlurStyle}
              placeholder="Enter code if you have one"
            />
            <p className="text-xs text-gray-400 mt-1.5">
              A neighbour&rsquo;s code helps the committee place you faster. It does not
              confirm your address on its own.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} pr-12`}
                onFocus={onFocusStyle}
                onBlur={onBlurStyle}
                placeholder="Min 6 characters"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 p-1"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  {showPassword
                    ? <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                    : <>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </>
                  }
                </svg>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Confirm Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
              onFocus={onFocusStyle}
              onBlur={onBlurStyle}
              placeholder="••••••••"
              required
            />
          </div>

          {/* POPIA consent — required by the Protection of Personal Information Act */}
          <label className="flex items-start gap-3 cursor-pointer bg-gray-50 rounded-xl p-4">
            <input
              type="checkbox"
              checked={popiaConsent}
              onChange={(e) => setPopiaConsent(e.target.checked)}
              className="w-5 h-5 mt-0.5 shrink-0 rounded accent-[var(--primary)]"
              required
            />
            <span className="text-sm text-gray-600 leading-relaxed">
              I agree that SX7RA may keep my name, address and contact details to run the
              association, and I have read the{' '}
              <Link
                href="/privacy"
                target="_blank"
                className="font-bold underline"
                style={{ color: 'var(--primary)' }}
              >
                privacy notice
              </Link>
              .
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full text-white font-bold py-4 rounded-xl transition-opacity text-base shadow-sm mt-2 disabled:opacity-60"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin w-5 h-5" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Creating account...
              </span>
            ) : 'Create Account'}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-gray-100 text-center">
          <p className="text-gray-500 text-sm">
            Already have an account?{' '}
            <Link href="/auth/login" className="font-bold" style={{ color: 'var(--primary)' }}>
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
