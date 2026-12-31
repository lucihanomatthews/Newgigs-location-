import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  Clock,
  Eye,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  collection,
  db,
  doc,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';
import { uploadProfilePictureToStorage } from '../lib/supabase';

export interface BusinessProfileData {
  businessName: string;
  category: string;
  location: string;
  description: string;
  logoUrl: string;
  backcoverUrl: string;
  contactEmail: string;
  phone: string;
  address: string;
  website: string;
  hours: string;
  contactPrivate: boolean;
  updatedAt?: string;
}

interface OtherBusinessRecord {
  uid: string;
  profile: BusinessProfileData;
}

interface BusinessProfileViewProps {
  user: AppAuthUser;
  busy: boolean;
  onSignOut: () => Promise<void>;
}

const DEFAULT_PROFILE = (email: string): BusinessProfileData => ({
  businessName: '',
  category: '',
  location: '',
  description: '',
  logoUrl: '',
  backcoverUrl: '',
  contactEmail: email || '',
  phone: '',
  address: '',
  website: '',
  hours: '',
  contactPrivate: false,
});

function normalizeWebsiteHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function readProfileFromDoc(data: any, fallbackEmail = ''): BusinessProfileData {
  const bp = data?.businessProfile && typeof data.businessProfile === 'object' ? data.businessProfile : {};
  return {
    businessName: typeof bp.businessName === 'string' ? bp.businessName : (typeof data?.businessName === 'string' ? data.businessName : ''),
    category: typeof bp.category === 'string' ? bp.category : '',
    location: typeof bp.location === 'string' ? bp.location : '',
    description: typeof bp.description === 'string' ? bp.description : '',
    logoUrl: typeof bp.logoUrl === 'string' ? bp.logoUrl : '',
    backcoverUrl: typeof bp.backcoverUrl === 'string' ? bp.backcoverUrl : '',
    contactEmail: typeof bp.contactEmail === 'string' ? bp.contactEmail : fallbackEmail,
    phone: typeof bp.phone === 'string' ? bp.phone : '',
    address: typeof bp.address === 'string' ? bp.address : '',
    website: typeof bp.website === 'string' ? bp.website : '',
    hours: typeof bp.hours === 'string' ? bp.hours : '',
    contactPrivate: Boolean(bp.contactPrivate),
    updatedAt: typeof bp.updatedAt === 'string' ? bp.updatedAt : undefined,
  };
}

function hasAnyBusinessInfo(p: BusinessProfileData): boolean {
  return Boolean(
    p.businessName.trim() ||
      p.category.trim() ||
      p.location.trim() ||
      p.description.trim() ||
      p.logoUrl.trim() ||
      p.backcoverUrl.trim()
  );
}

function compressCoverImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const maxWidth = 1280;
        const maxHeight = 640;
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function BusinessProfileView({ user, busy, onSignOut }: BusinessProfileViewProps) {
  const [profile, setProfile] = useState<BusinessProfileData>(() => DEFAULT_PROFILE(user.email));
  const [draft, setDraft] = useState<BusinessProfileData>(() => DEFAULT_PROFILE(user.email));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [editing, setEditing] = useState(false);
  const [previewAsUser, setPreviewAsUser] = useState(false);
  const [coverBroken, setCoverBroken] = useState(false);
  const [logoBroken, setLogoBroken] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [otherBusinesses, setOtherBusinesses] = useState<OtherBusinessRecord[]>([]);
  const [selectedOtherUid, setSelectedOtherUid] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const editingRef = useRef(editing);
  editingRef.current = editing;

  useEffect(() => {
    setCoverBroken(false);
  }, [profile.backcoverUrl, draft.backcoverUrl, selectedOtherUid]);

  useEffect(() => {
    setLogoBroken(false);
  }, [profile.logoUrl, draft.logoUrl, selectedOtherUid]);

  useEffect(() => {
    const userRef = doc(db, 'users', user.uid);
    const unsub = onSnapshot(userRef, (snap) => {
      if (snap.exists()) {
        const loaded = readProfileFromDoc(snap.data(), user.email);
        setProfile(loaded);
        if (!editingRef.current) {
          setDraft(loaded);
        }
      } else {
        const initial = DEFAULT_PROFILE(user.email);
        setProfile(initial);
        if (!editingRef.current) {
          setDraft(initial);
        }
      }
      setLoading(false);
    });
    return () => unsub();
  }, [user.uid, user.email]);

  useEffect(() => {
    const usersCol = collection(db, 'users');
    const unsub = onSnapshot(usersCol, (snap) => {
      const list: OtherBusinessRecord[] = [];
      snap.docs.forEach((d) => {
        if (d.id === user.uid) return;
        const p = readProfileFromDoc(d.data(), '');
        if (hasAnyBusinessInfo(p)) {
          list.push({ uid: d.id, profile: p });
        }
      });
      setOtherBusinesses(list);
      setSelectedOtherUid((prev) =>
        prev && list.some((b) => b.uid === prev) ? prev : null
      );
    });
    return () => unsub();
  }, [user.uid]);

  const viewingOther = selectedOtherUid
    ? otherBusinesses.find((b) => b.uid === selectedOtherUid) || null
    : null;

  const isOwnerView = !viewingOther && !previewAsUser;
  const activeProfile = viewingOther ? viewingOther.profile : editing ? draft : profile;
  const hideContactForViewer = !isOwnerView && activeProfile.contactPrivate;

  const persistProfile = async (next: BusinessProfileData, successMessage?: string) => {
    setSaving(true);
    setFeedback(null);
    try {
      const payload: BusinessProfileData = {
        ...next,
        businessName: next.businessName.trim(),
        category: next.category.trim(),
        location: next.location.trim(),
        description: next.description.trim(),
        contactEmail: next.contactEmail.trim(),
        phone: next.phone.trim(),
        address: next.address.trim(),
        website: next.website.trim(),
        hours: next.hours.trim(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(
        doc(db, 'users', user.uid),
        {
          email: user.email,
          businessProfile: payload,
        },
        { merge: true }
      );
      setProfile(payload);
      setDraft(payload);
      if (successMessage) {
        setFeedback({ type: 'ok', text: successMessage });
      }
      return true;
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not save business profile.' });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await persistProfile(draft, 'Business profile saved.');
    if (ok) {
      setEditing(false);
    }
  };

  const handleTogglePrivacy = async () => {
    const nextValue = !profile.contactPrivate;
    const next = { ...profile, contactPrivate: nextValue };
    setDraft((prev) => ({ ...prev, contactPrivate: nextValue }));
    await persistProfile(
      next,
      nextValue
        ? 'Contact information is now private.'
        : 'Contact information is now visible to other users.'
    );
  };

  const handleCoverSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'err', text: 'Please select an image file.' });
      return;
    }
    setUploadingCover(true);
    setFeedback(null);
    try {
      const dataUrl = await compressCoverImage(file);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'business_cover.jpg');
      setCoverBroken(false);
      if (editing) {
        setDraft((prev) => ({ ...prev, backcoverUrl: uploadedUrl }));
      } else {
        await persistProfile({ ...profile, backcoverUrl: uploadedUrl }, 'Backcover updated.');
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not upload backcover.' });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleRemoveCover = async () => {
    if (editing) {
      setDraft((prev) => ({ ...prev, backcoverUrl: '' }));
      return;
    }
    await persistProfile({ ...profile, backcoverUrl: '' }, 'Backcover removed.');
  };

  const handleLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'err', text: 'Please select an image file.' });
      return;
    }
    setUploadingLogo(true);
    setFeedback(null);
    try {
      const dataUrl = await compressCoverImage(file);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'business_logo.jpg');
      setLogoBroken(false);
      setCoverBroken(false);
      if (editing) {
        setDraft((prev) => ({
          ...prev,
          logoUrl: uploadedUrl,
          backcoverUrl: uploadedUrl,
        }));
      } else {
        await persistProfile(
          { ...profile, logoUrl: uploadedUrl, backcoverUrl: uploadedUrl },
          'Profile logo uploaded and set as backcover.'
        );
      }
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not upload logo.' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUseLogoAsCover = async () => {
    const sourceLogo = editing ? draft.logoUrl : profile.logoUrl;
    if (!sourceLogo) return;
    setCoverBroken(false);
    if (editing) {
      setDraft((prev) => ({ ...prev, backcoverUrl: sourceLogo }));
      return;
    }
    await persistProfile(
      { ...profile, backcoverUrl: sourceLogo },
      'Profile logo set as backcover.'
    );
  };

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="flex items-center gap-2 rounded-2xl bg-white/95 px-5 py-3.5 text-sm font-medium text-slate-600 shadow-sm backdrop-blur-md">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          <span>Loading profile…</span>
        </div>
      </div>
    );
  }

  const displayName = activeProfile.businessName || (viewingOther ? 'Business profile' : user.displayName || 'Your business');
  const displayMeta = [activeProfile.category, activeProfile.location].filter(Boolean);
  const safeWebsite = normalizeWebsiteHref(activeProfile.website);
  const hasContactDetails = Boolean(
    activeProfile.phone ||
      activeProfile.contactEmail ||
      activeProfile.address ||
      activeProfile.website ||
      activeProfile.hours
  );
  const showCoverImage = Boolean(activeProfile.backcoverUrl) && !coverBroken;
  const showLogoImage = Boolean(activeProfile.logoUrl) && !logoBroken;
  const logoMatchesCover = Boolean(activeProfile.logoUrl) && activeProfile.logoUrl === activeProfile.backcoverUrl;

  return (
    <div className="mx-auto w-full max-w-3xl px-3 pt-4 pb-8 sm:px-5 sm:pt-6">
      {otherBusinesses.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-white/95 p-1.5 shadow-sm backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              setSelectedOtherUid(null);
              setFeedback(null);
            }}
            className={`min-h-[38px] whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition ${
              !viewingOther
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            My business
          </button>
          {otherBusinesses.map((biz) => {
            const active = selectedOtherUid === biz.uid;
            return (
              <button
                key={biz.uid}
                type="button"
                onClick={() => {
                  setEditing(false);
                  setSelectedOtherUid(biz.uid);
                  setFeedback(null);
                }}
                className={`min-h-[38px] max-w-[180px] truncate whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {biz.profile.businessName || 'Business'}
              </button>
            );
          })}
        </div>
      )}

      <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur-md">
        {/* Backcover Banner */}
        <div className="relative h-48 w-full overflow-hidden bg-slate-900 sm:h-60">
          {showCoverImage ? (
            <img
              src={activeProfile.backcoverUrl}
              alt={`${displayName} backcover`}
              referrerPolicy="no-referrer"
              onError={() => setCoverBroken(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="relative h-full w-full bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-800"
            >
              <svg
                className="h-full w-full opacity-20"
                xmlns="http://www.w3.org/2000/svg"
                preserveAspectRatio="none"
                viewBox="0 0 800 320"
              >
                <defs>
                  <pattern
                    id="cover-grid"
                    width="40"
                    height="40"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      stroke="white"
                      strokeWidth="0.7"
                    />
                  </pattern>
                </defs>
                <rect width="800" height="320" fill="url(#cover-grid)" />
                <circle cx="670" cy="60" r="140" fill="rgba(16,185,129,0.22)" />
                <circle cx="120" cy="280" r="110" fill="rgba(255,255,255,0.08)" />
              </svg>
            </div>
          )}

          {/* Measured scrim for WCAG AA text legibility over cover media */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/10"
          />

          {/* Owner cover & logo upload controls */}
          {!viewingOther && !previewAsUser && (
            <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center justify-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleCoverSelected(e)}
                className="sr-only"
              />
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleLogoSelected(e)}
                className="sr-only"
              />
              <button
                type="button"
                disabled={uploadingLogo || uploadingCover || saving}
                onClick={() => logoInputRef.current?.click()}
                aria-label="Upload profile logo as backcover"
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600/90 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-emerald-600 disabled:opacity-60"
              >
                {uploadingLogo ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <span>Logo as cover</span>
              </button>
              <button
                type="button"
                disabled={uploadingCover || uploadingLogo || saving}
                onClick={() => fileInputRef.current?.click()}
                aria-label={activeProfile.backcoverUrl ? 'Change backcover' : 'Add backcover'}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-black/55 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/75 disabled:opacity-60"
              >
                {uploadingCover ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
                <span>{activeProfile.backcoverUrl ? 'Cover' : 'Add cover'}</span>
              </button>
              {activeProfile.backcoverUrl && (
                <button
                  type="button"
                  disabled={uploadingCover || uploadingLogo || saving}
                  onClick={() => void handleRemoveCover()}
                  aria-label="Remove backcover"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-md transition hover:bg-red-600/90 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Backcover title lockup */}
          <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-4 p-5 sm:p-6">
            <div className="flex min-w-0 items-end gap-3.5">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/95 text-slate-900 shadow-md sm:h-16 sm:w-16">
                {showLogoImage ? (
                  <img
                    src={activeProfile.logoUrl}
                    alt={`${displayName} logo`}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoBroken(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Building2 className="h-6 w-6 text-emerald-700" strokeWidth={2} />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h1 className="font-display truncate text-xl font-bold tracking-tight text-white sm:text-2xl">
                  {displayName}
                </h1>
                {displayMeta.length > 0 ? (
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-medium text-white/85 sm:text-sm">
                    {displayMeta.map((item, idx) => (
                      <React.Fragment key={item + idx}>
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span className="truncate">{item}</span>
                      </React.Fragment>
                    ))}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs font-medium text-white/75">
                    {viewingOther ? 'Business profile' : 'Add your business details below'}
                  </p>
                )}
              </div>
            </div>

            {!viewingOther && !previewAsUser && activeProfile.logoUrl && !logoMatchesCover && (
              <button
                type="button"
                disabled={saving || uploadingLogo || uploadingCover}
                onClick={() => void handleUseLogoAsCover()}
                className="min-h-[36px] shrink-0 whitespace-nowrap rounded-lg bg-white/95 px-3 text-[11px] font-semibold text-slate-900 shadow-sm transition hover:bg-white disabled:opacity-60"
              >
                Use logo as cover
              </button>
            )}
          </div>
        </div>

        {/* Owner Action Bar */}
        {!viewingOther && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 sm:px-6">
            <div className="inline-flex items-center rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setPreviewAsUser(false);
                }}
                className={`min-h-[36px] whitespace-nowrap rounded-md px-3 text-xs font-semibold transition ${
                  !previewAsUser
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Owner view
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraft(profile);
                  setPreviewAsUser(true);
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition ${
                  previewAsUser
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Preview as user</span>
              </button>
            </div>

            {!previewAsUser && !editing && (
              <button
                type="button"
                onClick={() => {
                  setDraft(profile);
                  setEditing(true);
                  setFeedback(null);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit profile</span>
              </button>
            )}
          </div>
        )}

        {/* Privacy Notice Banner in Preview / Visitor View */}
        {previewAsUser && !viewingOther && (
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-2.5 text-xs text-slate-600 sm:px-6">
            <span>
              Viewing as other app users see your page.{' '}
              {profile.contactPrivate
                ? 'Contact information is hidden.'
                : 'Contact information is visible.'}
            </span>
          </div>
        )}

        {/* Inline Feedback */}
        {feedback && (
          <div
            className={`mx-5 mt-4 flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-xs font-medium sm:mx-6 ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-red-50 text-red-700'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {feedback.type === 'ok' && <Check className="h-3.5 w-3.5 shrink-0" />}
              {feedback.text}
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main Body */}
        {editing && !viewingOther ? (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-6 p-5 sm:p-6">
            <div className="grid gap-6 md:grid-cols-2">
              {/* Business Information Form */}
              <div className="space-y-3.5">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Business information
                </h2>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Business name
                  </label>
                  <input
                    type="text"
                    value={draft.businessName}
                    onChange={(e) => setDraft((prev) => ({ ...prev, businessName: e.target.value }))}
                    placeholder="e.g. Oakridge Electrical"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Trade or industry
                  </label>
                  <input
                    type="text"
                    value={draft.category}
                    onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
                    placeholder="e.g. Electrical, Plumbing, Design"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    City or service area
                  </label>
                  <input
                    type="text"
                    value={draft.location}
                    onChange={(e) => setDraft((prev) => ({ ...prev, location: e.target.value }))}
                    placeholder="e.g. Cape Town, South Africa"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    About the business
                  </label>
                  <textarea
                    rows={4}
                    value={draft.description}
                    onChange={(e) => setDraft((prev) => ({ ...prev, description: e.target.value }))}
                    placeholder="Describe what your business offers, experience, and services."
                    className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>

              {/* Contact Information Form */}
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    Contact information
                  </h2>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.contactPrivate}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, contactPrivate: !prev.contactPrivate }))
                    }
                    className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition ${
                      draft.contactPrivate
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {draft.contactPrivate ? (
                      <>
                        <Lock className="h-3 w-3" />
                        <span>Private</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3 w-3" />
                        <span>Public</span>
                      </>
                    )}
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-slate-500">
                  {draft.contactPrivate
                    ? 'Private is on: other users can only see your business information, not these contact details.'
                    : 'Public is on: other users can see both your business and contact information.'}
                </p>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Phone number
                  </label>
                  <input
                    type="tel"
                    value={draft.phone}
                    onChange={(e) => setDraft((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="e.g. +27 21 555 0142"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Contact email
                  </label>
                  <input
                    type="email"
                    value={draft.contactEmail}
                    onChange={(e) => setDraft((prev) => ({ ...prev, contactEmail: e.target.value }))}
                    placeholder="hello@yourbusiness.com"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Website
                  </label>
                  <input
                    type="text"
                    value={draft.website}
                    onChange={(e) => setDraft((prev) => ({ ...prev, website: e.target.value }))}
                    placeholder="e.g. yourbusiness.com"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Address
                  </label>
                  <input
                    type="text"
                    value={draft.address}
                    onChange={(e) => setDraft((prev) => ({ ...prev, address: e.target.value }))}
                    placeholder="Street address or suite"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Business hours
                  </label>
                  <input
                    type="text"
                    value={draft.hours}
                    onChange={(e) => setDraft((prev) => ({ ...prev, hours: e.target.value }))}
                    placeholder="e.g. Mon–Fri, 08:00–17:00"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setDraft(profile);
                  setEditing(false);
                }}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save profile</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5 sm:p-6">
            <div className="grid gap-8 md:grid-cols-[1.15fr_1fr]">
              {/* Business Information Display */}
              <section aria-labelledby="biz-info-heading">
                <h2
                  id="biz-info-heading"
                  className="font-display text-sm font-bold text-slate-900"
                >
                  About
                </h2>

                {activeProfile.description ? (
                  <p className="mt-2.5 max-w-prose whitespace-pre-line text-sm leading-relaxed text-slate-700">
                    {activeProfile.description}
                  </p>
                ) : (
                  <p className="mt-2.5 text-sm text-slate-400">
                    {isOwnerView
                      ? 'No business description added yet. Select Edit profile to share what your business does.'
                      : 'No business description provided yet.'}
                  </p>
                )}

                {(activeProfile.category || activeProfile.location) && (
                  <dl className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-sm">
                    {activeProfile.category && (
                      <div className="flex items-start justify-between gap-4">
                        <dt className="text-slate-500">Trade</dt>
                        <dd className="text-right font-medium text-slate-900">
                          {activeProfile.category}
                        </dd>
                      </div>
                    )}
                    {activeProfile.location && (
                      <div className="flex items-start justify-between gap-4">
                        <dt className="text-slate-500">Area</dt>
                        <dd className="text-right font-medium text-slate-900">
                          {activeProfile.location}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </section>

              {/* Contact Information Display */}
              <section
                aria-labelledby="biz-contact-heading"
                className="border-t border-slate-100 pt-6 md:border-t-0 md:border-l md:pt-0 md:pl-8"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="biz-contact-heading"
                    className="font-display text-sm font-bold text-slate-900"
                  >
                    Contact information
                  </h2>
                  {isOwnerView && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      {activeProfile.contactPrivate ? (
                        <>
                          <Lock className="h-3 w-3 text-slate-700" />
                          <span className="text-slate-700">Private</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="h-3 w-3 text-emerald-700" />
                          <span className="text-emerald-700">Public</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                {hideContactForViewer ? (
                  <div className="mt-4 flex items-start gap-3 py-2 text-sm text-slate-600">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    <div>
                      <p className="font-semibold text-slate-900">
                        Contact details are private
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        This business chose to share only its general information with other users.
                      </p>
                    </div>
                  </div>
                ) : hasContactDetails ? (
                  <ul className="mt-3 space-y-3 text-sm">
                    {activeProfile.phone && (
                      <li className="flex items-start gap-2.5">
                        <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <a
                          href={`tel:${activeProfile.phone.replace(/[^\d+]/g, '')}`}
                          className="tabular-nums text-slate-800 hover:text-emerald-700 hover:underline"
                        >
                          {activeProfile.phone}
                        </a>
                      </li>
                    )}
                    {activeProfile.contactEmail && (
                      <li className="flex items-start gap-2.5">
                        <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <a
                          href={`mailto:${activeProfile.contactEmail}`}
                          className="break-all text-slate-800 hover:text-emerald-700 hover:underline"
                        >
                          {activeProfile.contactEmail}
                        </a>
                      </li>
                    )}
                    {activeProfile.website && (
                      <li className="flex items-start gap-2.5">
                        <Globe className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        {safeWebsite ? (
                          <a
                            href={safeWebsite}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="break-all text-emerald-700 hover:underline"
                          >
                            {activeProfile.website.replace(/^https?:\/\//i, '')}
                          </a>
                        ) : (
                          <span className="break-all text-slate-800">{activeProfile.website}</span>
                        )}
                      </li>
                    )}
                    {activeProfile.address && (
                      <li className="flex items-start gap-2.5">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span className="text-slate-800">{activeProfile.address}</span>
                      </li>
                    )}
                    {activeProfile.hours && (
                      <li className="flex items-start gap-2.5">
                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <span className="tabular-nums text-slate-800">{activeProfile.hours}</span>
                      </li>
                    )}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-slate-400">
                    {isOwnerView
                      ? 'Add your phone, email, address, website, or hours so customers can reach you.'
                      : 'No contact details listed.'}
                  </p>
                )}

                {/* Direct privacy toggle for the business owner */}
                {isOwnerView && (
                  <div className="mt-6 flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        Hide contact information
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {profile.contactPrivate
                          ? 'Other users only see your business info.'
                          : 'Other users can see your contact details.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={profile.contactPrivate}
                      aria-label="Hide contact information from other users"
                      disabled={saving}
                      onClick={() => void handleTogglePrivacy()}
                      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-60 ${
                        profile.contactPrivate ? 'bg-slate-900' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                          profile.contactPrivate ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                )}
              </section>
            </div>

            {/* Account Footer */}
            {!viewingOther && (
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="truncate text-xs text-slate-500">
                  Signed in as <span className="font-medium text-slate-700">{user.email}</span>
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onSignOut()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-900 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <LogOut className="h-3.5 w-3.5" />
                  )}
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
