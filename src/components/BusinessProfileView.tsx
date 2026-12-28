import React, { useRef, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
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
}

export function BusinessProfileView({
  userEmail,
  profile,
  onSave,
}: BusinessProfileViewProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [editing, setEditing] = useState(!profile.businessName);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'logo' | 'cover' | null>(null);
  const [error, setError] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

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
      setDraft(next);
      // Persist immediately when uploading logo or backcover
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

  return (
    <section aria-label="Business profile" className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-sm">
        {/* Backcover banner */}
        <div className="relative h-44 w-full bg-gradient-to-br from-emerald-800 via-slate-800 to-slate-900 sm:h-52">
          {draft.backcoverURL ? (
            <img
              src={draft.backcoverURL}
              alt={`${displayName} backcover`}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-white/75">
              <Building2 className="h-8 w-8" />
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

          <div className="absolute right-3 bottom-3 flex items-center gap-2">
            {draft.backcoverURL && (
              <button
                type="button"
                onClick={() => void handleRemoveImage('cover')}
                aria-label="Remove backcover"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-black/60 text-white backdrop-blur-xs transition hover:bg-black/80"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              disabled={uploadingTarget === 'cover'}
              onClick={() => coverInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/95 px-3 text-xs font-semibold text-slate-900 shadow-md transition hover:bg-white disabled:opacity-60"
            >
              {uploadingTarget === 'cover' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{draft.backcoverURL ? 'Change backcover' : 'Upload backcover'}</span>
            </button>
          </div>
        </div>

        {/* Logo + Header row */}
        <div className="px-4 pb-5 sm:px-6">
          <div className="-mt-12 mb-3 flex flex-wrap items-end justify-between gap-3">
            <div className="relative">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-emerald-700 text-xl font-bold text-white shadow-md">
                {draft.logoURL ? (
                  <img
                    src={draft.logoURL}
                    alt={`${displayName} logo`}
                    referrerPolicy="no-referrer"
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
                className="absolute -right-1.5 -bottom-1.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white shadow-sm transition hover:bg-black disabled:opacity-60"
              >
                {uploadingTarget === 'logo' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            {!editing && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setEditing(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-900 transition hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit profile</span>
              </button>
            )}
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

          {!editing ? (
            <div className="space-y-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">{displayName}</h2>
                {draft.category && (
                  <p className="text-xs font-semibold text-emerald-700">{draft.category}</p>
                )}
              </div>

              {draft.description && (
                <p className="text-sm leading-relaxed text-slate-700">{draft.description}</p>
              )}

              <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                {draft.address && (
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{draft.address}</span>
                  </p>
                )}
                {draft.phone && (
                  <p className="flex items-center gap-2 tabular-nums">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{draft.phone}</span>
                  </p>
                )}
                {draft.email && (
                  <p className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>{draft.email}</span>
                  </p>
                )}
                {draft.website && (
                  <p className="flex items-center gap-2">
                    <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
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
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Industry / Trade
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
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
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Phone</label>
                  <input
                    type="tel"
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                    placeholder="+27 00 000 0000"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    value={draft.email}
                    onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                    placeholder="contact@business.com"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Website</label>
                  <input
                    type="text"
                    value={draft.website}
                    onChange={(e) => setDraft({ ...draft, website: e.target.value })}
                    placeholder="https://yourbusiness.com"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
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
                    className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Save business profile</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
