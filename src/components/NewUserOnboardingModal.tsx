import React, { useState } from 'react';
import { Briefcase, Building2, Check, Loader2, Users, Wrench, X } from 'lucide-react';
import { CASUAL_GIG_TYPES } from '../data/casualGigTypes';
import { db, doc, setDoc, type AppAuthUser } from '../lib/supabaseData';

interface NewUserOnboardingModalProps {
  open: boolean;
  user: AppAuthUser;
  onComplete: (profileType: 'seeker' | 'service' | 'business', selectedTrade: string) => void;
}

export function NewUserOnboardingModal({
  open,
  user,
  onComplete,
}: NewUserOnboardingModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [profileType, setProfileType] = useState<'seeker' | 'service' | 'business'>('seeker');
  const [selectedTrade, setSelectedTrade] = useState<string>(CASUAL_GIG_TYPES[0] || 'General Work');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleFinish = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', user.uid),
        {
          email: user.email,
          onboardingCompleted: true,
          profileType,
          primaryTrade: selectedTrade,
          updatedAt: now,
        },
        { merge: true }
      );
    } catch {
      // Proceed even if offline/storage fails
    } finally {
      setSaving(false);
      onComplete(profileType, selectedTrade);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-modal-title"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 py-4 text-white">
          <p className="text-[10px] font-semibold tracking-widest text-emerald-300 uppercase">
            Casually · Welcome
          </p>
          <h2
            id="onboarding-modal-title"
            className="font-display mt-0.5 text-base font-bold text-white"
          >
            {step === 1 ? 'Choose your profile type' : 'Select your primary work trade'}
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            {step === 1
              ? 'Select how you want to participate on Casually.'
              : 'Choose the work trade or category that matches your skills.'}
          </p>
        </div>

        <div className="p-5">
          {step === 1 ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setProfileType('seeker')}
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  profileType === 'seeker'
                    ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    profileType === 'seeker'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Users className="h-5 w-5" strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">Seeker (Job &amp; Gig Seeker)</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    Find casual gigs or permanent jobs, showcase your profile, and apply to listings.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setProfileType('service')}
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  profileType === 'service'
                    ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    profileType === 'service'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Briefcase className="h-5 w-5" strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">Hire My Services</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    Offer independent skilled services, connect with local clients, and inbox seekers.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setProfileType('business')}
                className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                  profileType === 'business'
                    ? 'border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    profileType === 'business'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Building2 className="h-5 w-5" strokeWidth={2.2} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">Business Profile</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                    Register your local company, post permanent vacancies and gigs, with contact privacy.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
              >
                Continue to trade selection
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                {CASUAL_GIG_TYPES.map((trade) => {
                  const selected = selectedTrade === trade;
                  return (
                    <button
                      key={trade}
                      type="button"
                      onClick={() => setSelectedTrade(trade)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="min-w-0 truncate">{trade}</span>
                      {selected && <Check className="h-4 w-4 shrink-0 text-emerald-600" />}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep(1)}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleFinish()}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Done &amp; start using Casually</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
