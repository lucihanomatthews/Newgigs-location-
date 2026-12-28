import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Camera,
  Check,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { WORK_TRADE_GROUPS } from '../data/workTrades';

export interface WorkExperienceItem {
  id: string;
  role: string;
  company: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

export interface ReferenceItem {
  id: string;
  name: string;
  relationship: string;
  company: string;
  phone: string;
  email: string;
}

export interface OnboardingProfile {
  trade: string;
  photoURL: string;
  avatarId: string;
  basicInfo: {
    fullName: string;
    dateOfBirth: string;
    location: string;
    bio: string;
  };
  contactInfo: {
    phone: string;
    email: string;
    address: string;
  };
  workExperiences: WorkExperienceItem[];
  references: ReferenceItem[];
  onboardingComplete: boolean;
  updatedAt: string;
}

interface PresetAvatar {
  id: string;
  label: string;
  bg: string;
  skin: string;
  hair: string;
  shirt: string;
}

const PRESET_AVATARS: PresetAvatar[] = [
  { id: 'av1', label: 'Avatar 1', bg: '#dbeafe', skin: '#f1c27d', hair: '#2c1b18', shirt: '#059669' },
  { id: 'av2', label: 'Avatar 2', bg: '#fef3c7', skin: '#8d5524', hair: '#1a1a1a', shirt: '#0284c7' },
  { id: 'av3', label: 'Avatar 3', bg: '#dcfce7', skin: '#ffdbac', hair: '#6b4423', shirt: '#334155' },
  { id: 'av4', label: 'Avatar 4', bg: '#e0e7ff', skin: '#c68642', hair: '#1f1f1f', shirt: '#dc2626' },
  { id: 'av5', label: 'Avatar 5', bg: '#fce7f3', skin: '#e0ac69', hair: '#3b2416', shirt: '#4f46e5' },
  { id: 'av6', label: 'Avatar 6', bg: '#f1f5f9', skin: '#f1c27d', hair: '#92400e', shirt: '#0f766e' },
  { id: 'av7', label: 'Avatar 7', bg: '#ffedd5', skin: '#6b3f1d', hair: '#111827', shirt: '#d97706' },
  { id: 'av8', label: 'Avatar 8', bg: '#ccfbf1', skin: '#ffdbac', hair: '#475569', shirt: '#111827' },
];

export function renderAvatarSvgDataUrl(avatar: PresetAvatar): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <rect width="120" height="120" fill="${avatar.bg}"/>
    <circle cx="60" cy="48" r="22" fill="${avatar.skin}"/>
    <path d="M38 46c0-14 10-24 22-24s22 10 22 24c-4-8-12-12-22-12s-18 4-22 12z" fill="${avatar.hair}"/>
    <circle cx="52" cy="48" r="2.6" fill="#1e293b"/>
    <circle cx="68" cy="48" r="2.6" fill="#1e293b"/>
    <path d="M53 57c3 4 11 4 14 0" fill="none" stroke="#7c2d12" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M22 120c2-24 18-38 38-38s36 14 38 38z" fill="${avatar.shirt}"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Empty image file.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxSize = 420;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

interface SignupOnboardingFlowProps {
  userEmail: string;
  initialProfile?: Partial<OnboardingProfile> | null;
  saving?: boolean;
  onComplete: (profile: OnboardingProfile) => Promise<void> | void;
  onSignOut: () => void;
}

export function SignupOnboardingFlow({
  userEmail,
  initialProfile,
  saving = false,
  onComplete,
  onSignOut,
}: SignupOnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState('');

  // Step 1: Work trade (filter)
  const [tradeQuery, setTradeQuery] = useState('');
  const [selectedTrade, setSelectedTrade] = useState(initialProfile?.trade || '');

  // Step 2: Face picture or avatar
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoURL, setPhotoURL] = useState(initialProfile?.photoURL || '');
  const [avatarId, setAvatarId] = useState(initialProfile?.avatarId || '');
  const [photoBusy, setPhotoBusy] = useState(false);

  // Step 3: Basic info, Contact info, Work experiences, References
  const [fullName, setFullName] = useState(initialProfile?.basicInfo?.fullName || '');
  const [dateOfBirth, setDateOfBirth] = useState(initialProfile?.basicInfo?.dateOfBirth || '');
  const [location, setLocation] = useState(initialProfile?.basicInfo?.location || '');
  const [bio, setBio] = useState(initialProfile?.basicInfo?.bio || '');

