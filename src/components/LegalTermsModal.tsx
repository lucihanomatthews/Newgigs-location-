import React, { useEffect, useState } from 'react';
import { Check, FileText, Lock, ShieldCheck, X } from 'lucide-react';

export type LegalTab = 'terms' | 'privacy';

interface LegalTermsModalProps {
  open: boolean;
  initialTab?: LegalTab;
  requireAgreement?: boolean;
  savingAgreement?: boolean;
  onClose: () => void;
  onAgree?: () => void;
}

export function LegalTermsModal({
  open,
  initialTab = 'terms',
  requireAgreement = false,
  savingAgreement = false,
  onClose,
  onAgree,
}: LegalTermsModalProps) {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open || requireAgreement) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, requireAgreement, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={() => {
        if (!requireAgreement) onClose();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
      >
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <ShieldCheck className="h-5 w-5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-emerald-300/90 uppercase">
                  Casually · Safety &amp; Governance
                </p>
                <h2
                  id="legal-modal-title"
                  className="font-display mt-0.5 text-base font-bold leading-snug text-white"
                >
                  Terms, Conditions &amp; Privacy Policy
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Applies to all signed-up users, service providers, and businesses.
                </p>
              </div>
            </div>
            {!requireAgreement && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close terms and privacy policy"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('terms')}
              className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                activeTab === 'terms'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Terms &amp; Conditions</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('privacy')}
              className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                activeTab === 'privacy'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Privacy &amp; Photos</span>
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto bg-slate-50/70 p-5 text-xs leading-relaxed text-slate-700">
          {activeTab === 'terms' ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  1. Users, Services &amp; Businesses Conduct
                </h3>
                <p className="mt-1">
                  All accounts — including casual GiG posters, job seekers, hire services, and
                  registered businesses — must provide honest, lawful, and accurate information.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  2. Zero Tolerance for Explicit Content
                </h3>
                <p className="mt-1">
                  Adult or sexually explicit services, nudity, escort solicitation, graphic
                  violence, illegal drugs, weapons, and abusive language are strictly banned and
                  automatically blocked or removed from the app.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  3. Zero Tolerance for Scams &amp; Upfront Fees
                </h3>
                <p className="mt-1">
                  Demanding registration fees, application deposits, gift cards, crypto flips, OTP
                  codes, or banking passwords is prohibited. Suspected scams are removed and
                  reported immediately.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  4. Enforcement &amp; Reporting
                </h3>
                <p className="mt-1">
                  Users may report any suspicious listing at any time. Casually reserves the right
                  to remove offending listings and restrict accounts that violate these rules.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  1. Profile Face, Selfie &amp; Logo Protection
                </h3>
                <p className="mt-1">
                  Uploaded profile photos, face selfies, and business logos are stripped of camera
                  and GPS EXIF metadata, blocked from right-click or drag downloading, and never
                  sold or shared with third-party data brokers. Seekers may also keep profile
                  photos hidden privately.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  2. Private Contact &amp; Address Controls
                </h3>
                <p className="mt-1">
                  Businesses can toggle contact details (phone, email, website, hours) between
                  Public and Private at any time. Street addresses are kept off public listing
                  cards and shared strictly during approved GiG navigation.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  3. Private Information Safeguards
                </h3>
                <p className="mt-1">
                  Never post national IDs, passports, PINs, CVVs, passwords, or bank account
                  numbers in listings or messages. Automated filters block and redact sensitive
                  credentials to prevent identity theft.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <h3 className="font-display text-xs font-bold text-slate-900">
                  4. Data Deletion
                </h3>
                <p className="mt-1">
                  You may edit or permanently delete your listings, services, or business profile
                  details from the app at any time.
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/80 bg-white px-5 py-3.5">
          {!requireAgreement && (
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Close
            </button>
          )}
          {onAgree && (
            <button
              type="button"
              disabled={savingAgreement}
              onClick={onAgree}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
              <span>I Agree &amp; Continue</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
