import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Camera,
  Check,
  ExternalLink,
  ImageUp,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
  User,
  UserCheck,
} from 'lucide-react';
import { GIG_TRADES } from './GigTradeLocationPopup';
import { AvatarPickerModal, type AvatarPickerMode } from './AvatarPickerModal';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';

export interface SeekerSocialLink {
  id: string;
  platform: string;
  url: string;
}

export interface SeekerExperience {
  id: string;
  role: string;
  duration: string;
  details: string;
}

export interface SeekerReference {
  id: string;
  name: string;
  relationship: string;
  contact: string;
  note: string;
}

export interface SeekerProfileData {
  fullName: string;
  photoURL: string;
  phone: string;
  email: string;
  city: string;
  socialLinks: SeekerSocialLink[];
  workTrade: string;
  experiences: SeekerExperience[];
  references: SeekerReference[];
  isLocked: boolean;
  updatedAt?: string;
}

interface SeekerProfileCardProps {
  initialProfile: SeekerProfileData;
  onSaveProfile: (profile: SeekerProfileData) => Promise<void> | void;
  onPlaySound?: () => void;
  onAvatarInteracting?: (active: boolean) => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'S').slice(0, 2).toUpperCase();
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

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyExperience(): SeekerExperience {
  return { id: makeId('exp'), role: '', duration: '', details: '' };
}

export function createEmptyReference(): SeekerReference {
  return { id: makeId('ref'), name: '', relationship: '', contact: '', note: '' };
}

export function createEmptySocialLink(): SeekerSocialLink {
  return { id: makeId('soc'), platform: '', url: '' };
}

