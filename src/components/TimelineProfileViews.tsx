import React, { useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  UserCheck,
} from 'lucide-react';
import type { TimelineGigItem } from './BusinessProfileView';
import type { OnboardingProfile } from './SignupOnboardingFlow';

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
  gigs: TimelineGigItem[];
  onClose: () => void;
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
  gigs,
  onClose,
}: FullScreenBusinessTimelineProps) {
  const [activeTab, setActiveTab] = useState<'timeline' | 'about'>('timeline');
  const [logoFailed, setLogoFailed] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  const showCover = Boolean(backcover && !coverFailed);
  const showLogo = Boolean(logo && !logoFailed);
  const metaParts = [trade, address].filter(Boolean);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${name} business profile`}
      className="fixed inset-0 z-50 flex flex-col bg-[#f0f2f5]"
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

      {/* Scrollable Full-Screen Timeline */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-10">
        <div className="w-full border-b border-slate-200 bg-white shadow-xs">
          <div className="mx-auto w-full max-w-5xl">
            {/* Backcover */}
            <div className="relative h-52 w-full overflow-hidden bg-gradient-to-br from-emerald-800 via-slate-800 to-slate-900 sm:h-64 md:h-72 lg:h-80 lg:rounded-b-xl">
              {showCover ? (
                <img
                  src={backcover}
                  alt={`${name} backcover`}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-white/40">
                  <Building2 className="h-12 w-12" />
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/35 to-transparent" />
            </div>

            {/* Overlapping Logo + Name */}
            <div className="px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col items-center gap-3 pb-4 sm:flex-row sm:items-end sm:gap-5">
                <div className="-mt-16 shrink-0 sm:-mt-20">
                  <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-emerald-700 text-3xl font-bold text-white shadow-lg ring-1 ring-slate-200 sm:h-36 sm:w-36">
                    {showLogo ? (
                      <img
                        src={logo}
                        alt={`${name} logo`}
                        referrerPolicy="no-referrer"
                        onError={() => setLogoFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(name, 'B')
                    )}
                  </div>
                </div>

                <div className="min-w-0 flex-1 text-center sm:pb-2 sm:text-left">
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {name}
                  </h1>
                  {metaParts.length > 0 && (
                    <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
                  )}
                </div>
              </div>

              {/* Section Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 pt-1">
                {(
                  [
                    { id: 'timeline' as const, label: 'Timeline' },
                    { id: 'about' as const, label: 'About' },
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

        {/* Body */}
        <div className="mx-auto mt-4 w-full max-w-5xl px-3 sm:px-6 lg:px-8">
          {activeTab === 'timeline' ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
              {/* Left Intro Column */}
              <div className="rounded-xl bg-white p-4 shadow-xs">
                <h3 className="font-display text-base font-bold text-slate-900">Intro</h3>
                {description ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{description}</p>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No business description provided.</p>
                )}

                {(trade || address || phone || email || website) && (
                  <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-sm text-slate-700">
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
                  </div>
                )}
              </div>

              {/* Right Timeline Column */}
              <div className="space-y-4">
                {description && (
                  <article className="rounded-xl bg-white p-4 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-700 text-xs font-bold text-white">
                        {showLogo ? (
                          <img
                            src={logo}
                            alt={name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(name, 'B')
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{name}</p>
                        <p className="text-xs text-slate-500">About</p>
                      </div>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-slate-700">{description}</p>
                  </article>
                )}

                {gigs.length > 0 ? (
                  gigs.map((gig) => (
                    <article key={gig.id} className="rounded-xl bg-white p-4 shadow-xs">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-700 text-xs font-bold text-white">
                          {showLogo ? (
                            <img
                              src={logo}
                              alt={name}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            getInitials(name, 'B')
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-900">{name}</p>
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
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-white p-5 shadow-xs sm:p-6">
              <h3 className="mb-3 border-b border-slate-100 pb-3 font-display text-base font-bold text-slate-900">
                About {name}
              </h3>
              {description && (
                <p className="mb-4 text-sm leading-relaxed text-slate-700">{description}</p>
              )}
              <div className="space-y-3 text-sm text-slate-700">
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
                {!description && !trade && !address && !phone && !email && !website && (
                  <p className="text-xs text-slate-500">No additional details added yet.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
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
}: FullScreenSeekerTimelineProps) {
  const [activeTab, setActiveTab] = useState<'timeline' | 'experience' | 'references'>('timeline');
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
      className="fixed inset-0 z-50 flex flex-col bg-[#f0f2f5]"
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

      {/* Scrollable Full-Screen Timeline */}
      <div className="min-h-0 flex-1 overflow-y-auto pb-10">
        <div className="w-full border-b border-slate-200 bg-white shadow-xs">
          <div className="mx-auto w-full max-w-5xl">
            {/* Cover Banner */}
            <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-700 to-emerald-900 sm:h-60 md:h-72 lg:h-80 lg:rounded-b-xl">
              {showCover && (
                <img
                  src={cover}
                  alt={`${name} cover`}
                  referrerPolicy="no-referrer"
                  onError={() => setCoverFailed(true)}
                  className="h-full w-full object-cover"
                />
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/35 to-transparent" />
            </div>

            {/* Overlapping Avatar + Name */}
            <div className="px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col items-center gap-3 pb-4 sm:flex-row sm:items-end sm:gap-5">
                <div className="-mt-16 shrink-0 sm:-mt-20">
                  <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-slate-900 text-3xl font-bold text-white shadow-lg ring-1 ring-slate-200 sm:h-36 sm:w-36">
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

                <div className="min-w-0 flex-1 text-center sm:pb-2 sm:text-left">
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {name}
                  </h1>
                  {metaParts.length > 0 && (
                    <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
                  )}
                </div>
              </div>

              {/* Section Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 pt-1">
                {(
                  [
                    { id: 'timeline' as const, label: 'Timeline' },
                    { id: 'experience' as const, label: 'Experience' },
                    { id: 'references' as const, label: 'References' },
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
              {/* Left Intro Column */}
              <div className="rounded-xl bg-white p-4 shadow-xs">
                <h3 className="font-display text-base font-bold text-slate-900">Intro</h3>
                {bio ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{bio}</p>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">No bio added yet.</p>
                )}

                <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-sm text-slate-700">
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

                {(experiences.length > 0 || references.length > 0) && (
                  <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500 tabular-nums">
                    {experiences.length} {experiences.length === 1 ? 'experience' : 'experiences'} ·{' '}
                    {references.length} {references.length === 1 ? 'reference' : 'references'}
                  </p>
                )}
              </div>

              {/* Right Timeline Column */}
              <div className="space-y-4">
                {experiences.map((exp, idx) => (
                  <article key={exp.id || idx} className="rounded-xl bg-white p-4 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">
                        {showPhoto ? (
                          <img
                            src={photo}
                            alt={name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(name, 'S')
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Work experience
                          {exp.startDate || exp.endDate || exp.current
                            ? ` · ${exp.startDate || ''} – ${exp.current ? 'Present' : exp.endDate || ''}`
                            : ''}
                        </p>
                      </div>
                    </div>
                    <h4 className="mt-3 font-display text-base font-bold text-slate-900">
                      {[exp.role, exp.company].filter(Boolean).join(' · ')}
                    </h4>
                    {exp.description && (
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                        {exp.description}
                      </p>
                    )}
                  </article>
                ))}

                {references.length > 0 && (
                  <section className="rounded-xl bg-white p-4 shadow-xs">
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                      <UserCheck className="h-4 w-4 text-emerald-700" />
                      <h3 className="font-display text-base font-bold text-slate-900">
                        References
                      </h3>
                    </div>
                    <div className="mt-3 divide-y divide-slate-100">
                      {references.map((ref, idx) => (
                        <div key={ref.id || idx} className="py-3 first:pt-0 last:pb-0">
                          <p className="text-sm font-bold text-slate-900">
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
                  </section>
                )}

                {experiences.length === 0 && references.length === 0 && (
                  <div className="rounded-xl bg-white p-6 text-center shadow-xs">
                    <Briefcase className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2 text-sm font-semibold text-slate-800">
                      No work history or references added yet
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'experience' && (
            <div className="space-y-4">
              {experiences.length > 0 ? (
                experiences.map((exp, idx) => (
                  <article key={exp.id || idx} className="rounded-xl bg-white p-5 shadow-xs">
                    <h4 className="font-display text-base font-bold text-slate-900">
                      {[exp.role, exp.company].filter(Boolean).join(' · ')}
                    </h4>
                    {(exp.startDate || exp.endDate || exp.current) && (
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {exp.startDate || ''} – {exp.current ? 'Present' : exp.endDate || ''}
                      </p>
                    )}
                    {exp.description && (
                      <p className="mt-2 text-sm leading-relaxed text-slate-700">
                        {exp.description}
                      </p>
                    )}
                  </article>
                ))
              ) : (
                <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500 shadow-xs">
                  No work experiences listed.
                </div>
              )}
            </div>
          )}

          {activeTab === 'references' && (
            <div className="space-y-4">
              {references.length > 0 ? (
                references.map((ref, idx) => (
                  <article key={ref.id || idx} className="rounded-xl bg-white p-5 shadow-xs">
                    <p className="font-display text-base font-bold text-slate-900">
                      {[ref.name, ref.relationship].filter(Boolean).join(' · ')}
                    </p>
                    {ref.company && <p className="mt-0.5 text-sm text-slate-600">{ref.company}</p>}
                    {(ref.phone || ref.email) && (
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {[ref.phone, ref.email].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </article>
                ))
              ) : (
                <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500 shadow-xs">
                  No references listed.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface SeekerOwnProfileTimelineProps {
  userEmail: string;
  profile: OnboardingProfile | null;
  onEditProfile: () => void;
  settingsSlot: React.ReactNode;
}

export function SeekerOwnProfileTimeline({
  userEmail,
  profile,
  onEditProfile,
  settingsSlot,
}: SeekerOwnProfileTimelineProps) {
  const [activeTab, setActiveTab] = useState<'timeline' | 'experience' | 'references' | 'settings'>(
    'timeline'
  );
  const [photoFailed, setPhotoFailed] = useState(false);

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
    <section aria-label="Profile" className="min-h-full w-full bg-[#f0f2f5] pb-8">
      {/* Timeline Header */}
      <div className="w-full border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto w-full max-w-5xl">
          <div className="relative h-48 w-full overflow-hidden bg-gradient-to-br from-slate-800 via-slate-700 to-emerald-900 sm:h-60 md:h-72 lg:h-80 lg:rounded-b-xl">
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/35 to-transparent" />
          </div>

          <div className="px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col items-center gap-3 pb-4 sm:flex-row sm:items-end sm:gap-5">
              <div className="-mt-16 shrink-0 sm:-mt-20">
                <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-slate-900 text-3xl font-bold text-white shadow-lg ring-1 ring-slate-200 sm:h-36 sm:w-36">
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

              <div className="min-w-0 flex-1 text-center sm:pb-2 sm:text-left">
                <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  {name}
                </h2>
                {metaParts.length > 0 && (
                  <p className="mt-1 text-sm text-slate-600">{metaParts.join(' · ')}</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2 sm:pb-2">
                <button
                  type="button"
                  onClick={onEditProfile}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit profile</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 pt-1">
              {(
                [
                  { id: 'timeline' as const, label: 'Timeline' },
                  { id: 'experience' as const, label: 'Experience' },
                  { id: 'references' as const, label: 'References' },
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

      {/* Body */}
      <div className="mx-auto mt-4 w-full max-w-5xl px-3 sm:px-6 lg:px-8">
        {activeTab === 'timeline' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
            <div className="space-y-4">
              <div className="rounded-xl bg-white p-4 shadow-xs">
                <h3 className="font-display text-base font-bold text-slate-900">Intro</h3>
                {bio ? (
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">{bio}</p>
                ) : (
                  <p className="mt-2 text-xs text-slate-500">Add a short bio to your profile.</p>
                )}

                <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3 text-sm text-slate-700">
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

                <button
                  type="button"
                  onClick={onEditProfile}
                  className="mt-4 inline-flex h-10 w-full items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-900 transition hover:bg-slate-200"
                >
                  Edit details
                </button>
              </div>

              <div className="rounded-xl bg-white p-4 shadow-xs">{settingsSlot}</div>
            </div>

            <div className="space-y-4">
              {experiences.map((exp) => (
                <article key={exp.id} className="rounded-xl bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">
                      {showPhoto ? (
                        <img
                          src={photo}
                          alt={name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getInitials(name, 'U')
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{name}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        Work experience
                        {exp.startDate || exp.endDate || exp.current
                          ? ` · ${exp.startDate || ''} – ${exp.current ? 'Present' : exp.endDate || ''}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <h4 className="mt-3 font-display text-base font-bold text-slate-900">
                    {[exp.role, exp.company].filter(Boolean).join(' · ')}
                  </h4>
                  {exp.description && (
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                      {exp.description}
                    </p>
                  )}
                </article>
              ))}

              {references.length > 0 && (
                <section className="rounded-xl bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                    <UserCheck className="h-4 w-4 text-emerald-700" />
                    <h3 className="font-display text-base font-bold text-slate-900">References</h3>
                  </div>
                  <div className="mt-3 divide-y divide-slate-100">
                    {references.map((ref) => (
                      <div key={ref.id} className="py-3 first:pt-0 last:pb-0">
                        <p className="text-sm font-bold text-slate-900">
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
                </section>
              )}

              {experiences.length === 0 && references.length === 0 && (
                <div className="rounded-xl bg-white p-6 text-center shadow-xs">
                  <Briefcase className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    No work experiences or references yet
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'experience' && (
          <div className="space-y-4">
            {experiences.length > 0 ? (
              experiences.map((exp) => (
                <article key={exp.id} className="rounded-xl bg-white p-5 shadow-xs">
                  <h4 className="font-display text-base font-bold text-slate-900">
                    {[exp.role, exp.company].filter(Boolean).join(' · ')}
                  </h4>
                  {(exp.startDate || exp.endDate || exp.current) && (
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {exp.startDate || ''} – {exp.current ? 'Present' : exp.endDate || ''}
                    </p>
                  )}
                  {exp.description && (
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">{exp.description}</p>
                  )}
                </article>
              ))
            ) : (
              <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500 shadow-xs">
                No work experiences listed.
              </div>
            )}
          </div>
        )}

        {activeTab === 'references' && (
          <div className="space-y-4">
            {references.length > 0 ? (
              references.map((ref) => (
                <article key={ref.id} className="rounded-xl bg-white p-5 shadow-xs">
                  <p className="font-display text-base font-bold text-slate-900">
                    {[ref.name, ref.relationship].filter(Boolean).join(' · ')}
                  </p>
                  {ref.company && <p className="mt-0.5 text-sm text-slate-600">{ref.company}</p>}
                  {(ref.phone || ref.email) && (
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {[ref.phone, ref.email].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </article>
              ))
            ) : (
              <div className="rounded-xl bg-white p-6 text-center text-sm text-slate-500 shadow-xs">
                No references listed.
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="mx-auto max-w-2xl rounded-xl bg-white p-5 shadow-xs sm:p-6">
            {settingsSlot}
          </div>
        )}
      </div>
    </section>
  );
}
