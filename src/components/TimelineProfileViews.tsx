import React, { useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { TimelineGigItem } from './BusinessProfileView';
import type { OnboardingProfile } from './SignupOnboardingFlow';
import { ImageLightbox, type LightboxImage } from './ImageLightbox';

function getInitials(name: string, fallback = 'U'): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ExperienceItem {
  id?: string;
  role?: string;
  company?: string;
  startDate?: string;
  endDate?: string;
  current?: boolean;
  description?: string;
}

interface ReferenceItem {
  id?: string;
  name?: string;
  relationship?: string;
  company?: string;
  phone?: string;
  email?: string;
}

interface FullScreenBusinessTimelineProps {
  name: string;
  logo: string;
  backcover: string;
  trade: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  isPrivate?: boolean;
  gigs: TimelineGigItem[];
  onClose: () => void;
  onHireService?: () => void;
  onChat?: () => void;
}

export function FullScreenBusinessTimeline({
  name,
  logo,
  backcover,
  trade,
  description,
  address,
  phone,
  email,
  website,
  isPrivate = false,
  gigs,
  onClose,
  onHireService,
  onChat,
}: FullScreenBusinessTimelineProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);
  const [previewImage, setPreviewImage] = useState<LightboxImage | null>(null);

  const showCover = Boolean(backcover && !coverFailed);
  const showLogo = Boolean(logo && !logoFailed);
  const metaParts = isPrivate ? [trade].filter(Boolean) : [trade, address].filter(Boolean);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name} business profile`}
      className="fixed inset-0 z-50 flex flex-col bg-slate-100"
    >
      {/* Compact Sticky Top Bar */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 sm:px-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to businesses"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-base font-bold text-slate-900">{name}</h2>
          {trade && <p className="truncate text-xs text-slate-500">{trade}</p>}
        </div>
      </header>

      {/* Scrollable Full-Screen Profile */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-10">
        <div className="w-full border-b border-slate-200 bg-white">
          {/* Backcover Banner */}
          <div className="relative h-52 w-full overflow-hidden bg-gradient-to-br from-emerald-800 via-slate-800 to-slate-900 sm:h-64 md:h-72">
            {showCover ? (
              <button
                type="button"
                onClick={() =>
                  setPreviewImage({
                    src: backcover,
                    alt: `${name} backcover`,
                    shape: 'rect',
                  })
                }
                aria-label={`View ${name} backcover`}
                className="block h-full w-full cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
              >
                <img
                  src={backcover}
                  alt={`${name} backcover`}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverFailed(true)}
                  className="h-full w-full object-cover"
                />
              </button>
            ) : (
              <div className="flex h-full w-full items-center justify-center text-white/40">
                <Building2 className="h-12 w-12" />
              </div>
            )}
          </div>

          {/* Separated Logo + Identity Row */}
          <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="shrink-0">
                {showLogo ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewImage({
                        src: logo,
                        alt: `${name} logo`,
                        shape: 'circle',
                      })
                    }
                    aria-label={`View ${name} logo`}
                    className="flex h-24 w-24 cursor-zoom-in items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-2xl font-bold text-white shadow-sm transition hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-black sm:h-28 sm:w-28"
                  >
                    <img
                      src={logo}
                      alt={`${name} logo`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  </button>
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-2xl font-bold text-white shadow-sm sm:h-28 sm:w-28">
                    {getInitials(name, 'B')}
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {name}
                </h1>
                {metaParts.length > 0 && (
                  <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
                )}
              </div>

              {!isPrivate && (onHireService || onChat) && (
                <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
                  {onChat && (
                    <button
                      type="button"
                      onClick={onChat}
                      className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold whitespace-nowrap text-slate-900 shadow-xs transition hover:bg-slate-50"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Chat</span>
                    </button>
                  )}
                  {onHireService && (
                    <button
                      type="button"
                      onClick={onHireService}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-black px-4 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-slate-800"
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      <span>Hire service</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Structured Read-Only Content */}
        <div className="mx-auto mt-6 w-full max-w-5xl space-y-5 px-4 sm:px-6 lg:px-8">
          {isPrivate ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="mt-3 font-display text-base font-bold text-slate-900">
                This business profile is private
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Only the backcover and logo are visible for this business.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h3 className="font-display text-base font-bold text-slate-900">About</h3>
                  {description ? (
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{description}</p>
                  ) : (
                    <p className="mt-2.5 text-xs text-slate-500">
                      No business description provided.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Contact details
                  </h3>
                  <div className="mt-3 space-y-2.5 text-sm text-slate-700">
                    {trade && (
                      <p className="flex items-center gap-2.5">
                        <Briefcase className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>{trade}</span>
                      </p>
                    )}
                    {address && (
                      <p className="flex items-center gap-2.5">
                        <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>{address}</span>
                      </p>
                    )}
                    {phone && (
                      <p className="flex items-center gap-2.5 tabular-nums">
                        <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>{phone}</span>
                      </p>
                    )}
                    {email && (
                      <p className="flex items-center gap-2.5 break-all">
                        <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>{email}</span>
                      </p>
                    )}
                    {website && (
                      <p className="flex items-center gap-2.5 break-all">
                        <Globe className="h-4 w-4 shrink-0 text-slate-400" />
                        <span>{website}</span>
                      </p>
                    )}
                    {!trade && !address && !phone && !email && !website && (
                      <p className="text-xs text-slate-500">No contact details added yet.</p>
                    )}
                  </div>
                </div>
              </div>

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
                            <h4 className="font-display text-sm font-bold text-slate-900">
                              {gig.title}
                            </h4>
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
            </>
          )}
        </div>
      </div>

      <ImageLightbox image={previewImage} onClose={() => setPreviewImage(null)} />
    </div>
  );
}

interface FullScreenSeekerTimelineProps {
  name: string;
  photo: string;
  cover?: string;
  trade: string;
  location: string;
  bio: string;
  phone: string;
  email: string;
  experiences: ExperienceItem[];
  references: ReferenceItem[];
  onClose: () => void;
  onChat?: () => void;
}

export function FullScreenSeekerTimeline({
  name,
  photo,
  cover = '',
  trade,
  location,
  bio,
  phone,
  email,
  experiences,
  references,
  onClose,
  onChat,
}: FullScreenSeekerTimelineProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  const showPhoto = Boolean(photo && !photoFailed);
  const showCover = Boolean(cover && !coverFailed);
  const metaParts = [trade, location].filter(Boolean);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name} profile`}
      className="fixed inset-0 z-50 flex flex-col bg-slate-100"
    >
      {/* Compact Sticky Top Bar */}
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 sm:px-5">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to seekers"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-base font-bold text-slate-900">{name}</h2>
          {trade && <p className="truncate text-xs text-slate-500">{trade}</p>}
        </div>
      </header>

      {/* Scrollable Full-Screen Profile */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-10">
        <div className="w-full border-b border-slate-200 bg-white">
          {/* Cover Banner */}
          <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-700 to-emerald-900 sm:h-60 md:h-72">
            {showCover && (
              <img
                src={cover}
                alt={`${name} cover`}
                referrerPolicy="no-referrer"
                onError={() => setCoverFailed(true)}
                className="h-full w-full object-cover"
              />
            )}
          </div>

          {/* Separated Avatar + Identity Row */}
          <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="shrink-0">
                <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-2xl font-bold text-white shadow-sm sm:h-28 sm:w-28">
                  {showPhoto ? (
                    <img
                      src={photo}
                      alt={name}
                      referrerPolicy="no-referrer"
                      onError={() => setPhotoFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(name, 'S')
                  )}
                </div>
              </div>

              <div className="min-w-0 flex-1 text-center sm:text-left">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {name}
                </h1>
                {metaParts.length > 0 && (
                  <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
                )}
              </div>

              {onChat && (
                <div className="shrink-0">
                  <button
                    type="button"
                    onClick={onChat}
                    className="inline-flex h-10 items-center gap-2 rounded-lg bg-black px-4 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-slate-800"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Chat</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Structured Profile Sections */}
        <div className="mx-auto mt-6 w-full max-w-5xl space-y-5 px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 className="font-display text-base font-bold text-slate-900">About</h3>
              {bio ? (
                <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{bio}</p>
              ) : (
                <p className="mt-2.5 text-xs text-slate-500">No bio added yet.</p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h3 className="font-display text-base font-bold text-slate-900">Contact details</h3>
              <div className="mt-3 space-y-2.5 text-sm text-slate-700">
                {trade && (
                  <p className="flex items-center gap-2.5">
                    <Briefcase className="h-4 w-4 shrink-0 text-slate-400" />
                    <span>{trade}</span>
                  </p>
                )}
                {location && (
                  <p className="flex items-center gap-2.5">
                    <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                    <span>{location}</span>
                  </p>
                )}
                {phone && (
                  <p className="flex items-center gap-2.5 tabular-nums">
                    <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                    <span>{phone}</span>
                  </p>
                )}
                {email && (
                  <p className="flex items-center gap-2.5 break-all">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                    <span>{email}</span>
                  </p>
                )}
                {!trade && !location && !phone && !email && (
                  <p className="text-xs text-slate-500">No contact details added yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* Work Experiences */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="mb-3 border-b border-slate-100 pb-3 font-display text-base font-bold text-slate-900">
              Work experiences
            </h3>
            {experiences.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {experiences.map((exp, idx) => (
                  <div key={exp.id || idx} className="py-3.5 first:pt-0 last:pb-0">
                    <p className="font-display text-sm font-bold text-slate-900">
                      {[exp.role, exp.company].filter(Boolean).join(' · ')}
                    </p>
                    {(exp.startDate || exp.endDate || exp.current) && (
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {exp.startDate || ''} – {exp.current ? 'Present' : exp.endDate || ''}
                      </p>
                    )}
                    {exp.description && (
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {exp.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No work experiences listed.</p>
            )}
          </div>

          {/* References */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
              <UserCheck className="h-4 w-4 text-emerald-700" />
              <h3 className="font-display text-base font-bold text-slate-900">References</h3>
            </div>
            {references.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {references.map((ref, idx) => (
                  <div key={ref.id || idx} className="py-3.5 first:pt-0 last:pb-0">
                    <p className="font-display text-sm font-bold text-slate-900">
                      {[ref.name, ref.relationship].filter(Boolean).join(' · ')}
                    </p>
                    {ref.company && <p className="text-xs text-slate-600">{ref.company}</p>}
                    {(ref.phone || ref.email) && (
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {[ref.phone, ref.email].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">No references listed.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface SeekerOwnProfileTimelineProps {
  userEmail: string;
  profile: OnboardingProfile | null;
  onEditProfile: () => void;
  onDeleteProfile: () => Promise<void> | void;
  settingsSlot?: React.ReactNode;
}

export function SeekerOwnProfileTimeline({
  userEmail,
  profile,
  onEditProfile,
  onDeleteProfile,
  settingsSlot,
}: SeekerOwnProfileTimelineProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteProfile();
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const name = profile?.basicInfo.fullName || userEmail || 'Your Profile';
  const trade = profile?.trade || '';
  const location = profile?.basicInfo.location || '';
  const bio = profile?.basicInfo.bio || '';
  const phone = profile?.contactInfo.phone || '';
  const email = profile?.contactInfo.email || userEmail || '';
  const photo = profile?.photoURL || '';
  const showPhoto = Boolean(photo && !photoFailed);
  const experiences = profile?.workExperiences || [];
  const references = profile?.references || [];
  const metaParts = [trade, location].filter(Boolean);

  return (
    <section aria-label="Profile" className="min-h-full w-full bg-slate-100 pb-8">
      {/* Full-width Header (Cover separated cleanly from Profile Picture) */}
      <div className="w-full border-b border-slate-200 bg-white">
        <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-700 to-emerald-900 sm:h-60 md:h-72" />

        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
            <div className="shrink-0">
              <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-2xl font-bold text-white shadow-sm sm:h-28 sm:w-28">
                {showPhoto ? (
                  <img
                    src={photo}
                    alt={name}
                    referrerPolicy="no-referrer"
                    onError={() => setPhotoFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(name, 'U')
                )}
              </div>
            </div>

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {name}
              </h2>
              {metaParts.length > 0 && (
                <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onEditProfile}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit profile</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-xs font-semibold whitespace-nowrap text-red-700 transition hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete profile</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Structured Sections */}
      <div className="mx-auto mt-6 w-full max-w-5xl space-y-5 px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="font-display text-base font-bold text-slate-900">About</h3>
            {bio ? (
              <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{bio}</p>
            ) : (
              <p className="mt-2.5 text-xs text-slate-500">Add a short bio to your profile.</p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="font-display text-base font-bold text-slate-900">Contact details</h3>
            <div className="mt-3 space-y-2.5 text-sm text-slate-700">
              {trade && (
                <p className="flex items-center gap-2.5">
                  <Briefcase className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{trade}</span>
                </p>
              )}
              {location && (
                <p className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{location}</span>
                </p>
              )}
              {phone && (
                <p className="flex items-center gap-2.5 tabular-nums">
                  <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{phone}</span>
                </p>
              )}
              {email && (
                <p className="flex items-center gap-2.5 break-all">
                  <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                  <span>{email}</span>
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Work Experiences */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h3 className="mb-3 border-b border-slate-100 pb-3 font-display text-base font-bold text-slate-900">
            Work experiences
          </h3>
          {experiences.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {experiences.map((exp) => (
                <div key={exp.id} className="py-3.5 first:pt-0 last:pb-0">
                  <p className="font-display text-sm font-bold text-slate-900">
                    {[exp.role, exp.company].filter(Boolean).join(' · ')}
                  </p>
                  {(exp.startDate || exp.endDate || exp.current) && (
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {exp.startDate || ''} – {exp.current ? 'Present' : exp.endDate || ''}
                    </p>
                  )}
                  {exp.description && (
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                      {exp.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No work experiences listed yet.</p>
          )}
        </div>

        {/* References */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
            <UserCheck className="h-4 w-4 text-emerald-700" />
            <h3 className="font-display text-base font-bold text-slate-900">References</h3>
          </div>
          {references.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {references.map((ref) => (
                <div key={ref.id} className="py-3.5 first:pt-0 last:pb-0">
                  <p className="font-display text-sm font-bold text-slate-900">
                    {[ref.name, ref.relationship].filter(Boolean).join(' · ')}
                  </p>
                  {ref.company && <p className="text-xs text-slate-600">{ref.company}</p>}
                  {(ref.phone || ref.email) && (
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {[ref.phone, ref.email].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No references listed yet.</p>
          )}
        </div>

        {settingsSlot && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            {settingsSlot}
          </div>
        )}
      </div>

      {/* Delete Seeker Profile Confirmation Modal */}
      {confirmDeleteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete seeker profile"
          onClick={() => {
            if (!deleting) setConfirmDeleteOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
          >
            <h3 className="font-display text-base font-bold text-slate-900">
              Delete your profile?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
              This will permanently remove your seeker profile details, work experiences, and
              references from the app. You can create a new profile afterward.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(false)}
                className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete profile</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