  const [phone, setPhone] = useState(initialProfile?.contactInfo?.phone || '');
  const [contactEmail, setContactEmail] = useState(
    initialProfile?.contactInfo?.email || userEmail || ''
  );
  const [address, setAddress] = useState(initialProfile?.contactInfo?.address || '');

  const [workExperiences, setWorkExperiences] = useState<WorkExperienceItem[]>(
    initialProfile?.workExperiences && initialProfile.workExperiences.length > 0
      ? initialProfile.workExperiences
      : [
          {
            id: makeId('exp'),
            role: '',
            company: '',
            startDate: '',
            endDate: '',
            current: false,
            description: '',
          },
        ]
  );

  const [references, setReferences] = useState<ReferenceItem[]>(
    initialProfile?.references && initialProfile.references.length > 0
      ? initialProfile.references
      : [
          {
            id: makeId('ref'),
            name: '',
            relationship: '',
            company: '',
            phone: '',
            email: '',
          },
        ]
  );

  const normalizedTradeQuery = tradeQuery.trim().toLowerCase();
  const filteredGroups = WORK_TRADE_GROUPS.map((group) => ({
    category: group.category,
    trades: normalizedTradeQuery
      ? group.trades.filter(
          (t) =>
            t.toLowerCase().includes(normalizedTradeQuery) ||
            group.category.toLowerCase().includes(normalizedTradeQuery)
        )
      : group.trades,
  })).filter((g) => g.trades.length > 0);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.');
      return;
    }
    setError('');
    setPhotoBusy(true);
    try {
      const dataUrl = await compressImageFile(file);
      setPhotoURL(dataUrl);
      setAvatarId('');
    } catch (err: any) {
      setError(err?.message || 'Could not process image.');
    } finally {
      setPhotoBusy(false);
      e.target.value = '';
    }
  };

  const handlePickAvatar = (avatar: PresetAvatar) => {
    setError('');
    setAvatarId(avatar.id);
    setPhotoURL(renderAvatarSvgDataUrl(avatar));
  };

  const handleNextFromStep1 = () => {
    if (!selectedTrade) {
      setError('Please choose 1 work trade to continue.');
      return;
    }
    setError('');
    setStep(2);
  };

  const handleNextFromStep2 = () => {
    if (!photoURL) {
      setError('Please upload a face picture or choose an avatar to continue.');
      return;
    }
    setError('');
    setStep(3);
  };

  const updateExperience = (id: string, patch: Partial<WorkExperienceItem>) => {
    setWorkExperiences((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const updateReference = (id: string, patch: Partial<ReferenceItem>) => {
    setReferences((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!selectedTrade) {
      setStep(1);
      setError('Please choose 1 work trade.');
      return;
    }
    if (!photoURL) {
      setStep(2);
      setError('Please upload a face picture or choose an avatar.');
      return;
    }
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!location.trim()) {
      setError('Please enter your city or location.');
      return;
    }
    if (!phone.trim()) {
      setError('Please enter your phone number.');
      return;
    }
    if (!contactEmail.trim()) {
      setError('Please enter your email address.');
      return;
    }

    const validExperiences = workExperiences.filter(
      (exp) => exp.role.trim() && exp.company.trim()
    );
    if (validExperiences.length < 1) {
      setError('Please add at least 1 work experience with job title and company.');
      return;
    }

    const validReferences = references.filter(
      (ref) =>
        ref.name.trim() &&
        ref.relationship.trim() &&
        (ref.phone.trim() || ref.email.trim())
    );
    if (validReferences.length < 1) {
      setError(
        'Please provide at least 1 reference with full name, relationship, and phone or email.'
      );
      return;
    }

    const payload: OnboardingProfile = {
      trade: selectedTrade,
      photoURL,
      avatarId,
      basicInfo: {
        fullName: fullName.trim(),
        dateOfBirth: dateOfBirth.trim(),
        location: location.trim(),
        bio: bio.trim(),
      },
      contactInfo: {
        phone: phone.trim(),
        email: contactEmail.trim(),
        address: address.trim(),
      },
      workExperiences: validExperiences.map((exp) => ({
        ...exp,
        role: exp.role.trim(),
        company: exp.company.trim(),
        description: exp.description.trim(),
      })),
      references: validReferences.map((ref) => ({
        ...ref,
        name: ref.name.trim(),
        relationship: ref.relationship.trim(),
        company: ref.company.trim(),
        phone: ref.phone.trim(),
        email: ref.email.trim(),
      })),
      onboardingComplete: true,
      updatedAt: new Date().toISOString(),
    };

    await onComplete(payload);
  };

  return (
    <div className="relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Compact step progress bar */}
      <div className="shrink-0 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold text-slate-900 sm:text-base">
              {step === 1
                ? 'Choose 1 work trade'
                : step === 2
                  ? 'Add a photo or avatar'
                  : 'Complete your profile'}
            </h1>
            <p className="text-[11px] font-medium text-slate-500 tabular-nums">
              Step {step} of 3
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Sign out
          </button>
        </div>

        <div className="mx-auto mt-2.5 grid w-full max-w-3xl grid-cols-3 gap-2">
          {[1, 2, 3].map((num) => (
            <div
              key={num}
              className={`h-1.5 rounded-full transition-colors ${
                step >= num ? 'bg-emerald-600' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Main Step Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        <div className="mx-auto w-full max-w-3xl">
          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError('')}
                aria-label="Dismiss error"
                className="shrink-0 rounded p-0.5 hover:bg-red-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* STEP 1: Filter — choose 1 work trade */}
          {step === 1 && (
            <div className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5">
              <div className="relative mb-4">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={tradeQuery}
                  onChange={(e) => setTradeQuery(e.target.value)}
                  placeholder="Search work trades..."
                  aria-label="Search work trades"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
                {tradeQuery && (
                  <button
                    type="button"
                    onClick={() => setTradeQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {filteredGroups.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm text-slate-600">
                    No trades match &ldquo;{tradeQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => setTradeQuery('')}
                    className="mt-2 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Show all trades
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  {filteredGroups.map((group) => (
                    <section key={group.category}>
                      <h2 className="mb-2 text-xs font-semibold text-slate-500">
                        {group.category}
                      </h2>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                        {group.trades.map((trade) => {
                          const active = selectedTrade === trade;
                          return (
                            <button
                              key={trade}
                              type="button"
                              onClick={() => {
                                setSelectedTrade(trade);
                                setError('');
                              }}
                              aria-pressed={active}
                              className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition active:scale-[0.98] ${
                                active
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-500 hover:bg-white'
                              }`}
                            >
                              <span className="leading-snug">{trade}</span>
                              {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="min-w-0 truncate text-xs font-medium text-slate-600">
                  {selectedTrade ? `Selected: ${selectedTrade}` : 'Select 1 trade'}
                </p>
                <button
                  type="button"
                  onClick={handleNextFromStep1}
                  className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Upload face picture or choose avatar */}
          {step === 2 && (
            <div className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm sm:p-6">
              <div className="flex flex-col items-center text-center">
                <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-slate-200 bg-slate-100 shadow-inner">
                  {photoURL ? (
                    <img
                      src={photoURL}
                      alt="Profile preview"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Camera className="h-9 w-9 text-slate-400" />
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-xs font-semibold text-white transition hover:bg-black active:scale-[0.98] disabled:opacity-60"
                >
                  {photoBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  <span>Upload face picture</span>
                </button>
              </div>

              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-xs font-medium text-slate-500">or choose an avatar</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <div className="grid grid-cols-4 gap-3 sm:grid-cols-8">
                {PRESET_AVATARS.map((av) => {
                  const selected = avatarId === av.id;
                  return (
                    <button
                      key={av.id}
                      type="button"
                      onClick={() => handlePickAvatar(av)}
                      aria-label={`Choose ${av.label}`}
                      aria-pressed={selected}
                      className={`group relative aspect-square overflow-hidden rounded-full border-2 transition active:scale-95 ${
                        selected
                          ? 'border-emerald-600 ring-2 ring-emerald-600/30'
                          : 'border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      <img
                        src={renderAvatarSvgDataUrl(av)}
                        alt={av.label}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep(1);
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextFromStep2}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                >
                  <span>Continue</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Basic info, Contact info, Work experiences & at least 1 reference */}
          {step === 3 && (
            <form onSubmit={handleSubmitProfile} className="space-y-4">
              {/* Summary strip */}
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-sm">
                <img
                  src={photoURL}
                  alt="Selected profile"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-bold text-slate-900">
                    {selectedTrade}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setStep(1);
                    }}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline"
                  >
                    Change trade
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep(2);
                  }}
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Change photo
                </button>
              </div>

              {/* Basic Information */}
              <section className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5">
                <div className="mb-3 flex items-center gap-2">
                  <User className="h-4 w-4 text-slate-700" />
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    Basic information
                  </h2>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Full name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your full name"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Date of birth
                    </label>
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      City / Location *
                    </label>
                    <input
                      type="text"
                      required
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="City, region or area"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Short bio
                    </label>
                    <textarea
                      rows={2}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Briefly describe your skills and availability"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                </div>
              </section>

              {/* Contact Information */}
              <section className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5">
                <h2 className="mb-3 font-display text-sm font-bold text-slate-900">
                  Contact information
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Phone number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+27 00 000 0000"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Email address *
                    </label>
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Street address
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Optional street address"
                      className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                </div>
              </section>

              {/* Work Experiences */}
              <section className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-slate-700" />
                    <h2 className="font-display text-sm font-bold text-slate-900">
                      Work experiences *
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setWorkExperiences((prev) => [
                        ...prev,
                        {
                          id: makeId('exp'),
                          role: '',
                          company: '',
                          startDate: '',
                          endDate: '',
                          current: false,
                          description: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {workExperiences.map((exp, idx) => (
                    <div
                      key={exp.id}
                      className={`${idx > 0 ? 'border-t border-slate-100 pt-4' : ''}`}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600 tabular-nums">
                          Experience {idx + 1}
                        </span>
                        {workExperiences.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setWorkExperiences((prev) => prev.filter((item) => item.id !== exp.id))
                            }
                            aria-label={`Remove experience ${idx + 1}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={exp.role}
                          onChange={(e) => updateExperience(exp.id, { role: e.target.value })}
                          placeholder="Job title *"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                        />
                        <input
                          type="text"
                          required
                          value={exp.company}
                          onChange={(e) => updateExperience(exp.id, { company: e.target.value })}
                          placeholder="Company / Employer *"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                        />
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-500">
                            Start date
                          </label>
                          <input
                            type="month"
                            value={exp.startDate}
                            onChange={(e) =>
                              updateExperience(exp.id, { startDate: e.target.value })
                            }
                            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-500">
                            End date
                          </label>
                          <input
                            type="month"
                            disabled={exp.current}
                            value={exp.current ? '' : exp.endDate}
                            onChange={(e) => updateExperience(exp.id, { endDate: e.target.value })}
                            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white disabled:opacity-50 tabular-nums"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                          <input
                            type="checkbox"
                            checked={exp.current}
                            onChange={(e) =>
                              updateExperience(exp.id, {
                                current: e.target.checked,
                                endDate: e.target.checked ? '' : exp.endDate,
                              })
                            }
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>I currently work here</span>
                        </label>
                        <textarea
                          rows={2}
                          value={exp.description}
                          onChange={(e) =>
                            updateExperience(exp.id, { description: e.target.value })
                          }
                          placeholder="Key duties or projects"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white sm:col-span-2"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* References (at least 1 required) */}
              <section className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-700" />
                    <h2 className="font-display text-sm font-bold text-slate-900">
                      References (at least 1 required) *
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setReferences((prev) => [
                        ...prev,
                        {
                          id: makeId('ref'),
                          name: '',
                          relationship: '',
                          company: '',
                          phone: '',
                          email: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {references.map((ref, idx) => (
                    <div
                      key={ref.id}
                      className={`${idx > 0 ? 'border-t border-slate-100 pt-4' : ''}`}
                    >
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600 tabular-nums">
                          Reference {idx + 1}
                        </span>
                        {references.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setReferences((prev) => prev.filter((item) => item.id !== ref.id))
                            }
                            aria-label={`Remove reference ${idx + 1}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          required
                          value={ref.name}
                          onChange={(e) => updateReference(ref.id, { name: e.target.value })}
                          placeholder="Full name *"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                        />
                        <input
                          type="text"
                          required
                          value={ref.relationship}
                          onChange={(e) =>
                            updateReference(ref.id, { relationship: e.target.value })
                          }
                          placeholder="Relationship / role (e.g. Manager) *"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                        />
                        <input
                          type="text"
                          value={ref.company}
                          onChange={(e) => updateReference(ref.id, { company: e.target.value })}
                          placeholder="Company"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white sm:col-span-2"
                        />
                        <input
                          type="tel"
                          value={ref.phone}
                          onChange={(e) => updateReference(ref.id, { phone: e.target.value })}
                          placeholder="Phone number (or email)"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                        />
                        <input
                          type="email"
                          value={ref.email}
                          onChange={(e) => updateReference(ref.id, { email: e.target.value })}
                          placeholder="Email address (or phone)"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <div className="flex items-center justify-between gap-3 pb-4">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep(2);
                  }}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-emerald-600 px-6 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Save &amp; finish</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
