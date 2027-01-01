import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  User,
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

export function UserProfileModal({ user, open, onClose, isBusinessProfile }: UserProfileModalProps) {
  const [loading, setLoading] = useState(true);
  const [userDocData, setUserDocData] = useState<any>(null);
  const [userListings, setUserListings] = useState<any[]>([]);
  const [businessListings, setBusinessListings] = useState<any[]>([]);

  useEffect(() => {
    if (!open || !user?.uid) return;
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
          if (kind === 'seeker' || item.lookingFor) seekers.push(item);
          else if (kind === 'service' || item.rate) services.push(item);
          else if (kind === 'business' || item.businessName) businesses.push(item);
          else vacancies.push(item);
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

  if (!open) return null;

  const displayName = userDocData?.displayName || userDocData?.fullName || user.email?.split('@')[0] || 'User';
  const phone = userDocData?.phone || userDocData?.contactPhone;
  const email = userDocData?.email || user.email;
  const logoUrl = userDocData?.logoUrl || userDocData?.avatarUrl || userDocData?.photoUrl;
  const location = userDocData?.location || userDocData?.city;
  const bio = userDocData?.bio || userDocData?.description;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {logoUrl ? (
                <ProtectedImage
                  src={logoUrl}
                  alt={displayName}
                  className="h-12 w-12 shrink-0 rounded-xl object-cover ring-2 ring-emerald-400/40"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-2 ring-emerald-400/40">
                  <User className="h-6 w-6" strokeWidth={2.2} />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                    {isBusinessProfile ? 'Business Profile' : 'User & Service Profile'}
                  </span>
                </div>
                <h2
                  id="user-profile-modal-title"
                  className="font-display mt-1 truncate text-base font-bold leading-snug text-white"
                >
                  {displayName}
                </h2>
                <p className="truncate text-xs text-slate-300">{email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 text-xs text-slate-700">
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-xs text-slate-500 shadow-2xs">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>Loading profile information...</span>
            </div>
          ) : (
            <>
              {/* Contact Information Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Contact Information &amp; Details
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {email && (
                    <a
                      href={`mailto:${email}`}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2 text-xs text-slate-800 hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-200 transition truncate"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="truncate">{email}</span>
                    </a>
                  )}
                  {phone ? (
                    <a
                      href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2 text-xs text-slate-800 hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-200 transition truncate"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span className="truncate">{phone}</span>
                    </a>
                  ) : (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/40 p-2 text-xs text-slate-400">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                      <span>No phone provided</span>
                    </div>
                  )}
                  {location && (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2 text-xs text-slate-800 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{location}</span>
                    </div>
                  )}
                  {userDocData?.website && (
                    <a
                      href={normalizeSafeWebsiteHref(userDocData.website) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2 text-xs text-emerald-700 hover:bg-emerald-50 transition truncate"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">Website</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  )}
                </div>

                {bio && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-semibold text-slate-900 mb-1">Bio / Overview:</p>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      {bio}
                    </p>
                  </div>
                )}
              </div>

              {/* Profit Balance Card (Except in business profile) */}
              {!isBusinessProfile && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-2xs space-y-2">
                  <p className="text-[10px] font-semibold tracking-wider text-emerald-800 uppercase">
                    Earnings &amp; Profit Balance
                  </p>
                  <UserProfitBalanceCard userId={user.uid} roleContext="service" />
                </div>
              )}

              {/* User Listings & Business Profiles */}
              {(userListings.length > 0 || businessListings.length > 0) && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                  <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                    Active Listings &amp; Profiles
                  </p>
                  <div className="space-y-2">
                    {userListings.map((listing) => (
                      <div key={listing.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                            <Briefcase className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{listing.title || 'Listing'}</p>
                            <p className="text-[10px] text-slate-500 truncate">{listing.category || listing.location || 'Active'}</p>
                          </div>
                        </div>
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 shrink-0">
                          Active
                        </span>
                      </div>
                    ))}
                    {businessListings.map((bus) => (
                      <div key={bus.id} className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/40 p-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{bus.businessName || bus.title || 'Business'}</p>
                            <p className="text-[10px] text-slate-500 truncate">{bus.category || bus.location || 'Business Profile'}</p>
                          </div>
                        </div>
                        <span className="rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 shrink-0">
                          Business
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-white px-5 py-3.5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
