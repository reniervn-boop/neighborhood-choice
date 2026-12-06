'use client';

import { useState } from 'react';
import { CommunityProject, PaymentMethod } from '@/lib/types';
import { formatZAR } from '@/lib/validation/financeValidation';
import { getPaymentConfig } from '@/lib/services/financeService';
import { toast } from 'react-hot-toast';
import { auth } from '@/lib/firebase/config';

/**
 * The payment methods that actually work.
 *
 * `stitch` is gone. The button posted to /api/payments/stitch — a route that
 * has never existed — then toasted "Opening Stitch Pay…" and called
 * onSuccess(), so the donor was told their payment had started while a blank
 * tab opened and nothing was charged. A method that cannot take money must not
 * be offered. The type in lib/types.ts still lists it (that file is shared);
 * anything a project has configured that is not in this list is filtered out
 * below.
 */
type SupportedMethod = Exclude<PaymentMethod, 'stitch'>;

const SUPPORTED_METHODS: readonly SupportedMethod[] = ['payfast', 'snapscan', 'eft'];

const METHOD_LABELS: Record<SupportedMethod, { label: string; icon: string; description: string }> = {
  payfast: { label: 'PayFast', icon: '💳', description: 'Credit card, EFT, SnapScan & more' },
  snapscan: { label: 'SnapScan', icon: '📷', description: 'Scan QR code in the SnapScan app' },
  eft: { label: 'Manual EFT', icon: '📋', description: 'Transfer directly to our bank account' },
};

function isSupported(method: PaymentMethod): method is SupportedMethod {
  return (SUPPORTED_METHODS as readonly PaymentMethod[]).includes(method);
}

/**
 * Which PayFast to post to.
 *
 * This was hardcoded to the sandbox host with a `// switch to live in prod`
 * comment next to it, which nobody ever did — so every card donation this app
 * has ever taken went to PayFast's test environment and no money reached the
 * Association. It is an env var now, and it defaults to sandbox: if the
 * deployment has not said it is live, the safe assumption is that it is not,
 * and the sheet says so out loud rather than pretending.
 *
 * Set NEXT_PUBLIC_PAYFAST_MODE=live once the live merchant credentials are in
 * place on the project's paymentConfig.
 */
const PAYFAST_ENDPOINTS: Record<'sandbox' | 'live', string> = {
  sandbox: 'https://sandbox.payfast.co.za/eng/process',
  live: 'https://www.payfast.co.za/eng/process',
};

const PAYFAST_MODE: 'sandbox' | 'live' =
  process.env.NEXT_PUBLIC_PAYFAST_MODE === 'live' ? 'live' : 'sandbox';

const IS_SANDBOX = PAYFAST_MODE === 'sandbox';

const PRESET_AMOUNTS = [100, 250, 500, 1000];

interface Props {
  project: CommunityProject;
  donorName: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export default function PaymentMethodSheet({
  project,
  donorName,
  onClose,
  onSuccess,
}: Props) {
  const [amountRand, setAmountRand] = useState<string>('');
  const [method, setMethod] = useState<SupportedMethod | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<'amount' | 'method' | 'eft'>('amount');
  const [eftDetails, setEftDetails] = useState<Record<string, string> | null>(null);

  const cents = Math.round(parseFloat(amountRand || '0') * 100);
  const isValidAmount = cents >= 100;

  /** Drop anything the project has configured that this sheet cannot honour. */
  const availableMethods = project.paymentMethods.filter(isSupported);

  const handleProceed = async () => {
    if (!method || !isValidAmount) return;
    setLoading(true);

    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        toast.error('Your session has expired — please sign in again.');
        return;
      }

      // Create pending donation record. The server takes the donor's identity
      // from the token, not from this body.
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          projectId: project.id,
          amountCents: cents,
          method,
          anonymous,
          donorDisplayName: anonymous ? undefined : donorName,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.id) {
        toast.error(data.error ?? 'Could not initiate payment.');
        return;
      }

      if (method === 'eft') {
        const config = getPaymentConfig(method, project, cents, data.id);
        setEftDetails(config);
        setStep('eft');
        return;
      }

      if (method === 'snapscan') {
        const config = getPaymentConfig(method, project, cents, data.id);
        // Redirect to SnapScan deep link
        const snapUrl = `https://pos.snapscan.io/qr/${config.snapCode}?id=${data.id}&amount=${cents}`;
        window.open(snapUrl, '_blank');
        toast.success('Opening SnapScan…');
        onSuccess?.();
        onClose();
        return;
      }

