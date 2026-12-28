import React, { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Check,
  ExternalLink,
  Globe,
  ImageUp,
  Lock,
  Mail,
  MapPin,
  Maximize2,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import { GIG_TRADES } from './GigTradeLocationPopup';
import { ToolsWallpaper } from './ToolsWallpaper';
import { createEmptySocialLink, type SeekerSocialLink } from './SeekerProfileCard';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';
import { FullScreenImageModal } from './FullScreenImageModal';

export interface BusinessProfileData {
  businessName: string;
  logoURL: string;
  backcoverURL: string;
  phone: string;
  email: string;
  website?: string;
  address: string;
  addressLat?: number;
  addressLng?: number;
  socialLinks: SeekerSocialLink[];
  workTrade: string;
  isLocked: boolean;
  updatedAt?: string;
}

export interface BusinessGigSummary {
  id: string;
  title: string;
  category: string;
  priceLabel: string;
  locationLabel: string;
}

interface BusinessProfileCardProps {
  initialProfile: BusinessProfileData;
  myGigs?: BusinessGigSummary[];
  onEditGig?: (gigId: string) => void;
  onDeleteGig?: (gigId: string) => Promise<void> | void;
  onSaveProfile: (profile: BusinessProfileData) => Promise<void> | void;
  onPlaySound?: () => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'B').slice(0, 2).toUpperCase();
}

function sanitizeHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

