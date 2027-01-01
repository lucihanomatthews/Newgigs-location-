import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  Wrench,
  X,
} from 'lucide-react';
import {
  db,
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  type AppAuthUser,
} from '../lib/supabaseData';
import { uploadProfilePictureToStorage } from '../lib/supabase';
import { ProtectedImage } from './ProtectedImage';
import { UserProfitBalanceCard } from './UserProfitBalanceCard';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';
import { CASUAL_GIG_TYPES } from '../data/casualGigTypes';
import { normalizeSafeWebsiteHref } from '../lib/privacyAndSafety';

interface UserProfileModalProps {
  user: AppAuthUser;
  open: boolean;
  onClose: () => void;
  isBusinessProfile: boolean;
}

type ProfileSectionTab = 'overview' | 'about' | 'listings' | 'earnings' | 'edit';
type EditableRole = 'seeker' | 'service' | 'business';

interface ProfileEditFormState {
  role: EditableRole;
  displayName: string;
  businessName: string;
  category: string;
  phone: string;
  email: string;
  location: string;
  hours: string;
  website: string;
  bio: string;
  logoUrl: string;
  coverUrl: string;
  contactPrivate: boolean;
  syncListings: boolean;
}

function compressProfileImage(file: File, maxSize = 720): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process the selected image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function UserProfileModal({ user, open, onClose, isBusinessProfile }: UserProfileModalProps) {
  const [loading, setLoading] = useState(true);
  const [activeSection, setActiveSection] = useState<ProfileSectionTab>('overview');
  const [userDocData, setUserDocData] = useState<any>(null);
  const [userListings, setUserListings] = useState<any[]>([]);
  const [businessListings, setBusinessListings] = useState<any[]>([]);

  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [editForm, setEditForm] = useState<ProfileEditFormState>({
    role: isBusinessProfile ? 'business' : 'seeker',
    displayName: '',
    businessName: '',
    category: '',
    phone: '',
    email: user.email || '',
    location: '',
    hours: '',
    website: '',
    bio: '',
    logoUrl: '',
    coverUrl: '',
    contactPrivate: false,
    syncListings: true,
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const loadProfileData = async (isActiveCheck: () => boolean) => {
    try {
      const userSnap = await getDocs(query(collection(db, 'users'), where('id', '==', user.uid)));
      if (!isActiveCheck()) return;
      const uData = !userSnap.empty
        ? userSnap.docs[0].data()
        : { email: user.email, displayName: user.email?.split('@')[0] };
      setUserDocData(uData);

      const listingsSnap = await getDocs(query(collection(db, 'marketListings'), where('userId', '==', user.uid)));
      if (!isActiveCheck()) return;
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
      if (isActiveCheck()) setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !user?.uid) return;
    setActiveSection('overview');
    setSaveFeedback(null);
    let active = true;
    setLoading(true);
    void loadProfileData(() => active);
    return () => {
      active = false;
    };
  }, [open, user?.uid, user?.email]);

  const primaryBusiness = useMemo(() => businessListings[0] || null, [businessListings]);
  const primaryUserListing = useMemo(() => userListings[0] || null, [userListings]);
  const activeSource = isBusinessProfile
    ? primaryBusiness || primaryUserListing
    : primaryUserListing || primaryBusiness;

  const detectedRole: EditableRole = useMemo(() => {
    if (isBusinessProfile) return 'business';
    const rawRole = String(userDocData?.profileType || '').toLowerCase();
    if (rawRole === 'business' || rawRole === 'service' || rawRole === 'seeker') {
      return rawRole as EditableRole;
    }
    if (primaryUserListing?._resolvedKind === 'service') return 'service';
    if (primaryBusiness && !primaryUserListing) return 'business';
    return 'seeker';
  }, [isBusinessProfile, userDocData?.profileType, primaryUserListing, primaryBusiness]);

  const openEditMode = (roleOverride?: EditableRole) => {
    const bp =
      userDocData?.businessProfile && typeof userDocData.businessProfile === 'object'
        ? userDocData.businessProfile
        : {};
    const targetRole = roleOverride || detectedRole;
    const roleListing =
      targetRole === 'business'
        ? primaryBusiness
        : userListings.find((l) => l._resolvedKind === targetRole) || primaryUserListing;

    setEditForm({
      role: targetRole,
      displayName:
        userDocData?.displayName ||
        userDocData?.fullName ||
        roleListing?.fullName ||
        user.email?.split('@')[0] ||
        '',
      businessName:
        bp.businessName ||
        roleListing?.businessName ||
        userDocData?.businessName ||
        '',
      category:
        (targetRole === 'business' ? bp.category : '') ||
        roleListing?.category ||
        userDocData?.primaryTrade ||
        CASUAL_GIG_TYPES[0] ||
        '',
      phone:
        (targetRole === 'business' ? bp.phone : '') ||
        userDocData?.phone ||
        userDocData?.contactPhone ||
        roleListing?.phone ||
        '',
      email:
        (targetRole === 'business' ? bp.contactEmail : '') ||
        userDocData?.contactEmail ||
        userDocData?.email ||
        roleListing?.email ||
        user.email ||
        '',
      location:
        (targetRole === 'business' ? bp.location : '') ||
        userDocData?.location ||
        userDocData?.city ||
        roleListing?.location ||
        '',
      hours:
        (targetRole === 'business' ? bp.hours : '') ||
        userDocData?.hours ||
        roleListing?.hours ||
        '',
      website:
        (targetRole === 'business' ? bp.website : '') ||
        userDocData?.website ||
        roleListing?.website ||
        '',
      bio:
        (targetRole === 'business' ? bp.description : '') ||
        userDocData?.bio ||
        userDocData?.description ||
        roleListing?.description ||
        '',
      logoUrl:
        (targetRole === 'business' ? bp.logoUrl : '') ||
        userDocData?.logoUrl ||
        userDocData?.avatarUrl ||
        userDocData?.photoUrl ||
        roleListing?.logoUrl ||
        '',
      coverUrl:
        userDocData?.coverUrl ||
        (targetRole === 'business' ? primaryBusiness?.coverUrl : '') ||
        '',
      contactPrivate: Boolean(
        targetRole === 'business'
          ? bp.contactPrivate ?? roleListing?.contactPrivate
          : userDocData?.contactPrivate ?? roleListing?.contactPrivate ?? roleListing?.photoPrivate
      ),
      syncListings: true,
    });
    setSaveFeedback(null);
    setActiveSection('edit');
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setSaveFeedback(null);
    try {
      const dataUrl = await compressProfileImage(file, 640);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'profile_logo.jpg');
      setEditForm((prev) => ({ ...prev, logoUrl: uploadedUrl }));
    } catch (err: any) {
      setSaveFeedback({ type: 'err', text: err?.message || 'Failed to upload photo.' });
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setSaveFeedback(null);
    try {
      const dataUrl = await compressProfileImage(file, 1100);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'profile_cover.jpg');
      setEditForm((prev) => ({ ...prev, coverUrl: uploadedUrl }));
    } catch (err: any) {
      setSaveFeedback({ type: 'err', text: err?.message || 'Failed to upload cover photo.' });
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = editForm.displayName.trim();
    const cleanBusName = editForm.businessName.trim();
    if (!cleanName && !cleanBusName) {
      setSaveFeedback({ type: 'err', text: 'Please enter your name or business name.' });
      return;
    }

    setSaving(true);
    setSaveFeedback(null);
    const now = new Date().toISOString();

    try {
      const existingBp =
        userDocData?.businessProfile && typeof userDocData.businessProfile === 'object'
          ? userDocData.businessProfile
          : {};

      const updatedBp =
        editForm.role === 'business' || editForm.role === 'service'
          ? {
              ...existingBp,
              businessName: cleanBusName || cleanName,
              category: editForm.category.trim(),
              location: editForm.location.trim(),
              phone: editForm.phone.trim(),
              contactEmail: editForm.email.trim() || user.email,
              website: editForm.website.trim(),
              hours: editForm.hours.trim(),
              description: editForm.bio.trim(),
              logoUrl: editForm.logoUrl.trim(),
              contactPrivate: editForm.contactPrivate,
            }
          : existingBp;

      const userPayload: Record<string, any> = {
        email: user.email,
        displayName: cleanName || cleanBusName,
        fullName: cleanName || cleanBusName,
        businessName: cleanBusName || existingBp.businessName || '',
        profileType: editForm.role,
        primaryTrade: editForm.category.trim(),
        phone: editForm.phone.trim(),
        contactPhone: editForm.phone.trim(),
        contactEmail: editForm.email.trim() || user.email,
        location: editForm.location.trim(),
        hours: editForm.hours.trim(),
        website: editForm.website.trim(),
        bio: editForm.bio.trim(),
        description: editForm.bio.trim(),
        logoUrl: editForm.logoUrl.trim(),
        coverUrl: editForm.coverUrl.trim(),
        contactPrivate: editForm.contactPrivate,
        businessProfile: updatedBp,
        updatedAt: now,
      };

      await setDoc(doc(db, 'users', user.uid), userPayload, { merge: true });

      // Sync updated profile info to active listings owned by this user if requested
      if (editForm.syncListings) {
        const targetListings =
          editForm.role === 'business'
            ? businessListings
            : userListings.filter((l) => l._resolvedKind === editForm.role);

        await Promise.all(
          targetListings.map((listing) => {
            const listingPatch: Record<string, any> = {
              location: editForm.location.trim(),
              phone: editForm.phone.trim(),
              email: editForm.email.trim() || user.email,
              website: editForm.website.trim(),
              hours: editForm.hours.trim(),
              description: editForm.bio.trim(),
              logoUrl: editForm.logoUrl.trim(),
              updatedAt: now,
            };
            if (editForm.category.trim()) {
              listingPatch.category = editForm.category.trim();
            }
            if (editForm.role === 'business') {
              listingPatch.businessName = cleanBusName || cleanName;
              listingPatch.contactPrivate = editForm.contactPrivate;
            } else if (editForm.role === 'service') {
              listingPatch.businessName = cleanBusName || cleanName;
            } else {
              listingPatch.fullName = cleanName || cleanBusName;
              listingPatch.photoPrivate = editForm.contactPrivate;
            }
            return setDoc(doc(db, 'marketListings', listing.id), listingPatch, { merge: true });
          })
        );
      }

      await loadProfileData(() => true);
      setSaveFeedback({ type: 'ok', text: 'Profile updated successfully.' });
      setActiveSection('overview');
    } catch (err: any) {
      setSaveFeedback({ type: 'err', text: err?.message || 'Could not save profile changes.' });
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const bp =
    userDocData?.businessProfile && typeof userDocData.businessProfile === 'object'
      ? userDocData.businessProfile
      : null;

  const displayName =
    (isBusinessProfile ? primaryBusiness?.businessName || primaryBusiness?.title || bp?.businessName : null) ||
    userDocData?.displayName ||
    userDocData?.fullName ||
    activeSource?.fullName ||
    activeSource?.businessName ||
    user.email?.split('@')[0] ||
    'User';

  const headline =
    (isBusinessProfile
      ? primaryBusiness?.category || bp?.category || 'Business Profile'
      : userDocData?.primaryTrade ||
        primaryUserListing?.title ||
        primaryUserListing?.category ||
        (detectedRole === 'service' ? 'Service Provider' : 'Seeker Profile'));

  const phone =
    (isBusinessProfile ? primaryBusiness?.phone || bp?.phone : null) ||
    userDocData?.phone ||
    userDocData?.contactPhone ||
    activeSource?.phone ||
    activeSource?.contactPhone;

  const email =
    (isBusinessProfile ? primaryBusiness?.email || bp?.contactEmail : null) ||
    userDocData?.contactEmail ||
    userDocData?.email ||
    activeSource?.email ||
    user.email;

  const logoUrl =
    (isBusinessProfile ? primaryBusiness?.logoUrl || bp?.logoUrl : null) ||
    userDocData?.logoUrl ||
    userDocData?.avatarUrl ||
    userDocData?.photoUrl ||
    activeSource?.logoUrl;

  const coverUrl =
    userDocData?.coverUrl ||
    (isBusinessProfile ? primaryBusiness?.coverUrl || primaryBusiness?.logoUrl : null) ||
    primaryBusiness?.logoUrl;

  const location =
    (isBusinessProfile ? primaryBusiness?.location || bp?.location : null) ||
    userDocData?.location ||
    userDocData?.city ||
    activeSource?.location;

  const website =
    (isBusinessProfile ? primaryBusiness?.website || bp?.website : null) ||
    userDocData?.website ||
    activeSource?.website;

  const bio =
    (isBusinessProfile ? primaryBusiness?.description || bp?.description : null) ||
    userDocData?.bio ||
    userDocData?.description ||
    activeSource?.description;

  const hours =
    (isBusinessProfile ? primaryBusiness?.hours || bp?.hours : null) ||
    userDocData?.hours ||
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
                    className="h-full w-full object-cover opacity-70 scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/25 to-transparent" />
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
                    <button
                      type="button"
                      onClick={() => openEditMode()}
                      title="Edit profile photo & details"
                      className="absolute bottom-1.5 right-1.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-slate-700 shadow-sm transition hover:bg-emerald-600 hover:text-white"
                    >
                      <Camera className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Display Name & Subtitle */}
                  <div className="min-w-0 pt-1 sm:pb-1">
                    <div className="flex items-center gap-1.5">
                      <h2
                        id="user-profile-modal-title"
                        className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 leading-tight truncate"
                      >
                        {displayName}
                      </h2>
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    </div>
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

                {/* Quick Action Buttons (Facebook Profile CTA style) */}
                <div className="flex flex-wrap items-center gap-2 pt-1 sm:pb-1">
                  <button
                    type="button"
                    onClick={() => (activeSection === 'edit' ? setActiveSection('overview') : openEditMode())}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold shadow-xs transition active:scale-95 ${
                      activeSection === 'edit'
                        ? 'bg-slate-800 text-white hover:bg-slate-900'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{activeSection === 'edit' ? 'View Profile' : 'Edit Profile'}</span>
                  </button>
                  {phone && (
                    <a
                      href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-200"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Call</span>
                    </a>
                  )}
                  {email && (
                    <a
                      href={`mailto:${email}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-200"
                    >
                      <Mail className="h-3.5 w-3.5 text-slate-600" />
                      <span>Email</span>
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
                <button
                  type="button"
                  onClick={() => openEditMode()}
                  className={`relative whitespace-nowrap rounded-lg px-3.5 py-2.5 text-xs font-semibold transition ${
                    activeSection === 'edit'
                      ? 'text-emerald-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  Edit Profile
                  {activeSection === 'edit' && (
                    <span className="absolute right-2 bottom-0 left-2 h-[3px] rounded-t-full bg-emerald-600" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Feedback Toast */}
          {saveFeedback && (
            <div className="px-3 sm:px-5 pt-3">
              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xs ${
                  saveFeedback.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <span className="flex items-center gap-2">
                  {saveFeedback.type === 'ok' && <Check className="h-4 w-4 text-emerald-600" />}
                  {saveFeedback.text}
                </span>
                <button
                  type="button"
                  onClick={() => setSaveFeedback(null)}
                  aria-label="Dismiss"
                  className="opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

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
                        <div className="flex items-center justify-between">
                          <h3 className="font-display text-sm font-bold text-slate-900">Intro</h3>
                          <button
                            type="button"
                            onClick={() => openEditMode()}
                            className="text-[11px] font-semibold text-emerald-700 hover:underline"
                          >
                            Edit
                          </button>
                        </div>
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
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        About &amp; Contact Information
                      </h3>
                      <button
                        type="button"
                        onClick={() => openEditMode()}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit Info</span>
                      </button>
                    </div>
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

                {activeSection === 'edit' && (
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs space-y-5"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          Edit &amp; Update Profile
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Seekers, services, and businesses can update profile details anytime.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveSection('overview')}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                      >
                        Cancel
                      </button>
                    </div>

                    {/* Profile Role Selector */}
                    <div>
                      <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1.5">
                        Profile Type
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'seeker', label: 'Seeker', icon: User },
                            { id: 'service', label: 'Hire Service', icon: Briefcase },
                            { id: 'business', label: 'Business', icon: Building2 },
                          ] as const
                        ).map((opt) => {
                          const Icon = opt.icon;
                          const selected = editForm.role === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => openEditMode(opt.id)}
                              className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                                selected
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-2xs'
                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Profile Picture / Logo & Cover Photo Uploads */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-700">
                            {editForm.role === 'business'
                              ? 'Business Logo'
                              : editForm.role === 'service'
                                ? 'Service Logo / Photo'
                                : 'Profile Photo'}
                          </span>
                          {editForm.logoUrl && (
                            <button
                              type="button"
                              onClick={() => setEditForm((prev) => ({ ...prev, logoUrl: '' }))}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600 hover:underline"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {editForm.logoUrl ? (
                            <ProtectedImage
                              src={editForm.logoUrl}
                              alt="Profile preview"
                              className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-emerald-500/30"
                            />
                          ) : (
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-500">
                              <User className="h-6 w-6" />
                            </div>
                          )}
                          <div>
                            <input
                              ref={logoInputRef}
                              type="file"
                              accept="image/*"
                              onChange={handleUploadLogo}
                              className="hidden"
                            />
                            <button
                              type="button"
                              disabled={uploadingLogo}
                              onClick={() => logoInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                            >
                              {uploadingLogo ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Camera className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                              <span>{uploadingLogo ? 'Uploading...' : 'Upload Photo'}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-slate-700">
                            Cover Photo Banner
                          </span>
                          {editForm.coverUrl && (
                            <button
                              type="button"
                              onClick={() => setEditForm((prev) => ({ ...prev, coverUrl: '' }))}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600 hover:underline"
                            >
                              <Trash2 className="h-3 w-3" />
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {editForm.coverUrl ? (
                            <ProtectedImage
                              src={editForm.coverUrl}
                              alt="Cover preview"
                              className="h-14 w-20 shrink-0 rounded-lg object-cover ring-1 ring-slate-200"
                            />
                          ) : (
                            <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-slate-800 to-emerald-800 text-white/70 text-[10px] font-medium">
                              Default
                            </div>
                          )}
                          <div>
                            <input
                              ref={coverInputRef}
                              type="file"
                              accept="image/*"
                              onChange={handleUploadCover}
                              className="hidden"
                            />
                            <button
                              type="button"
                              disabled={uploadingCover}
                              onClick={() => coverInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                            >
                              {uploadingCover ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Camera className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                              <span>{uploadingCover ? 'Uploading...' : 'Change Cover'}</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Text Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                          {editForm.role === 'business'
                            ? 'Owner / Contact Name'
                            : 'Full / Display Name *'}
                        </label>
                        <input
                          type="text"
                          value={editForm.displayName}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, displayName: e.target.value }))
                          }
                          placeholder="Your name"
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>

                      {(editForm.role === 'business' || editForm.role === 'service') && (
                        <div>
                          <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                            {editForm.role === 'business' ? 'Business Name *' : 'Service / Brand Name'}
                          </label>
                          <input
                            type="text"
                            value={editForm.businessName}
                            onChange={(e) =>
                              setEditForm((prev) => ({ ...prev, businessName: e.target.value }))
                            }
                            placeholder={
                              editForm.role === 'business' ? 'e.g. Apex Plumbing Ltd' : 'e.g. QuickFix Services'
                            }
                            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                          Trade / Category
                        </label>
                        <select
                          value={editForm.category}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, category: e.target.value }))
                          }
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                        >
                          <option value="">Select trade or category</option>
                          {CASUAL_GIG_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          value={editForm.phone}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, phone: e.target.value }))
                          }
                          placeholder="+1 555 0199"
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                          Contact Email
                        </label>
                        <input
                          type="email"
                          value={editForm.email}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, email: e.target.value }))
                          }
                          placeholder="email@example.com"
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                          Location / Area
                        </label>
                        <LocationAutocompleteInput
                          value={editForm.location}
                          onChange={(val) =>
                            setEditForm((prev) => ({ ...prev, location: val }))
                          }
                          mode="area"
                          placeholder="City, neighborhood, or area"
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                          Operating Hours / Availability
                        </label>
                        <input
                          type="text"
                          value={editForm.hours}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, hours: e.target.value }))
                          }
                          placeholder="e.g. Mon–Sat 8am–6pm"
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                          Website / Portfolio
                        </label>
                        <input
                          type="url"
                          value={editForm.website}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, website: e.target.value }))
                          }
                          placeholder="https://example.com"
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-semibold tracking-wider text-slate-500 uppercase mb-1">
                        Bio / Overview / Description
                      </label>
                      <textarea
                        rows={3}
                        value={editForm.bio}
                        onChange={(e) =>
                          setEditForm((prev) => ({ ...prev, bio: e.target.value }))
                        }
                        placeholder="Describe your skills, services, or business..."
                        className="w-full rounded-lg border border-slate-300 bg-white p-3 text-xs leading-relaxed text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                      />
                    </div>

                    {/* Privacy & Sync Checkboxes */}
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-700 select-none">
                        <input
                          type="checkbox"
                          checked={editForm.contactPrivate}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, contactPrivate: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        <span>
                          {editForm.role === 'seeker'
                            ? 'Keep my profile photo private on listings'
                            : 'Keep contact details private on listings'}
                        </span>
                      </label>

                      <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-700 select-none">
                        <input
                          type="checkbox"
                          checked={editForm.syncListings}
                          onChange={(e) =>
                            setEditForm((prev) => ({ ...prev, syncListings: e.target.checked }))
                          }
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Sync updated details to my active {editForm.role === 'business' ? 'business' : editForm.role === 'service' ? 'service' : 'seeker'} listings
                        </span>
                      </label>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setActiveSection('overview')}
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={saving || uploadingLogo || uploadingCover}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {saving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                        <span>{saving ? 'Saving...' : 'Save Profile'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
