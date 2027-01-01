import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { db, collection, getDocs, query, where, type AppAuthUser } from '../lib/supabaseData';
import { ProtectedImage } from './ProtectedImage';
import { UserProfitBalanceCard } from './UserProfitBalanceCard';
import { normalizeSafeWebsiteHref } from '../lib/privacyAndSafety';

interface UserProfileModalProps {
  user: AppAuthUser;
  open: boolean;
  onClose: () => void;
  isBusinessProfile: boolean;
}

type ProfileSectionTab = 'overview' | 'about' | 'listings' | 'earnings';

export function UserProfileModal({ user, open, onClose, isBusinessProfile }: UserProfileModalProps) {
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<ProfileSectionTab>('overview');
  const [userDocData, setUserDocData] = useState<any>(null);
  const [userListings, setUserListings] = useState<any[]>([]);
  const [businessListings, setBusinessListings] = useState<any[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !user?.uid) return;
    setActiveSection('overview');
    let active = true;
    setLoading(true);

    const fetchData = async () => {
      try {
        const userSnap = await getDocs(query(collection(db, 'users'), where('id', '==', user.uid)));
        if (!active) return;
        if (!userSnap.empty) {
          setUserDocData(userSnap.docs[0].data());
        } else {
          setUserDocData({ email: user.email, displayName: user.email?.split('@')[0] });
        }

        const listingsSnap = await getDocs(query(collection(db, 'marketListings'), where('userId', '==', user.uid)));
        if (!active) return;
        const seekers: any[] = [];
        const services: any[] = [];
        const businesses: any[] = [];
        const vacancies: any[] = [];

        listingsSnap.forEach((docSnap) => {
          const dat = docSnap.data();
          const item = { id: docSnap.id, ...dat };
          const kind = (item.kind || item.type || '').toLowerCase();
          if (kind === 'seeker' || item.lookingFor) seekers.push({ ...item, _resolvedKind: 'seeker' });
          else if (kind === 'service' || item.rate) services.push({ ...item, _resolvedKind: 'service' });
          else if (kind === 'business' || item.businessName) businesses.push({ ...item, _resolvedKind: 'business' });
          else vacancies.push({ ...item, _resolvedKind: 'vacancy' });
        });

        setUserListings([...seekers, ...services, ...vacancies]);
        setBusinessListings(businesses);
      } catch (err) {
        console.error('Failed to load user profile data:', err);
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchData();

    return () => {
      active = false;
    };
  }, [open, user?.uid, user?.email]);

  const primaryBusiness = useMemo(() => businessListings[0] || null, [businessListings]);
  const primaryUserListing = useMemo(() => userListings[0] || null, [userListings]);
  const activeSource = isBusinessProfile
    ? primaryBusiness || primaryUserListing
    : primaryUserListing || primaryBusiness;

  if (!open) return null;

  const displayName =
    (isBusinessProfile ? primaryBusiness?.businessName || primaryBusiness?.title : null) ||
    userDocData?.displayName ||
    userDocData?.fullName ||
    activeSource?.fullName ||
    activeSource?.businessName ||
    user.email?.split('@')[0] ||
    'User';

  const headline =
    (isBusinessProfile
      ? primaryBusiness?.category || 'Business Profile'
      : primaryUserListing?.title || primaryUserListing?.category || 'User & Service Profile');

  const phone =
    (isBusinessProfile ? primaryBusiness?.phone : null) ||
    userDocData?.phone ||
    userDocData?.contactPhone ||
    activeSource?.phone ||
    activeSource?.contactPhone;

  const email =
    (isBusinessProfile ? primaryBusiness?.email : null) ||
    userDocData?.email ||
    activeSource?.email ||
    user.email;

  const logoUrl =
    (isBusinessProfile ? primaryBusiness?.logoUrl : null) ||
    userDocData?.logoUrl ||
    userDocData?.avatarUrl ||
    userDocData?.photoUrl ||
    activeSource?.logoUrl;

  const coverUrl =
    (isBusinessProfile ? primaryBusiness?.coverUrl || primaryBusiness?.logoUrl : null) ||
    userDocData?.coverUrl ||
    primaryBusiness?.logoUrl;

  const location =
    (isBusinessProfile ? primaryBusiness?.location : null) ||
    userDocData?.location ||
    userDocData?.city ||
    activeSource?.location;

  const website =
    (isBusinessProfile ? primaryBusiness?.website : null) ||
    userDocData?.website ||
    activeSource?.website;

  const bio =
    (isBusinessProfile ? primaryBusiness?.description : null) ||
    userDocData?.bio ||
    userDocData?.description ||
    activeSource?.description;

  const hours =
    (isBusinessProfile ? primaryBusiness?.hours : null) ||
    activeSource?.hours;

  const allListings = isBusinessProfile
    ? businessListings
    : [...userListings, ...businessListings];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-0 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-dvh sm:h-auto sm:max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden sm:rounded-2xl border-0 sm:border sm:border-slate-200 bg-[#f0f2f5] shadow-2xl"
      >
        {/* Top Scrollable Container (Facebook Profile Flow) */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* White Top Profile Card (Cover + Avatar + Name + Tabs) */}
          <div className="bg-white shadow-xs border-b border-slate-200">
            {/* Cover Photo Area */}
            <div className="relative h-36 sm:h-48 w-full overflow-hidden bg-gradient-to-r from-slate-900 via-emerald-900 to-teal-800">
              {coverUrl ? (
                <>
                  <ProtectedImage
                    src={coverUrl}
                    alt={`${displayName} cover`}
                    className="h-full w-full object-cover opacity-55 blur-[1px] scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/30 to-transparent" />
                </>
              ) : (
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.35),transparent_55%),radial-gradient(circle_at_bottom_left,rgba(15,23,42,0.85),transparent_60%)]" />
              )}

              {/* Cover Top Actions */}
              <div className="absolute top-3 right-3 left-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-md border border-white/15">
                  {isBusinessProfile ? (
                    <Building2 className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <User className="h-3.5 w-3.5 text-emerald-300" />
                  )}
                  <span>{isBusinessProfile ? 'Business Profile' : 'User & Service Profile'}</span>
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close profile"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md border border-white/20 transition hover:bg-black/75 active:scale-95"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Avatar + Name + Action Bar */}
            <div className="px-4 sm:px-6">
              <div className="relative flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3 sm:gap-4">
                  {/* Overlapping Facebook-style circular profile picture / logo */}
                  <div className="-mt-14 sm:-mt-16 relative self-start">
                    <div className="h-28 w-28 sm:h-32 sm:w-32 overflow-hidden rounded-full border-4 border-white bg-white shadow-lg ring-1 ring-slate-200">
                      {logoUrl ? (
                        <ProtectedImage
                          src={logoUrl}
                          alt={displayName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-50 to-slate-100 text-emerald-700">
                          {isBusinessProfile ? (
                            <Building2 className="h-12 w-12" strokeWidth={1.8} />
                          ) : (
                            <User className="h-12 w-12" strokeWidth={1.8} />
                          )}
                        </div>
                      )}
                    </div>
                    <span
                      title="Verified Casually Account"
                      className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow-sm"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </span>
                  </div>

                  {/* Display Name & Subtitle */}
                  <div className="min-w-0 pt-1 sm:pb-1">
                    <h2
                      id="user-profile-modal-title"
                      className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight"
                    >
                      {displayName}
                    </h2>
                    <p className="mt-0.5 text-xs sm:text-sm font-medium text-slate-600">
                      {headline}
                      {location ? ` · ${location}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 font-medium">
                      {allListings.length} active {allListings.length === 1 ? 'listing' : 'listings'}
                      {businessListings.length > 0 && !isBusinessProfile
                        ? ` · ${businessListings.length} business ${businessListings.length === 1 ? 'profile' : 'profiles'}`
                        : ''}
                    </p>
                  </div>
                </div>

                {/* Quick Contact Action Buttons (Facebook Profile CTA style) */}
                <div className="flex flex-wrap items-center gap-2 pt-1 sm:pb-1">
                  {phone && (
                    <a
                      href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Call</span>
                    </a>
                  )}
                  {email && (
                    <a
                      href={`mailto:${email}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-200"
                    >
                      <Mail className="h-3.5 w-3.5 text-slate-600" />
                      <span>Email</span>
                    </a>
                  )}
                  {website && normalizeSafeWebsiteHref(website) && (
                    <a
                      href={normalizeSafeWebsiteHref(website) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-200"
                    >
                      <Globe className="h-3.5 w-3.5 text-slate-600" />
                      <span>Website</span>
                    </a>
                  )}
                </div>
              </div>

              {/* Facebook-style Navigation Tabs */}
              <div className="flex items-center gap-1 overflow-x-auto pt-1">
                <button
                  type="button"
                  onClick={() => setActiveSection('overview')}
                  className={`relative whitespace-nowrap rounded-lg px-3.5 py-2.5 text-xs font-semibold transition ${
                    activeSection === 'overview'
                      ? 'text-emerald-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  Overview
                  {activeSection === 'overview' && (
                    <span className="absolute right-2 bottom-0 left-2 h-[3px] rounded-t-full bg-emerald-600" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('about')}
                  className={`relative whitespace-nowrap rounded-lg px-3.5 py-2.5 text-xs font-semibold transition ${
                    activeSection === 'about'
                      ? 'text-emerald-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  About &amp; Contact
                  {activeSection === 'about' && (
                    <span className="absolute right-2 bottom-0 left-2 h-[3px] rounded-t-full bg-emerald-600" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('listings')}
                  className={`relative whitespace-nowrap rounded-lg px-3.5 py-2.5 text-xs font-semibold transition ${
                    activeSection === 'listings'
                      ? 'text-emerald-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  Listings ({allListings.length})
                  {activeSection === 'listings' && (
                    <span className="absolute right-2 bottom-0 left-2 h-[3px] rounded-t-full bg-emerald-600" />
                  )}
                </button>
                {!isBusinessProfile && (
                  <button
                    type="button"
                    onClick={() => setActiveSection('earnings')}
                    className={`relative whitespace-nowrap rounded-lg px-3.5 py-2.5 text-xs font-semibold transition ${
                      activeSection === 'earnings'
                        ? 'text-emerald-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    Profit Balance
                    {activeSection === 'earnings' && (
                      <span className="absolute right-2 bottom-0 left-2 h-[3px] rounded-t-full bg-emerald-600" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Facebook Profile Feed & Two-Column Grid */}
          <div className="p-3 sm:p-5">
            {loading ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-10 text-xs text-slate-500 shadow-xs">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                <span>Loading profile...</span>
              </div>
            ) : (
              <>
                {activeSection === 'overview' && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    {/* Left Sidebar Column (Facebook "Intro" Card) */}
                    <div className="md:col-span-5 space-y-4">
                      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-3">
                        <h3 className="font-display text-sm font-bold text-slate-900">Intro</h3>
                        {bio ? (
                          <p className="text-xs leading-relaxed text-slate-700 text-center md:text-left border-b border-slate-100 pb-3 whitespace-pre-line">
                            {bio}
                          </p>
                        ) : (
                          <p className="text-xs text-slate-500 italic border-b border-slate-100 pb-3">
                            {isBusinessProfile
                              ? 'Verified Casually Business Profile'
                              : 'Verified Casually Member & Service Provider'}
                          </p>
                        )}

                        <div className="space-y-2.5 text-xs text-slate-700">
                          {location && (
                            <div className="flex items-center gap-2.5">
                              <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                              <span>
                                Based in <strong className="font-semibold text-slate-900">{location}</strong>
                              </span>
                            </div>
                          )}
                          {hours && (
                            <div className="flex items-center gap-2.5">
                              <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                              <span>Hours: {hours}</span>
                            </div>
                          )}
                          {phone && (
                            <a
                              href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                              className="flex items-center gap-2.5 hover:text-emerald-700 transition"
                            >
                              <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                              <span>{phone}</span>
                            </a>
                          )}
                          {email && (
                            <a
                              href={`mailto:${email}`}
                              className="flex items-center gap-2.5 hover:text-emerald-700 transition min-w-0"
                            >
                              <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                              <span className="truncate">{email}</span>
                            </a>
                          )}
                          {website && normalizeSafeWebsiteHref(website) && (
                            <a
                              href={normalizeSafeWebsiteHref(website) || undefined}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-2.5 text-emerald-700 hover:underline min-w-0"
                            >
                              <Globe className="h-4 w-4 shrink-0 text-slate-400" />
                              <span className="truncate">{website.replace(/^https?:\/\//i, '')}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          )}
                          <div className="flex items-center gap-2.5">
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                            <span className="text-slate-600">Casually Verified Profile</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right Main Column (Profit Balance + Active Posts/Listings Feed) */}
                    <div className="md:col-span-7 space-y-4">
                      {!isBusinessProfile && (
                        <div className="rounded-xl border border-emerald-200/80 bg-white overflow-hidden shadow-xs">
                          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 bg-emerald-50/50">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                              <TrendingUp className="h-4 w-4 text-emerald-600" />
                              <span>Profit Balance &amp; Earnings</span>
                            </div>
                          </div>
                          <UserProfitBalanceCard userId={user.uid} roleContext="service" />
                        </div>
                      )}

                      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            {isBusinessProfile ? 'Business Posts & Showcase' : 'Active Profiles & Listings'}
                          </h3>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {allListings.length} total
                          </span>
                        </div>

                        {allListings.length === 0 ? (
                          <div className="rounded-lg bg-slate-50 p-6 text-center text-xs text-slate-500 border border-slate-100">
                            <Sparkles className="mx-auto mb-1.5 h-5 w-5 text-slate-400" />
                            No active listings posted yet.
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {allListings.map((item) => {
                              const isBus = item._resolvedKind === 'business' || Boolean(item.businessName && !item.rate && !item.lookingFor);
                              const isSeeker = item._resolvedKind === 'seeker' || Boolean(item.lookingFor);
                              return (
                                <div
                                  key={item.id}
                                  className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 transition hover:bg-white hover:shadow-2xs"
                                >
                                  {item.logoUrl ? (
                                    <ProtectedImage
                                      src={item.logoUrl}
                                      alt={item.title || item.businessName || 'Listing'}
                                      className="h-12 w-12 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                                    />
                                  ) : (
                                    <div
                                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${
                                        isBus
                                          ? 'bg-blue-100 text-blue-700'
                                          : isSeeker
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : 'bg-amber-100 text-amber-700'
                                      }`}
                                    >
                                      {isBus ? (
                                        <Building2 className="h-5 w-5" />
                                      ) : isSeeker ? (
                                        <User className="h-5 w-5" />
                                      ) : (
                                        <Wrench className="h-5 w-5" />
                                      )}
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-xs font-bold text-slate-900 truncate">
                                        {item.businessName || item.title || 'Listing'}
                                      </p>
                                      <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                          isBus
                                            ? 'bg-blue-100 text-blue-800'
                                            : isSeeker
                                              ? 'bg-emerald-100 text-emerald-800'
                                              : 'bg-slate-200 text-slate-800'
                                        }`}
                                      >
                                        {isBus ? 'Business' : isSeeker ? 'Seeker' : 'Service'}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-slate-600 truncate">
                                      {item.category || 'General'}
                                      {item.location ? ` · ${item.location}` : ''}
                                      {item.rate || item.expectedRate ? ` · ${item.rate || item.expectedRate}` : ''}
                                    </p>
                                    {item.description && (
                                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-slate-500">
                                        {item.description}
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeSection === 'about' && (
                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      About &amp; Contact Information
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Email Address
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 break-all">
                          {email || 'Not provided'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Phone Number
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {phone || 'Not provided'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Location
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {location || 'Not provided'}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Website
                        </p>
                        {website && normalizeSafeWebsiteHref(website) ? (
                          <a
                            href={normalizeSafeWebsiteHref(website) || undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline break-all"
                          >
                            <span>{website}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="mt-1 font-semibold text-slate-500">Not provided</p>
                        )}
                      </div>
                    </div>
                    {bio && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                          Bio / Description
                        </p>
                        <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700">
                          {bio}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {activeSection === 'listings' && (
                  <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      {isBusinessProfile ? 'Business Profiles' : 'All User, Service & Business Profiles'}
                    </h3>
                    {allListings.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        No listings found for this account yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {allListings.map((item) => {
                          const isBus = item._resolvedKind === 'business' || Boolean(item.businessName && !item.rate && !item.lookingFor);
                          const isSeeker = item._resolvedKind === 'seeker' || Boolean(item.lookingFor);
                          return (
                            <div
                              key={item.id}
                              className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
                            >
                              <div className="flex items-center gap-3">
                                {item.logoUrl ? (
                                  <ProtectedImage
                                    src={item.logoUrl}
                                    alt={item.title || item.businessName || 'Listing'}
                                    className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                                  />
                                ) : (
                                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                                    {isBus ? <Building2 className="h-6 w-6" /> : <Briefcase className="h-6 w-6" />}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-slate-900 truncate">
                                    {item.businessName || item.title || 'Listing'}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {isBus ? 'Business' : isSeeker ? 'Seeker' : 'Hire Service'}
                                    {item.category ? ` · ${item.category}` : ''}
                                  </p>
                                </div>
                              </div>
                              {item.description && (
                                <p className="line-clamp-3 text-[11px] leading-relaxed text-slate-600">
                                  {item.description}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {activeSection === 'earnings' && !isBusinessProfile && (
                  <div className="rounded-xl border border-emerald-200 bg-white overflow-hidden shadow-xs">
                    <UserProfitBalanceCard userId={user.uid} roleContext="service" />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