      if (method === 'payfast') {
        const config = getPaymentConfig(method, project, cents, data.id);
        // Build PayFast form and submit
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = PAYFAST_ENDPOINTS[PAYFAST_MODE];
        Object.entries(config).forEach(([k, v]) => {
          const input = document.createElement('input');
          input.type = 'hidden';
          input.name = k;
          input.value = v;
          form.appendChild(input);
        });
        document.body.appendChild(form);
        form.submit();
        return;
      }
    } catch {
      toast.error('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      <div className="relative w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl max-h-[90dvh] overflow-y-auto sheet-safe">
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-gray-200 rounded-full" />
        </div>

        <div className="px-5 pb-8 pt-2 space-y-4">
          <div>
            <h2 className="font-extrabold text-gray-900 text-lg">Donate to Project</h2>
            <p className="text-sm text-gray-500">{project.title}</p>
          </div>

          {/* ── EFT Details ── */}
          {step === 'eft' && eftDetails && (
            <>
              <div className="bg-gray-50 rounded-xl p-4 space-y-2">
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                  EFT Bank Details
                </p>
                {Object.entries(eftDetails).map(([k, v]) => (
                  <div key={k} className="flex justify-between text-sm">
                    <span className="text-gray-500 capitalize">{k.replace(/_/g, ' ')}</span>
                    <span className="font-bold text-gray-900">{v}</span>
                  </div>
                ))}
              </div>
              <button
                onClick={() => {
                  const text = Object.entries(eftDetails!)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join('\n');
                  navigator.clipboard.writeText(text);
                  toast.success('Bank details copied!');
                }}
                className="w-full border border-gray-200 font-bold py-3 rounded-xl text-sm text-gray-700"
              >
                📋 Copy Bank Details
              </button>
              <button
                onClick={() => { onSuccess?.(); onClose(); }}
                className="w-full text-white font-bold py-3 rounded-xl text-sm"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                Done — I&rsquo;ve made the transfer
              </button>
            </>
          )}

          {/* ── Amount Step ── */}
          {step === 'amount' && (
            <>
              <div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Choose amount (ZAR)
                </p>
                <div className="grid grid-cols-4 gap-2 mb-3">
                  {PRESET_AMOUNTS.map((r) => (
                    <button
                      key={r}
                      onClick={() => setAmountRand(String(r))}
                      className="py-2 rounded-xl text-sm font-bold border-2 transition-colors"
                      style={{
                        borderColor:
                          amountRand === String(r) ? 'var(--primary)' : '#E5E7EB',
                        backgroundColor:
                          amountRand === String(r) ? 'var(--primary-bg)' : 'white',
                        color:
                          amountRand === String(r) ? 'var(--primary)' : '#374151',
                      }}
                    >
                      R{r}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-gray-500">
                    R
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={amountRand}
                    onChange={(e) => setAmountRand(e.target.value)}
                    placeholder="Other amount"
                    className="w-full pl-8 pr-4 py-3 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                  className="w-4 h-4 rounded accent-[var(--primary)]"
                />
                <span className="text-sm text-gray-600">Donate anonymously</span>
              </label>

              <button
                onClick={() => setStep('method')}
                disabled={!isValidAmount}
                className="w-full text-white font-bold py-3.5 rounded-xl text-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                Continue — {isValidAmount ? formatZAR(cents) : 'Enter amount'}
              </button>
            </>
          )}

          {/* ── Method Step ── */}
          {step === 'method' && (
            <>
              <button
                onClick={() => setStep('amount')}
                className="text-xs text-gray-400 font-semibold flex items-center gap-1"
              >
                ← Back
              </button>
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                Payment method
              </p>

              {/*
                Say it plainly. A donor who thinks they have given R500 to the
                street lights and has not is worse than a donor who cannot give
                at all.
              */}
              {IS_SANDBOX && availableMethods.includes('payfast') && (
                <div className="rounded-xl p-4 border border-amber-300 bg-amber-50">
                  <p className="text-sm font-bold text-amber-900">
                    Card payments are in test mode
                  </p>
                  <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                    PayFast is pointed at its test system, so a card payment will look
                    like it worked but <span className="font-bold">no money will move</span>{' '}
                    and the Association will not receive anything. Use Manual EFT if you
                    want to donate for real, or speak to the Treasurer.
                  </p>
                </div>
              )}

              {availableMethods.length === 0 && (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                  <p className="text-sm font-bold text-gray-900">
                    No payment method is set up for this project
                  </p>
                  <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                    The committee still has to add one. Please come back later, or
                    speak to the Treasurer.
                  </p>
                </div>
              )}

              {availableMethods.map((m) => {
                const info = METHOD_LABELS[m];
                return (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    className="w-full text-left border-2 rounded-xl p-3 flex items-center gap-3 transition-colors"
                    style={{
                      borderColor: method === m ? 'var(--primary)' : '#E5E7EB',
                      backgroundColor: method === m ? 'var(--primary-bg)' : 'white',
                    }}
                  >
                    <span className="text-xl">{info.icon}</span>
                    <div>
                      <p className="font-bold text-sm text-gray-900">{info.label}</p>
                      <p className="text-xs text-gray-500">{info.description}</p>
                    </div>
                    {method === m && (
                      <span className="ml-auto text-sm" style={{ color: 'var(--primary)' }}>
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                onClick={handleProceed}
                disabled={!method || loading}
                className="w-full text-white font-bold py-3.5 rounded-xl text-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                {loading
                  ? 'Processing…'
                  : method === 'payfast' && IS_SANDBOX
                    ? `Test payment of ${formatZAR(cents)} — no money moves`
                    : `Pay ${formatZAR(cents)} via ${method ? METHOD_LABELS[method].label : '…'}`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
