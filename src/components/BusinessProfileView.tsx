import React, { useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Camera,
  Check,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ALL_WORK_TRADES } from '../data/workTrades';
import { ImageLightbox, type LightboxImage } from './ImageLightbox';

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
  isPrivate: boolean;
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
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'logo' | 'cover' | null>(null);
  const [error, setError] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [previewImage, setPreviewImage] = useState<LightboxImage | null>(null);

  const [draft, setDraft] = useState<BusinessProfileRecord>({
    ...profile,
    email: profile.email || userEmail || '',
    isPrivate: Boolean(profile.isPrivate),
  });
  const [togglingPrivacy, setTogglingPrivacy] = useState(false);

  const handleTogglePrivacy = async () => {
    setError('');
    setTogglingPrivacy(true);
    try {
      const next: BusinessProfileRecord = {
        ...draft,
        isPrivate: !draft.isPrivate,
        updatedAt: new Date().toISOString(),
      };
      setDraft(next);
      await onSave(next);
      setSavedBanner(true);
      window.setTimeout(() => setSavedBanner(false), 2000);
    } catch (err: any) {
      setError(err?.message || 'Could not update privacy setting.');
    } finally {
      setTogglingPrivacy(false);
    }
  };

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
    <section aria-label="Business profile" className="min-h-full w-full bg-slate-100 pb-8">
      {/* Full-width Header (Backcover separated cleanly from Logo) */}
      <div className="w-full border-b border-slate-200 bg-white">
        {/* Backcover Banner */}
        <div className="relative h-52 w-full overflow-hidden bg-gradient-to-br from-emerald-800 via-slate-800 to-slate-900 sm:h-64 md:h-72">
          {showCover ? (
            <button
              type="button"
              onClick={() =>
                setPreviewImage({
                  src: draft.backcoverURL,
                  alt: `${displayName} backcover`,
                  shape: 'rect',
                })
              }
              aria-label={`View ${displayName} backcover`}
              className="block h-full w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
            >
              <img
                src={draft.backcoverURL}
                alt={`${displayName} backcover`}
                referrerPolicy="no-referrer"
                onError={() => setCoverFailed(true)}
                className="h-full w-full object-cover"
              />
            </button>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-white/80">
              <Building2 className="h-9 w-9" />
              <span className="text-xs font-medium">Upload business backcover</span>
            </div>
          )}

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
              <span>{draft.backcoverURL ? 'Change backcover' : 'Upload backcover'}</span>
            </button>
          </div>
        </div>

        {/* Separated Logo + Identity Row (no overlap with backcover) */}
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="relative shrink-0">
              {showLogo ? (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewImage({
                      src: draft.logoURL,
                      alt: `${displayName} logo`,
                      shape: 'circle',
                    })
                  }
                  aria-label={`View ${displayName} logo`}
                  className="flex h-24 w-24 cursor-zoom-in items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-2xl font-bold text-white shadow-sm transition hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-black sm:h-28 sm:w-28"
                >
                  <img
                    src={draft.logoURL}
                    alt={`${displayName} logo`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="h-full w-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-2xl font-bold text-white shadow-sm sm:h-28 sm:w-28">
                  {getInitials(displayName)}
                </div>
              )}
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
                className="absolute right-0 bottom-0 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow-sm transition hover:bg-black disabled:opacity-60"
              >
                {uploadingTarget === 'logo' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </button>
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {displayName}
              </h2>
              {metaParts.length > 0 && (
                <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
              )}
            </div>

            {!editing && (
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setEditing(true);
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit profile</span>
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {savedBanner && (
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
              <Check className="h-3.5 w-3.5" />
              <span>Saved</span>
            </div>
          )}
        </div>
      </div>

      {/* Structured Business Profile Content */}
      <div className="mx-auto mt-6 w-full max-w-5xl space-y-5 px-4 sm:px-6 lg:px-8">
        {editing ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="mb-4 border-b border-slate-100 pb-3 font-display text-base font-bold text-slate-900">
              Edit business details
            </h3>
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
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* About */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 className="font-display text-base font-bold text-slate-900">About</h3>
              {draft.description ? (
                <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{draft.description}</p>
              ) : (
                <p className="mt-2.5 text-xs text-slate-500">
                  No business description added yet.
                </p>
              )}
            </div>

            {/* Contact Details */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 className="font-display text-base font-bold text-slate-900">Contact details</h3>
              <div className="mt-3 space-y-2.5 text-sm text-slate-700">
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
                {!draft.category &&
                  !draft.address &&
                  !draft.phone &&
                  !draft.email &&
                  !draft.website && (
                    <p className="text-xs text-slate-500">No contact information added yet.</p>
                  )}
              </div>
            </div>
          </div>
        )}

        {/* Posted Listings */}
        {gigs.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="mb-3 border-b border-slate-100 pb-3 font-display text-base font-bold text-slate-900">
              Listings
            </h3>
            <div className="divide-y divide-slate-100">
              {gigs.map((gig) => (
                <div key={gig.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h4 className="font-display text-sm font-bold text-slate-900">{gig.title}</h4>
                      {(gig.category || gig.location) && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {[gig.category, gig.location].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    {gig.price && (
                      <span className="shrink-0 font-display text-sm font-bold text-emerald-700 tabular-nums">
                        {gig.price}
                      </span>
                    )}
                  </div>
                  {gig.description && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {gig.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Profile Privacy Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {draft.isPrivate ? (
                <Lock className="h-4 w-4 shrink-0 text-slate-700" />
              ) : (
                <Globe className="h-4 w-4 shrink-0 text-emerald-700" />
              )}
              <h3 className="font-display text-base font-bold text-slate-900">
                {draft.isPrivate ? 'Private profile' : 'Public profile'}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {draft.isPrivate
                ? 'Other users can only view your backcover, logo, name, and trade. Details and listings are hidden.'
                : 'Other users can view your full business profile, contact details, and listings.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.isPrivate}
            aria-label="Make business profile private"
            disabled={togglingPrivacy}
            onClick={() => void handleTogglePrivacy()}
            className={`relative inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-xs font-semibold whitespace-nowrap transition disabled:opacity-60 ${
              draft.isPrivate
                ? 'border-slate-900 bg-slate-900 text-white hover:bg-black'
                : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            {togglingPrivacy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>{draft.isPrivate ? 'Private' : 'Make private'}</span>
          </button>
        </div>

        {settingsSlot && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            {settingsSlot}
          </div>
        )}
      </div>

      <ImageLightbox image={previewImage} onClose={() => setPreviewImage(null)} />
    </section>
  );
}