function readAndResizeImage(
  file: File,
  maxDimension: number,
  onDone: (dataUrl: string) => void,
  onError: (msg: string) => void
) {
  const reader = new FileReader();
  reader.onload = () => {
    const result = typeof reader.result === 'string' ? reader.result : '';
    if (!result) {
      onError('Could not read the selected image.');
      return;
    }
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onDone(result);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      onDone(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => onError('Invalid image file.');
    img.src = result;
  };
  reader.onerror = () => onError('Could not read the selected image.');
  reader.readAsDataURL(file);
}

export function BusinessProfileCard({
  initialProfile,
  myGigs = [],
  onEditGig,
  onDeleteGig,
  onSaveProfile,
  onPlaySound,
}: BusinessProfileCardProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingGigId, setDeletingGigId] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState(initialProfile.businessName);
  const [logoURL, setLogoURL] = useState(initialProfile.logoURL);
  const [backcoverURL, setBackcoverURL] = useState(initialProfile.backcoverURL);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [email, setEmail] = useState(initialProfile.email);
  const [website, setWebsite] = useState(initialProfile.website || '');
  const [address, setAddress] = useState(initialProfile.address);
  const [addressCoords, setAddressCoords] = useState<{ lat: number; lng: number } | null>(
    typeof initialProfile.addressLat === 'number' && typeof initialProfile.addressLng === 'number'
      ? { lat: initialProfile.addressLat, lng: initialProfile.addressLng }
      : null
  );
  const [socialLinks, setSocialLinks] = useState<SeekerSocialLink[]>(
    initialProfile.socialLinks.length > 0 ? initialProfile.socialLinks : [createEmptySocialLink()]
  );
  const [workTrade, setWorkTrade] = useState(initialProfile.workTrade);
  const [isEditing, setIsEditing] = useState<boolean>(!initialProfile.businessName);
  const [fullScreenTarget, setFullScreenTarget] = useState<'backcover' | 'logo' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const backcoverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBusinessName(initialProfile.businessName);
    setLogoURL(initialProfile.logoURL);
    setBackcoverURL(initialProfile.backcoverURL);
    setPhone(initialProfile.phone);
    setEmail(initialProfile.email);
    setWebsite(initialProfile.website || '');
    setAddress(initialProfile.address);
    setAddressCoords(
      typeof initialProfile.addressLat === 'number' && typeof initialProfile.addressLng === 'number'
        ? { lat: initialProfile.addressLat, lng: initialProfile.addressLng }
        : null
    );
    setSocialLinks(
      initialProfile.socialLinks.length > 0
        ? initialProfile.socialLinks
        : [createEmptySocialLink()]
    );
    setWorkTrade(initialProfile.workTrade);
    if (!initialProfile.businessName) {
      setIsEditing(true);
    }
  }, [initialProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onPlaySound?.();
    setError('');

    const cleanName = businessName.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim();
    const cleanWebsite = website.trim();
    const cleanAddress = address.trim();
    const cleanTrade = workTrade.trim();

    if (!cleanName) {
      setError('Please enter your business name.');
      return;
    }
    if (!cleanPhone && !cleanEmail) {
      setError('Please enter contact information (phone number or email).');
      return;
    }
    if (cleanWebsite && !sanitizeHref(cleanWebsite)) {
      setError('Please enter a valid website link (e.g. https://yourbusiness.com).');
      return;
    }
    if (!cleanTrade) {
      setError('Please choose your work trade.');
      return;
    }

    const cleanLinks = socialLinks
      .map((l) => ({
        ...l,
        platform: l.platform.trim(),
        url: l.url.trim(),
      }))
      .filter((l) => l.url || l.platform);

    const payload: BusinessProfileData = {
      businessName: cleanName,
      logoURL: logoURL.trim(),
      backcoverURL: backcoverURL.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      website: cleanWebsite,
      address: cleanAddress,
      ...(addressCoords ? { addressLat: addressCoords.lat, addressLng: addressCoords.lng } : {}),
      socialLinks: cleanLinks,
      workTrade: cleanTrade,
      isLocked: false,
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      await onSaveProfile(payload);
      setIsEditing(false);
    } catch (err: any) {
      setError(err?.message || 'Could not save business profile right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlockToEdit = () => {
    onPlaySound?.();
    setError('');
    if (socialLinks.length === 0) setSocialLinks([createEmptySocialLink()]);
    setIsEditing(true);
  };

  if (!isEditing) {
    const savedLinks = socialLinks.filter((l) => l.url.trim());
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-white">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-slate-900" />
            <h2 className="font-display text-sm font-bold text-slate-900">Business Profile</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Active
            </span>
          </div>
          <button
            type="button"
            onClick={handleUnlockToEdit}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 shadow-xs transition hover:bg-slate-50 active:scale-95 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit profile
          </button>
        </div>

        <div className="flex-1 overflow-y-auto pb-10">
          {/* Clickable Backcover Banner — opens in full screen */}
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              setFullScreenTarget('backcover');
            }}
            title="Tap to view backcover in full screen"
            aria-label="View backcover in full screen"
            className="group relative block h-44 w-full overflow-hidden bg-slate-900 text-left cursor-pointer"
          >
            {backcoverURL ? (
              <img
                src={backcoverURL}
                alt={`${businessName} backcover`}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
              />
            ) : (
              <ToolsWallpaper />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm backdrop-blur-md transition group-hover:bg-black/80">
              <Maximize2 className="h-3 w-3" />
              Full screen
            </span>
          </button>

          <div className="relative mx-auto w-full max-w-xl space-y-4 px-5 pb-5">
            {/* Overlapping Business Logo (tap to view full screen) + Name */}
            <div className="-mt-10 flex items-end gap-3.5">
              <button
                type="button"
                onClick={() => {
                  onPlaySound?.();
                  setFullScreenTarget('logo');
                }}
                title="Tap to view business profile picture logo in full screen"
                aria-label="View business logo in full screen"
                className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-4 border-white bg-slate-900 text-left text-white shadow-lg transition hover:ring-2 hover:ring-black"
              >
                {logoURL ? (
                  <img
                    src={logoURL}
                    alt={businessName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-xl font-bold">{getInitials(businessName)}</span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                  <Maximize2 className="h-4 w-4 text-white" />
                </span>
              </button>
              <div className="min-w-0 flex-1 pt-10">
                <h2 className="truncate font-display text-base font-bold text-slate-900">
                  {businessName}
                </h2>
                <p className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                  <Briefcase className="h-3 w-3 text-black" />
                  {workTrade}
                </p>
              </div>
            </div>

            {/* Contact information */}
            <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
              <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Contact Information
              </p>
              {phone && (
                <p className="flex items-center gap-2 text-xs text-slate-800">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span>{phone}</span>
                </p>
              )}
              {email && (
                <p className="flex items-center gap-2 text-xs text-slate-800">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span className="truncate">{email}</span>
                </p>
              )}
              {website && (
                <div className="flex items-center gap-2 text-xs text-slate-800">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-black" />
                  {sanitizeHref(website) ? (
                    <a
                      href={sanitizeHref(website)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-w-0 items-center gap-1 truncate font-medium text-emerald-700 hover:underline"
                    >
                      <span className="truncate">{website}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="truncate">{website}</span>
                  )}
                </div>
              )}
              {address && (
                <p className="flex items-center gap-2 text-xs text-slate-800">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span>{address}</span>
                </p>
              )}
            </div>

            {/* Optional social media links */}
            {savedLinks.length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Social Media Links
                </p>
                <div className="space-y-1">
                  {savedLinks.map((link) => {
                    const safeUrl = sanitizeHref(link.url);
                    return (
                      <div key={link.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-700">
                          {link.platform || 'Link'}
                        </span>
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-[200px] items-center gap-1 truncate text-emerald-700 hover:underline"
                          >
                            <span className="truncate">{link.url}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="truncate text-slate-600">{link.url}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Business's Posted GiGs (Edit / Delete) */}
            {myGigs.length > 0 && (
              <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Your Gig Posts ({myGigs.length})
                </p>
                <div className="space-y-2">
                  {myGigs.map((g) => (
                    <div
                      key={g.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white p-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-slate-900">{g.title}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {g.category}
                          {g.priceLabel ? ` · ${g.priceLabel}` : ''}
                          {g.locationLabel ? ` · ${g.locationLabel}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {onEditGig && (
                          <button
                            type="button"
                            onClick={() => {
                              onPlaySound?.();
                              onEditGig(g.id);
                            }}
                            aria-label={`Edit ${g.title}`}
                            className="inline-flex h-7 items-center gap-1 rounded-lg bg-black px-2 text-[11px] font-semibold text-white hover:bg-slate-800"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                        )}
                        {onDeleteGig && (
                          confirmDeleteId === g.id ? (
                            <button
                              type="button"
                              disabled={deletingGigId === g.id}
                              onClick={async () => {
                                onPlaySound?.();
                                setDeletingGigId(g.id);
                                try {
                                  await onDeleteGig(g.id);
                                  setConfirmDeleteId(null);
                                } finally {
                                  setDeletingGigId(null);
                                }
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-red-600 px-2 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                onPlaySound?.();
                                setConfirmDeleteId(g.id);
                              }}
                              aria-label={`Delete ${g.title}`}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        </div>

        {fullScreenTarget && (
          <FullScreenImageModal
            title={businessName}
            subtitle={workTrade || 'Business Profile'}
            primary={{
              label: 'Backcover',
              imageUrl: backcoverURL || undefined,
              fallbackKind: 'backcover',
            }}
            secondary={{
              label: 'Profile Logo',
              imageUrl: logoURL || undefined,
              fallbackText: getInitials(businessName),
              fallbackKind: 'logo',
            }}
            initialActive={fullScreenTarget === 'logo' ? 'secondary' : 'primary'}
            onClose={() => setFullScreenTarget(null)}
            onPlaySound={onPlaySound}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">Edit Business Profile</h2>
          <p className="text-[11px] text-slate-500">
            Update your logo, backcover, services, and contact details anytime
          </p>
        </div>
        {initialProfile.businessName && (
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              setIsEditing(false);
              setError('');
            }}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>

      <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto pb-10">
        {/* Backcover Banner Upload (ONLY in business profile) */}
        <input
          ref={backcoverInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setError('');
            readAndResizeImage(file, 960, (url) => setBackcoverURL(url), setError);
          }}
          className="hidden"
        />
        <input
          ref={logoInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setError('');
            readAndResizeImage(file, 360, (url) => setLogoURL(url), setError);
          }}
          className="hidden"
        />

        <div className="relative h-44 w-full overflow-hidden bg-slate-900">
          {backcoverURL ? (
            <img
              src={backcoverURL}
              alt="Business backcover preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <ToolsWallpaper />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
          <div className="absolute right-3 bottom-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                backcoverInputRef.current?.click();
              }}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-white/95 px-2.5 text-[11px] font-semibold text-black shadow-sm transition hover:bg-white"
            >
              <ImageUp className="h-3 w-3" />
              {backcoverURL ? 'Change backcover' : 'Upload backcover'}
            </button>
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl space-y-4 px-5">
          {/* Overlapping Business Logo Upload */}
          <div className="-mt-12 flex items-end gap-3">
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                logoInputRef.current?.click();
              }}
              className="group relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-slate-900 text-white shadow-lg"
            >
              {logoURL ? (
                <img
                  src={logoURL}
                  alt={businessName || 'Business logo'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Building2 className="h-7 w-7 text-white" />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                <ImageUp className="h-4 w-4 text-white" />
              </span>
            </button>
            <div className="pb-1">
              <button
                type="button"
                onClick={() => {
                  onPlaySound?.();
                  logoInputRef.current?.click();
                }}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-900 shadow-xs transition hover:border-black hover:bg-slate-50"
              >
                <ImageUp className="h-3 w-3 text-black" />
                {logoURL ? 'Change business logo' : 'Upload business logo'}
              </button>
            </div>
          </div>

          {/* Contact Information */}
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-bold text-slate-800">Business &amp; Contact Information</p>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Business name *"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-black"
            />
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-black"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Business email"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-black"
              />
            </div>
            <input
              type="text"
              inputMode="url"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="Business website link (e.g. https://yourbusiness.com, optional)"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-black"
            />
            <div className="space-y-1">
              <LocationAutocompleteInput
                value={address}
                onChange={(val) => {
                  setAddress(val);
                  if (!val.trim()) setAddressCoords(null);
                }}
                onSelectLocation={(loc) => {
                  setAddress(loc.label);
                  setAddressCoords({ lat: loc.lat, lng: loc.lng });
                }}
                placeholder="Business address or area (type for suggestions or Auto)"
                ariaLabel="Business address or area"
                showAutoButton={true}
                onPlaySound={onPlaySound}
              />
              {addressCoords && (
                <p className="flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                  <MapPin className="h-3 w-3 shrink-0" />
                  Location pinned ({addressCoords.lat.toFixed(4)}, {addressCoords.lng.toFixed(4)})
                </p>
              )}
            </div>
          </div>

          {/* Social Media Links (Optional, add more) */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold text-slate-800">
                Social Media Links <span className="font-normal text-slate-500">(optional)</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  onPlaySound?.();
                  setSocialLinks((prev) => [...prev, createEmptySocialLink()]);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-black hover:underline"
              >
                <Plus className="h-3 w-3" />
                Add link
              </button>
            </div>

            {socialLinks.map((link, idx) => (
              <div key={link.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={link.platform}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSocialLinks((prev) =>
                      prev.map((item) => (item.id === link.id ? { ...item, platform: val } : item))
                    );
                  }}
                  placeholder="Platform"
                  className="h-8 w-24 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-900 outline-none focus:border-black"
                />
                <input
                  type="text"
                  value={link.url}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSocialLinks((prev) =>
                      prev.map((item) => (item.id === link.id ? { ...item, url: val } : item))
                    );
                  }}
                  placeholder="https://..."
                  className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] text-slate-900 outline-none focus:border-black"
                />
                {socialLinks.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove social link ${idx + 1}`}
                    onClick={() =>
                      setSocialLinks((prev) => prev.filter((item) => item.id !== link.id))
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Choose Work Trade */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-bold text-slate-800">Work Trade *</p>
            <select
              required
              value={workTrade}
              onChange={(e) => setWorkTrade(e.target.value)}
              aria-label="Choose business work trade"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 outline-none focus:border-black"
            >
              <option value="">Select your business work trade...</option>
              {GIG_TRADES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 pt-2">
            {initialProfile.businessName && (
              <button
                type="button"
                onClick={() => {
                  onPlaySound?.();
                  setIsEditing(false);
                  setError('');
                }}
                className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <Check className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
