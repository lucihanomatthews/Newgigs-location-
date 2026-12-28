import React, { useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Camera,
  Check,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Settings,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ALL_WORK_TRADES } from '../data/workTrades';

export interface BusinessProfileRecord {
  businessName: string;
  category: string;
  logoURL: string;
  backcoverURL: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  updatedAt: string;
}

export interface TimelineGigItem {
  id: string;
  title: string;
  category?: string;
  location?: string;
  price?: string;
  description?: string;
  posterName?: string;
}

function compressImage(file: File, maxDim: number, quality: number): Promise<string> {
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
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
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
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'B';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

type OwnerTab = 'timeline' | 'about' | 'settings';

interface BusinessProfileViewProps {
  userEmail: string;
  profile: BusinessProfileRecord;
  onSave: (next: BusinessProfileRecord) => Promise<void> | void;
  gigs?: TimelineGigItem[];
  settingsSlot?: React.ReactNode;
}

export function BusinessProfileView({
  userEmail,
  profile,
  onSave,
  gigs = [],
  settingsSlot,
}: BusinessProfileViewProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [editing, setEditing] = useState(!profile.businessName);
  const [activeTab, setActiveTab] = useState<OwnerTab>(
    !profile.businessName ? 'about' : 'timeline'
  );
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'logo' | 'cover' | null>(null);
  const [error, setError] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  const [draft, setDraft] = useState<BusinessProfileRecord>({
    ...profile,
    email: profile.email || userEmail || '',
  });

  const handleUpload = async (
    target: 'logo' | 'cover',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file.');
      return;
    }
    setError('');
    setUploadingTarget(target);
    try {
      const dataUrl =
        target === 'cover'
          ? await compressImage(file, 1280, 0.8)
          : await compressImage(file, 420, 0.84);
      const next: BusinessProfileRecord = {
        ...draft,
        logoURL: target === 'logo' ? dataUrl : draft.logoURL,
        backcoverURL: target === 'cover' ? dataUrl : draft.backcoverURL,
        updatedAt: new Date().toISOString(),
      };
      if (target === 'logo') setLogoFailed(false);
      if (target === 'cover') setCoverFailed(false);
      setDraft(next);
      await onSave(next);
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 2000);
    } catch (err: any) {
      setError(err?.message || 'Could not upload image.');
    } finally {
      setUploadingTarget(null);
      e.target.value = '';
    }
  };

  const handleRemoveImage = async (target: 'logo' | 'cover') => {
    const next: BusinessProfileRecord = {
      ...draft,
      logoURL: target === 'logo' ? '' : draft.logoURL,
      backcoverURL: target === 'cover' ? '' : draft.backcoverURL,
      updatedAt: new Date().toISOString(),
    };
    setDraft(next);
    await onSave(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.businessName.trim()) {
      setError('Please enter your business name.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const next: BusinessProfileRecord = {
        ...draft,
        businessName: draft.businessName.trim(),
        category: draft.category.trim(),
        description: draft.description.trim(),
        address: draft.address.trim(),
        phone: draft.phone.trim(),
        email: draft.email.trim(),
        website: draft.website.trim(),
        updatedAt: new Date().toISOString(),
      };
      await onSave(next);
      setDraft(next);
      setEditing(false);
      setActiveTab('timeline');
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const displayName = draft.businessName || 'Your Business';
  const metaParts = [draft.category, draft.address].filter(Boolean);
  const showCover = Boolean(draft.backcoverURL && !coverFailed);
  const showLogo = Boolean(draft.logoURL && !logoFailed);

  return (
    <section aria-label="Business profile" className="min-h-full w-full bg-[#f0f2f5] pb-8">
      {/* Facebook Timeline Header */}
      <div className="w-full border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto w-full max-w-5xl">
          {/* Cover Photo */}
          <div className="relative h-52 w-full overflow-hidden bg-gradient-to-br from-emerald-800 via-slate-800 to-slate-900 sm:h-64 md:h-72 lg:h-80 lg:rounded-b-xl">
            {showCover ? (
              <img
                src={draft.backcoverURL}
                alt={`${displayName} backcover`}
                referrerPolicy="no-referrer"
                onError={() => setCoverFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-white/80">
                <Building2 className="h-9 w-9" />
                <span className="text-xs font-medium">Upload business backcover</span>
              </div>
            )}

            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 to-transparent" />

            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleUpload('cover', e)}
              className="hidden"
            />

            <div className="absolute right-3 bottom-3 flex items-center gap-2 sm:right-5 sm:bottom-4">
              {draft.backcoverURL && (
                <button
                  type="button"
                  onClick={() => void handleRemoveImage('cover')}
                  aria-label="Remove backcover"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-black/60 text-white backdrop-blur-xs transition hover:bg-black/80"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                disabled={uploadingTarget === 'cover'}
                onClick={() => coverInputRef.current?.click()}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-white/95 px-3.5 text-xs font-semibold whitespace-nowrap text-slate-900 shadow-md transition hover:bg-white disabled:opacity-60"
              >
                {uploadingTarget === 'cover' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>{draft.backcoverURL ? 'Edit cover photo' : 'Add cover photo'}</span>
              </button>
            </div>
          </div>

          {/* Avatar + Identity + Primary Action */}
          <div className="px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center gap-3 pb-4 sm:flex-row sm:items-end sm:gap-5">
              <div className="relative -mt-16 shrink-0 sm:-mt-20">
                <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-emerald-700 text-3xl font-bold text-white shadow-lg ring-1 ring-slate-200 sm:h-36 sm:w-36">
                  {showLogo ? (
                    <img
                      src={draft.logoURL}
                      alt={`${displayName} logo`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(displayName)
                  )}
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUpload('logo', e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingTarget === 'logo'}
                  onClick={() => logoInputRef.current?.click()}
                  aria-label="Upload business logo"
                  title="Upload logo"
                  className="absolute right-1 bottom-1 flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-slate-900 shadow-md transition hover:bg-slate-200 disabled:opacity-60"
                >
                  {uploadingTarget === 'logo' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="min-w-0 flex-1 text-center sm:pb-2 sm:text-left">
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {displayName}
                </h2>
                {metaParts.length > 0 && (
                  <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:pb-2">
                {!editing && (
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setEditing(true);
                      setActiveTab('about');
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit profile</span>
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                <span>{error}</span>
                <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {savedBanner && (
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" />
                <span>Saved</span>
              </div>
            )}

            {/* Timeline Section Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 pt-1">
              {(
                [
                  { id: 'timeline' as const, label: 'Timeline' },
                  { id: 'about' as const, label: 'About' },
                  { id: 'settings' as const, label: 'Settings' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative min-h-[44px] shrink-0 whitespace-nowrap px-4 text-sm font-semibold transition ${
                      active
                        ? 'text-emerald-700'
                        : 'text-slate-600 hover:rounded-lg hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <span className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-emerald-600" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Timeline Body */}
      <div className="mx-auto mt-4 w-full max-w-5xl px-3 sm:px-6 lg:px-8">
        {activeTab === 'timeline' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
            {/* Left Intro Rail */}
            <div className="space-y-4">
              <div className="rounded-xl bg-white p-4 shadow-xs">
                <h3 className="font-display text-base font-bold text-slate-900">Intro</h3>
                {draft.description ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{draft.description}</p>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">
                    Add a short description so seekers know what your business does.
                  </p>
                )}

                <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-sm text-slate-700">
                  {draft.category && (
                    <p className="flex items-center gap-2.5">
                      <Briefcase className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.category}</span>
                    </p>
                  )}
                  {draft.address && (
                    <p className="flex items-center gap-2.5">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.address}</span>
                    </p>
                  )}
                  {draft.phone && (
                    <p className="flex items-center gap-2.5 tabular-nums">
                      <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.phone}</span>
                    </p>
                  )}
                  {draft.email && (
                    <p className="flex items-center gap-2.5 break-all">
                      <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.email}</span>
                    </p>
                  )}
                  {draft.website && (
                    <p className="flex items-center gap-2.5 break-all">
                      <Globe className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.website}</span>
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setEditing(true);
                    setActiveTab('about');
                  }}
                  className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-900 transition hover:bg-slate-200"
                >
                  Edit details
                </button>
              </div>

              {settingsSlot && (
                <div className="rounded-xl bg-white p-4 shadow-xs">{settingsSlot}</div>
              )}
            </div>

            {/* Right Timeline Feed */}
            <div className="space-y-4">
              <div className="rounded-xl bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Business Overview
                  </h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {gigs.length} {gigs.length === 1 ? 'listing' : 'listings'}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">
                  {draft.description ||
                    'Complete your business details in the About tab so workers can find and contact you easily.'}
                </p>
              </div>

              {gigs.length > 0 ? (
                gigs.map((gig) => (
                  <article key={gig.id} className="rounded-xl bg-white p-4 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-700 text-xs font-bold text-white">
                        {showLogo ? (
                          <img
                            src={draft.logoURL}
                            alt={displayName}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(displayName)
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">{displayName}</p>
                        <p className="truncate text-xs text-slate-500">
                          {[gig.category, gig.location].filter(Boolean).join(' · ') || 'Listing'}
                        </p>
                      </div>
                      {gig.price && (
                        <span className="shrink-0 font-display text-sm font-bold text-emerald-700 tabular-nums">
                          {gig.price}
                        </span>
                      )}
                    </div>
                    <h4 className="mt-3 font-display text-base font-bold text-slate-900">
                      {gig.title}
                    </h4>
                    {gig.description && (
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {gig.description}
                      </p>
                    )}
                  </article>
                ))
              ) : (
                <div className="rounded-xl bg-white p-6 text-center shadow-xs">
                  <Briefcase className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    No gigs or vacancies posted yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Listings posted by your business will appear here on your timeline.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'about' && (
          <div className="rounded-xl bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">About</h3>
              {!editing && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setEditing(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-900 hover:bg-slate-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
              )}
            </div>

            {!editing ? (
              <div className="space-y-4 text-sm text-slate-700">
                {draft.description && <p className="leading-relaxed">{draft.description}</p>}
                <div className="space-y-2.5 border-t border-slate-100 pt-3">
                  {draft.category && (
                    <p className="flex items-center gap-2.5">
                      <Briefcase className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.category}</span>
                    </p>
                  )}
                  {draft.address && (
                    <p className="flex items-center gap-2.5">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.address}</span>
                    </p>
                  )}
                  {draft.phone && (
                    <p className="flex items-center gap-2.5 tabular-nums">
                      <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.phone}</span>
                    </p>
                  )}
                  {draft.email && (
                    <p className="flex items-center gap-2.5 break-all">
                      <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.email}</span>
                    </p>
                  )}
                  {draft.website && (
                    <p className="flex items-center gap-2.5 break-all">
                      <Globe className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{draft.website}</span>
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Business name *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.businessName}
                      onChange={(e) => setDraft({ ...draft, businessName: e.target.value })}
                      placeholder="Enter business name"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Industry / Trade
                    </label>
                    <select
                      value={draft.category}
                      onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    >
                      <option value="">Select trade / category</option>
                      {ALL_WORK_TRADES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      About the business
                    </label>
                    <textarea
                      rows={3}
                      value={draft.description}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      placeholder="Describe your services, team, and what you offer"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Address / Location
                    </label>
                    <input
                      type="text"
                      value={draft.address}
                      onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                      placeholder="Street address, city or region"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                    <input
                      type="tel"
                      value={draft.phone}
                      onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                      placeholder="+27 00 000 0000"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                      placeholder="contact@business.com"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-medium text-slate-700">Website</label>
                    <input
                      type="text"
                      value={draft.website}
                      onChange={(e) => setDraft({ ...draft, website: e.target.value })}
                      placeholder="https://yourbusiness.com"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  {profile.businessName && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({ ...profile, email: profile.email || userEmail || '' });
                        setEditing(false);
                        setError('');
                      }}
                      className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Save business profile</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="mx-auto max-w-2xl rounded-xl bg-white p-5 shadow-xs sm:p-6">
            {settingsSlot || (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Settings className="h-4 w-4" />
                <span>Settings unavailable</span>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