export function SeekerProfileCard({
  initialProfile,
  onSaveProfile,
  onPlaySound,
  onAvatarInteracting,
}: SeekerProfileCardProps) {
  const [fullName, setFullName] = useState(initialProfile.fullName);
  const [photoURL, setPhotoURL] = useState(initialProfile.photoURL);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [email, setEmail] = useState(initialProfile.email);
  const [city, setCity] = useState(initialProfile.city);
  const [socialLinks, setSocialLinks] = useState<SeekerSocialLink[]>(
    initialProfile.socialLinks.length > 0 ? initialProfile.socialLinks : [createEmptySocialLink()]
  );
  const [workTrade, setWorkTrade] = useState(initialProfile.workTrade);
  const [experiences, setExperiences] = useState<SeekerExperience[]>(
    initialProfile.experiences.length > 0 ? initialProfile.experiences : [createEmptyExperience()]
  );
  const [references, setReferences] = useState<SeekerReference[]>(
    initialProfile.references.length > 0 ? initialProfile.references : [createEmptyReference()]
  );
  const [isLocked, setIsLocked] = useState<boolean>(initialProfile.isLocked);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [photoPickerMode, setPhotoPickerMode] = useState<AvatarPickerMode | null>(null);

  useEffect(() => {
    onAvatarInteracting?.(photoPickerMode !== null);
  }, [photoPickerMode, onAvatarInteracting]);

  useEffect(() => {
    setFullName(initialProfile.fullName);
    setPhotoURL(initialProfile.photoURL);
    setPhone(initialProfile.phone);
    setEmail(initialProfile.email);
    setCity(initialProfile.city);
    setSocialLinks(
      initialProfile.socialLinks.length > 0
        ? initialProfile.socialLinks
        : [createEmptySocialLink()]
    );
    setWorkTrade(initialProfile.workTrade);
    setExperiences(
      initialProfile.experiences.length > 0
        ? initialProfile.experiences
        : [createEmptyExperience()]
    );
    setReferences(
      initialProfile.references.length > 0 ? initialProfile.references : [createEmptyReference()]
    );
    setIsLocked(initialProfile.isLocked);
  }, [initialProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onPlaySound?.();
    setError('');

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim();
    const cleanCity = city.trim();
    const cleanTrade = workTrade.trim();

    if (!cleanName) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanPhone && !cleanEmail) {
      setError('Please enter contact information (phone number or email).');
      return;
    }
    if (!cleanTrade) {
      setError('Please choose your work trade.');
      return;
    }

    const validExperiences = experiences
      .map((item) => ({
        ...item,
        role: item.role.trim(),
        duration: item.duration.trim(),
        details: item.details.trim(),
      }))
      .filter((item) => item.role && (item.details || item.duration));

    if (validExperiences.length < 1) {
      setError('Please provide at least 1 experience (role & details) supporting your trade.');
      return;
    }

    const validReferences = references
      .map((item) => ({
        ...item,
        name: item.name.trim(),
        relationship: item.relationship.trim(),
        contact: item.contact.trim(),
        note: item.note.trim(),
      }))
      .filter((item) => item.name && item.contact);

    if (validReferences.length < 1) {
      setError('Please provide at least 1 reference (name & phone/email) supporting your trade.');
      return;
    }

    const cleanLinks = socialLinks
      .map((l) => ({
        ...l,
        platform: l.platform.trim(),
        url: l.url.trim(),
      }))
      .filter((l) => l.url || l.platform);

    const payload: SeekerProfileData = {
      fullName: cleanName,
      photoURL: photoURL.trim(),
      phone: cleanPhone,
      email: cleanEmail,
      city: cleanCity,
      socialLinks: cleanLinks,
      workTrade: cleanTrade,
      experiences: validExperiences,
      references: validReferences,
      isLocked: true,
      updatedAt: new Date().toISOString(),
    };

    setSaving(true);
    try {
      await onSaveProfile(payload);
      setIsLocked(true);
    } catch (err: any) {
      setError(err?.message || 'Could not save profile right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlockToEdit = () => {
    onPlaySound?.();
    setError('');
    if (socialLinks.length === 0) setSocialLinks([createEmptySocialLink()]);
    if (experiences.length === 0) setExperiences([createEmptyExperience()]);
    if (references.length === 0) setReferences([createEmptyReference()]);
    setIsLocked(false);
  };

  if (isLocked) {
    const savedLinks = socialLinks.filter((l) => l.url.trim());
    return (
      <div className="flex h-full w-full flex-col overflow-hidden bg-white">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
            <Lock className="h-3 w-3" />
            Seeker Profile Locked
          </span>
          <button
            type="button"
            onClick={handleUnlockToEdit}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 shadow-xs transition hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit profile
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pt-5 pb-10">
          <div className="mx-auto w-full max-w-xl space-y-4">
          {/* Header photo & name (NO backcover on seeker profile) */}
          <div className="flex items-center gap-3.5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-slate-200 bg-slate-900 text-white shadow-sm">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-base font-bold">{getInitials(fullName)}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-display text-base font-bold text-slate-900">{fullName}</h2>
              <p className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                <Briefcase className="h-3 w-3 text-black" />
                {workTrade}
              </p>
            </div>
          </div>

          {/* Contact details */}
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
            {city && (
              <p className="flex items-center gap-2 text-xs text-slate-800">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                <span>{city}</span>
              </p>
            )}
          </div>

          {/* Social links (optional) */}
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

          {/* Experiences */}
          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Trade Experience ({workTrade})
            </p>
            {experiences.map((exp) => (
              <div key={exp.id} className="rounded-lg bg-white p-2.5 border border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">{exp.role}</p>
                  {exp.duration && (
                    <span className="text-[10px] font-semibold text-slate-500">{exp.duration}</span>
                  )}
                </div>
                {exp.details && <p className="mt-1 text-[11px] text-slate-600">{exp.details}</p>}
              </div>
            ))}
          </div>

          {/* References */}
          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Supporting References
            </p>
            {references.map((refItem) => (
              <div key={refItem.id} className="rounded-lg bg-white p-2.5 border border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                    <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                    {refItem.name}
                  </p>
                  {refItem.relationship && (
                    <span className="text-[10px] font-medium text-slate-500">
                      {refItem.relationship}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] font-medium text-slate-700">{refItem.contact}</p>
                {refItem.note && <p className="mt-0.5 text-[11px] text-slate-500">{refItem.note}</p>}
              </div>
            ))}
          </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">Seeker Profile</h2>
          <p className="text-[11px] text-slate-500">
            Complete your trade profile &amp; save to lock
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="flex-1 overflow-y-auto px-5 pt-5 pb-10">
        <div className="mx-auto w-full max-w-xl space-y-4">
        {/* Photo / Selfie / Avatar selector (NO backcover) */}
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              setPhotoPickerMode('camera');
            }}
            className="group relative flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-slate-200 bg-slate-900 text-white shadow-md transition hover:border-black"
          >
            {photoURL ? (
              <img
                src={photoURL}
                alt={fullName || 'Seeker selfie'}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xl font-bold">{getInitials(fullName)}</span>
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
              <Camera className="h-5 w-5 text-white" />
            </span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setPhotoPickerMode('camera');
              }}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:border-black hover:bg-slate-50"
            >
              <Camera className="h-3 w-3 text-black" />
              Face selfie
            </button>
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setPhotoPickerMode('upload');
              }}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:border-black hover:bg-slate-50"
            >
              <ImageUp className="h-3 w-3 text-black" />
              Upload
            </button>
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setPhotoPickerMode('avatars');
              }}
              className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:border-black hover:bg-slate-50"
            >
              <User className="h-3 w-3 text-black" />
              Avatar
            </button>
          </div>
        </div>

        {/* Basic Contact Information */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="text-[11px] font-bold text-slate-800">Contact Information</p>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full name *"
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
              placeholder="Email address"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-black"
            />
          </div>
          <LocationAutocompleteInput
            value={city}
            onChange={(val) => setCity(val)}
            onSelectLocation={(loc) => setCity(loc.label)}
            placeholder="City or neighborhood (type for suggestions or Auto)"
            ariaLabel="City or neighborhood"
            showAutoButton={true}
            onPlaySound={onPlaySound}
          />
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
            aria-label="Choose work trade"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 outline-none focus:border-black"
          >
            <option value="">Select your primary work trade...</option>
            {GIG_TRADES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id}
              </option>
            ))}
          </select>
        </div>

        {/* Experience supporting the trade (minimum 1 required) */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-800">
              Experience Supporting Trade *{' '}
              <span className="font-normal text-slate-500">(min 1)</span>
            </p>
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setExperiences((prev) => [...prev, createEmptyExperience()]);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-black hover:underline"
            >
              <Plus className="h-3 w-3" />
              Add more
            </button>
          </div>

          {experiences.map((exp, idx) => (
            <div
              key={exp.id}
              className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={exp.role}
                  onChange={(e) => {
                    const val = e.target.value;
                    setExperiences((prev) =>
                      prev.map((item) => (item.id === exp.id ? { ...item, role: val } : item))
                    );
                  }}
                  placeholder={`Role / job title ${idx + 1} *`}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-900 outline-none focus:border-black focus:bg-white"
                />
                <input
                  type="text"
                  value={exp.duration}
                  onChange={(e) => {
                    const val = e.target.value;
                    setExperiences((prev) =>
                      prev.map((item) => (item.id === exp.id ? { ...item, duration: val } : item))
                    );
                  }}
                  placeholder="Duration (e.g. 2 yrs)"
                  className="h-8 w-28 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-900 outline-none focus:border-black focus:bg-white"
                />
                {experiences.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove experience"
                    onClick={() =>
                      setExperiences((prev) => prev.filter((item) => item.id !== exp.id))
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={exp.details}
                onChange={(e) => {
                  const val = e.target.value;
                  setExperiences((prev) =>
                    prev.map((item) => (item.id === exp.id ? { ...item, details: val } : item))
                  );
                }}
                placeholder="Describe tasks & experience in this trade *"
                className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-900 outline-none focus:border-black focus:bg-white"
              />
            </div>
          ))}
        </div>

        {/* Reference supporting the trade (minimum 1 required) */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-800">
              Reference Supporting Trade *{' '}
              <span className="font-normal text-slate-500">(min 1)</span>
            </p>
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setReferences((prev) => [...prev, createEmptyReference()]);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-black hover:underline"
            >
              <Plus className="h-3 w-3" />
              Add more
            </button>
          </div>

          {references.map((refItem, idx) => (
            <div
              key={refItem.id}
              className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={refItem.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setReferences((prev) =>
                      prev.map((item) => (item.id === refItem.id ? { ...item, name: val } : item))
                    );
                  }}
                  placeholder={`Reference name ${idx + 1} *`}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-900 outline-none focus:border-black focus:bg-white"
                />
                <input
                  type="text"
                  value={refItem.relationship}
                  onChange={(e) => {
                    const val = e.target.value;
                    setReferences((prev) =>
                      prev.map((item) =>
                        item.id === refItem.id ? { ...item, relationship: val } : item
                      )
                    );
                  }}
                  placeholder="Role / Client"
                  className="h-8 w-28 shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-900 outline-none focus:border-black focus:bg-white"
                />
                {references.length > 1 && (
                  <button
                    type="button"
                    aria-label="Remove reference"
                    onClick={() =>
                      setReferences((prev) => prev.filter((item) => item.id !== refItem.id))
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={refItem.contact}
                onChange={(e) => {
                  const val = e.target.value;
                  setReferences((prev) =>
                    prev.map((item) => (item.id === refItem.id ? { ...item, contact: val } : item))
                  );
                }}
                placeholder="Reference phone or email *"
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-900 outline-none focus:border-black focus:bg-white"
              />
              <input
                type="text"
                value={refItem.note}
                onChange={(e) => {
                  const val = e.target.value;
                  setReferences((prev) =>
                    prev.map((item) => (item.id === refItem.id ? { ...item, note: val } : item))
                  );
                }}
                placeholder="Work done together (optional)"
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] text-slate-900 outline-none focus:border-black focus:bg-white"
              />
            </div>
          ))}
        </div>

        {error && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
        >
          <Check className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save & lock profile'}
        </button>
        </div>
      </form>

      {photoPickerMode && (
        <AvatarPickerModal
          currentPhotoURL={photoURL}
          initialMode={photoPickerMode}
          onSave={(newUrl) => {
            setPhotoURL(newUrl);
          }}
          onClose={() => setPhotoPickerMode(null)}
        />
      )}
    </div>
  );
}
