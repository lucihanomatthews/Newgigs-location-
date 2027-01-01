import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Copy,
  CreditCard,
  FileText,
  Landmark,
  Loader2,
  LogOut,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  doc,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';
import { uploadDocumentToStorage } from '../lib/supabase';
import { useUserCurrency } from '../hooks/useUserCurrency';
import {
  isBankDetailsConfigured,
  type PlatformBillingSettings,
  type UserBillingState,
} from '../lib/subscriptionBilling';

interface SubscriptionPaymentModalProps {
  open: boolean;
  blocking: boolean;
  user: AppAuthUser;
  userDisplayName?: string;
  billingState: UserBillingState;
  platformSettings: PlatformBillingSettings;
  onClose?: () => void;
  onLogout?: () => void;
}

const MAX_DOC_BYTES = 5 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid document file.'));
      }
    };
    reader.readAsDataURL(file);
  });
}

function roleLabel(role: UserBillingState['role']): string {
  if (role === 'business') return 'Business';
  if (role === 'service') return 'Hire Service';
  return 'Seeker';
}

export function SubscriptionPaymentModal({
  open,
  blocking,
  user,
  userDisplayName,
  billingState,
  platformSettings,
  onClose,
  onLogout,
}: SubscriptionPaymentModalProps) {
  const userCurrency = useUserCurrency();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [reference, setReference] = useState(user.email || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [successText, setSuccessText] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReference((prev) => prev || user.email || '');
      setErrorText(null);
      setSuccessText(null);
    }
  }, [open, user.email]);

  useEffect(() => {
    if (!open || blocking || !onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, blocking, onClose]);

  if (!open) return null;

  const bank = platformSettings.bankDetails;
  const hasBank = isBankDetailsConfigured(bank);
  const formattedFee = `${userCurrency.symbol}${billingState.monthlyFee.toFixed(2)}`;

  const handleCopy = async (key: string, value: string) => {
    if (!value.trim()) return;
    try {
      await navigator.clipboard.writeText(value.trim());
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_DOC_BYTES) {
      setErrorText('Proof of payment document must be 5 MB or smaller.');
      return;
    }
    const validType =
      file.type.startsWith('image/') ||
      file.type === 'application/pdf' ||
      /\.pdf$/i.test(file.name);
    if (!validType) {
      setErrorText('Please upload a PDF or image (JPG, PNG) proof of payment document.');
      return;
    }
    setErrorText(null);
    setSelectedFile(file);
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorText('Please select your proof of payment document to upload.');
      return;
    }
    const cleanRef = reference.trim() || user.email || user.uid;
    setSubmitting(true);
    setErrorText(null);
    setSuccessText(null);
    try {
      const dataUrl = await readFileAsDataUrl(selectedFile);
      const uploadedUrl = await uploadDocumentToStorage(
        user.uid,
        'payment-proofs',
        dataUrl,
        selectedFile.name,
        selectedFile.type || 'application/octet-stream'
      );
      const now = new Date().toISOString();
      const proofDoc = await addDoc(collection(db, 'marketRequests'), {
        type: 'payment_proof',
        userId: user.uid,
        userEmail: user.email,
        userName: userDisplayName || user.displayName || user.email,
        profileType: billingState.role,
        amount: billingState.monthlyFee,
        currencyCode: userCurrency.currencyCode,
        currencySymbol: userCurrency.symbol,
        reference: cleanRef,
        fileName: selectedFile.name,
        fileUrl: uploadedUrl,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });

      await setDoc(
        doc(db, 'users', user.uid),
        {
          subscriptionStatus: 'pending_payment_review',
          paymentRejectionReason: '',
          latestPaymentProof: {
            requestId: proofDoc.id,
            fileName: selectedFile.name,
            fileUrl: uploadedUrl,
            amount: billingState.monthlyFee,
            role: billingState.role,
            reference: cleanRef,
            submittedAt: now,
            status: 'pending',
          },
          updatedAt: now,
        },
        { merge: true }
      );

      setSelectedFile(null);
      setSuccessText(
        'Proof of payment uploaded. Admin will verify your bank transfer and unlock your monthly subscription.'
      );
    } catch (err: any) {
      setErrorText(err?.message || 'Could not upload proof of payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="subscription-gate-title"
      onClick={() => {
        if (!blocking && onClose) onClose();
      }}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 py-4 text-white">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
              <CreditCard className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-widest text-emerald-300 uppercase">
                {roleLabel(billingState.role)} · Monthly Subscription
              </p>
              <h2
                id="subscription-gate-title"
                className="font-display mt-0.5 text-base font-bold text-white"
              >
                {billingState.phase === 'trial'
                  ? `30-Day Free Trial (${billingState.trialDaysLeft}d left)`
                  : billingState.phase === 'active'
                    ? `Subscription Active (${billingState.paidDaysLeft}d left)`
                    : billingState.phase === 'pending_review'
                      ? 'Proof of Payment Under Review'
                      : '30-Day Trial Ended — Bank Transfer Required'}
              </h2>
            </div>
          </div>
          {!blocking && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close subscription dialog"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {/* Status Banner */}
          {billingState.phase === 'pending_review' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="min-w-0">
                <p className="font-bold">Proof of payment submitted</p>
                <p className="mt-0.5 leading-relaxed text-amber-800">
                  {billingState.latestProofName
                    ? `Uploaded: ${billingState.latestProofName}. `
                    : ''}
                  Admin is verifying your bank transfer. Your access unlocks automatically once approved.
                </p>
              </div>
            </div>
          )}

          {billingState.phase === 'rejected' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="min-w-0">
                <p className="font-bold">Previous proof of payment rejected</p>
                <p className="mt-0.5 leading-relaxed text-red-800">
                  {billingState.rejectionReason ||
                    'Admin could not verify your previous payment proof. Please upload a clear proof of payment document.'}
                </p>
              </div>
            </div>
          )}

          {billingState.phase === 'expired' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
              Your 30-day free trial for Casually has ended. Pay your monthly subscription fee via bank transfer below and upload your proof of payment document to continue using the app.
            </div>
          )}

          {/* Monthly Fee Box */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                {roleLabel(billingState.role)} Monthly Fee
              </p>
              <p className="text-[11px] text-emerald-700">
                Covers 30 days of full access after verification
              </p>
            </div>
            <div className="shrink-0 text-right">
              <span className="font-display text-xl font-extrabold text-emerald-900 tabular-nums">
                {formattedFee}
              </span>
              <span className="block text-[10px] font-semibold text-emerald-700">
                {userCurrency.currencyCode} / month
              </span>
            </div>
          </div>

          {/* Bank Transfer Details */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <div className="mb-2.5 flex items-center gap-2">
              <Landmark className="h-4 w-4 text-emerald-700" />
              <p className="text-xs font-bold text-slate-900">Bank Transfer Details</p>
            </div>

            {hasBank ? (
              <div className="space-y-2 text-xs">
                {[
                  { key: 'bankName', label: 'Bank Name', value: bank.bankName },
                  { key: 'accountName', label: 'Account Name', value: bank.accountName },
                  { key: 'accountNumber', label: 'Account Number', value: bank.accountNumber },
                  ...(bank.branchCode.trim()
                    ? [{ key: 'branchCode', label: 'Branch / Routing Code', value: bank.branchCode }]
                    : []),
                ].map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="block text-[10px] font-medium text-slate-500">
                        {row.label}
                      </span>
                      <span className="block truncate font-mono text-xs font-semibold text-slate-900">
                        {row.value}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(row.key, row.value)}
                      aria-label={`Copy ${row.label}`}
                      className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[10px] font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      {copiedKey === row.key ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
                {bank.referenceNote && (
                  <p className="pt-1 text-[11px] leading-relaxed text-slate-500">
                    <span className="font-semibold text-slate-700">Note:</span>{' '}
                    {bank.referenceNote}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-800">
                Admin has not added bank transfer details yet. Once added in Admin, they will appear here automatically.
              </div>
            )}
          </div>

          {/* Proof of Payment Upload Form */}
          <form onSubmit={(e) => void handleSubmitProof(e)} className="space-y-3 border-t border-slate-100 pt-3">
            <p className="text-xs font-bold text-slate-900">
              Upload Proof of Payment Document
            </p>

            {errorText && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {errorText}
              </div>
            )}

            {successText && (
              <div className="flex items-start gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{successText}</span>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-700">
                Payment Reference Used
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. your email or transfer reference"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,application/pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-700 transition hover:border-emerald-500 hover:bg-emerald-50/40"
              >
                {selectedFile ? (
                  <>
                    <FileText className="h-4 w-4 text-emerald-600" />
                    <span className="truncate text-emerald-800">{selectedFile.name}</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4 text-slate-500" />
                    <span>Select Proof of Payment (PDF or Image)</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedFile}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-55"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Building2 className="h-4 w-4" />
              )}
              <span>
                {billingState.phase === 'pending_review'
                  ? 'Upload New Proof of Payment'
                  : 'Submit Proof of Payment'}
              </span>
            </button>
          </form>

          {blocking && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log out</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
