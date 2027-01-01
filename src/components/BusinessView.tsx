import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Flag,
  Globe,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Phone,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
  Wrench,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';
import { uploadProfilePictureToStorage } from '../lib/supabase';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';
import {
  matchesLocationFilter,
  type LocationFilterValue,
} from './LocationFilterDropdown';
import { BUSINESS_WORK_TRADES } from '../data/casualGigTypes';
import type { UserRatingsMap } from '../hooks/useUserRatings';
import { play3DBellSound, unlockAudioContext } from '../lib/sounds';
import { formatCurrencyText, formatUserInputWithCurrency } from '../lib/currency';
import { useUserCurrency } from '../hooks/useUserCurrency';
import {
  checkContentSafety,
  checkWebsiteSafety,
  getReportedListingIds,
  isRecordSafe,
  maskSensitivePrivateText,
  normalizeSafeWebsiteHref,
} from '../lib/privacyAndSafety';
import { ProtectedImage } from './ProtectedImage';
import { SafetyReportModal } from './SafetyReportModal';

export interface BusinessListing {
  id: string;
  userId: string;
  title: string;
  businessName: string;
  category: string;
  location: string;
  rate: string;
  currencyCode?: string;
  description: string;
  phone: string;
  email: string;
  website: string;
  hours: string;
  contactPrivate: boolean;
  logoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface BusinessFormState {
  title: string;
  businessName: string;
  category: string;
  location: string;
  rate: string;
  description: string;
  phone: string;
  email: string;
  website: string;
  hours: string;
  contactPrivate: boolean;
  logoUrl: string;
}

interface BusinessViewProps {
  user: AppAuthUser;
  searchQuery: string;
  selectedCategory?: string;
  onClearCategory?: () => void;
  locationFilter?: LocationFilterValue;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onModalOpenChange?: (open: boolean) => void;
  onlineUsers?: Record<string, boolean>;
  userRatings?: UserRatingsMap;
  onCreateVacancy?: () => void;
  onCreateGig?: () => void;
}

const EMPTY_FORM = (defaults?: Partial<BusinessFormState>): BusinessFormState => ({
  title: defaults?.title || '',
  businessName: defaults?.businessName || '',
  category: defaults?.category || '',
  location: defaults?.location || '',
  rate: defaults?.rate || '',
  description: defaults?.description || '',
  phone: defaults?.phone || '',
  email: defaults?.email || '',
  website: defaults?.website || '',
  hours: defaults?.hours || '',
  contactPrivate: Boolean(defaults?.contactPrivate),
  logoUrl: defaults?.logoUrl || '',
});

function compressBusinessLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const maxSize = 640;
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

function mapDocToBusiness(id: string, raw: any): BusinessListing | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type !== 'business') return null;
  if (raw.status === 'draft' || raw.isPosted === false) return null;
  if (!isRecordSafe(raw)) return null;
  const businessName = typeof raw.businessName === 'string' ? raw.businessName.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (!businessName && !title && !description) return null;
  return {
    id,
    userId:
      typeof raw.userId === 'string'
        ? raw.userId
        : typeof raw.user_id === 'string'
          ? raw.user_id
          : '',
    title: title || businessName || 'Business',
    businessName,
    category: typeof raw.category === 'string' ? raw.category : '',
    location: typeof raw.location === 'string' ? raw.location : '',
    rate: typeof raw.rate === 'string' ? raw.rate : '',
    currencyCode: typeof raw.currencyCode === 'string' ? raw.currencyCode : undefined,
    description,
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    website: typeof raw.website === 'string' ? raw.website : '',
    hours: typeof raw.hours === 'string' ? raw.hours : '',
    contactPrivate: Boolean(raw.contactPrivate),
    logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function BusinessView({
  user,
  searchQuery,
  selectedCategory = 'All',
  onClearCategory,
  locationFilter,
  createModalOpen,
  onCloseCreateModal,
  onOpenCreateModal,
  onModalOpenChange,
  onlineUsers = {},
  userRatings = {},
  onCreateVacancy,
  onCreateGig,
}: BusinessViewProps) {
  const userCurrency = useUserCurrency();
  const [businesses, setBusinesses] = useState<BusinessListing[]>([]);
  const [userProfileType, setUserProfileType] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingBusiness, setEditingBusiness] = useState<BusinessListing | null>(null);
  const [form, setForm] = useState<BusinessFormState>(() => EMPTY_FORM({ email: user.email }));
  const [profileDefaults, setProfileDefaults] = useState<Partial<BusinessFormState>>({
    email: user.email,
  });
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [reportedIds, setReportedIds] = useState<Set<string>>(() =>
    getReportedListingIds(user.uid)
  );
  const [reportTarget, setReportTarget] = useState<{
    listingId: string;
    listingType: 'business';
    listingTitle: string;
  } | null>(null);
  const [fullScreenLogo, setFullScreenLogo] = useState<{ url: string; title: string } | null>(null);
  const [formLogoBroken, setFormLogoBroken] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [popupMessage, setPopupMessage] = useState<{ title: string; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isCustomTrade, setIsCustomTrade] = useState(false);

  const CUSTOM_TRADE_VALUE = '__custom__';

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const modalVisible = createModalOpen || editingBusiness !== null;

  useEffect(() => {
    setReportedIds(getReportedListingIds(user.uid));
    const onHiddenUpdated = () => setReportedIds(getReportedListingIds(user.uid));
    window.addEventListener('casually:safety-hidden-updated', onHiddenUpdated);
    return () => window.removeEventListener('casually:safety-hidden-updated', onHiddenUpdated);
  }, [user.uid]);

  useEffect(() => {
    if (!fullScreenLogo) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreenLogo(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [fullScreenLogo]);

  useEffect(() => {
    onModalOpenChange?.(modalVisible);
    return () => {
      if (modalVisible) onModalOpenChange?.(false);
    };
  }, [modalVisible, onModalOpenChange]);

  useEffect(() => {
    if (!popupMessage) return;
    unlockAudioContext();
    play3DBellSound();
    const timer = window.setTimeout(() => setPopupMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [popupMessage]);

  useEffect(() => {
    const colRef = collection(db, 'marketListings');
    const unsub = onSnapshot(colRef, (snap) => {
      const next: BusinessListing[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToBusiness(d.id, d.data());
        if (mapped) next.push(mapped);
      });
      next.sort((a, b) => {
        const ta = a.updatedAt || a.createdAt ? new Date(a.updatedAt || a.createdAt || '').getTime() : 0;
        const tb = b.updatedAt || b.createdAt ? new Date(b.updatedAt || b.createdAt || '').getTime() : 0;
        return tb - ta;
      });
      setBusinesses(next);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'users', user.uid))
      .then((snap) => {
        if (!active) return;
        const data = snap.exists() ? snap.data() : null;
        const pt =
          typeof data?.profileType === 'string'
            ? data.profileType.trim().toLowerCase()
            : '';
        setUserProfileType(pt);
        const bp = data?.businessProfile && typeof data.businessProfile === 'object' ? data.businessProfile : {};
        const fallbackCategory =
          typeof bp.category === 'string' && bp.category.trim()
            ? bp.category
            : typeof data?.primaryTrade === 'string'
              ? data.primaryTrade
              : '';
        setProfileDefaults({
          businessName: typeof bp.businessName === 'string' ? bp.businessName : '',
          category: fallbackCategory,
          location: typeof bp.location === 'string' ? bp.location : '',
          phone: typeof bp.phone === 'string' ? bp.phone : '',
          email: typeof bp.contactEmail === 'string' && bp.contactEmail.trim() ? bp.contactEmail : user.email,
          website: typeof bp.website === 'string' ? bp.website : '',
          hours: typeof bp.hours === 'string' ? bp.hours : '',
          contactPrivate: Boolean(bp.contactPrivate),
          logoUrl: typeof bp.logoUrl === 'string' ? bp.logoUrl : undefined,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.uid, user.email]);

  useEffect(() => {
    if (createModalOpen && !editingBusiness) {
      const initialCategory =
        selectedCategory !== 'All' ? selectedCategory : profileDefaults.category || '';
      setForm(
        EMPTY_FORM({
          ...profileDefaults,
          category: initialCategory,
        })
      );
      setIsCustomTrade(Boolean(initialCategory && !BUSINESS_WORK_TRADES.includes(initialCategory)));
      setFormLogoBroken(false);
      setFormError(null);
    }
  }, [createModalOpen, editingBusiness, profileDefaults, selectedCategory]);

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = selectedCategory === 'All' ? '' : selectedCategory.toLowerCase();
    const catKeywords = cat
      ? cat
          .split(/[&/,]+/)
          .map((part) => part.trim())
          .filter((part) => part.length >= 3)
      : [];

    return businesses.filter((b) => {
      if (reportedIds.has(b.id)) return false;
      if (cat) {
        const haystack = [b.category, b.title, b.businessName, b.description].join(' ').toLowerCase();
        const matchesCategory =
          haystack.includes(cat) ||
          catKeywords.some((kw) => haystack.includes(kw));
        if (!matchesCategory) return false;
      }
      if (!matchesLocationFilter([b.location], locationFilter)) {
        return false;
      }
      if (!q) return true;
      return [b.title, b.businessName, b.category, b.location, b.description, b.rate]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [businesses, searchQuery, selectedCategory, locationFilter, reportedIds]);

  const closeModal = () => {
    setEditingBusiness(null);
    setFormError(null);
    onCloseCreateModal();
  };

  const handleOpenEdit = (business: BusinessListing) => {
    setEditingBusiness(business);
    setFormLogoBroken(false);
    setFormError(null);
    setIsCustomTrade(Boolean(business.category && !BUSINESS_WORK_TRADES.includes(business.category)));
    setForm({
      title: business.title,
      businessName: business.businessName,
      category: business.category,
      location: business.location,
      rate: business.rate,
      description: business.description,
      phone: business.phone,
      email: business.email,
      website: business.website,
      hours: business.hours,
      contactPrivate: business.contactPrivate,
      logoUrl: business.logoUrl || '',
    });
  };

  const handleLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select an image file for the business logo.');
      return;
    }
    setUploadingLogo(true);
    setFormError(null);
    try {
      const dataUrl = await compressBusinessLogo(file);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'business_logo.jpg');
      setFormLogoBroken(false);
      setForm((prev) => ({ ...prev, logoUrl: uploadedUrl }));
    } catch (err: any) {
      setFormError(err?.message || 'Could not upload business logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = form.title.trim();
    const cleanBusinessName = form.businessName.trim();
    const cleanDescription = form.description.trim();
    if (!cleanTitle && !cleanBusinessName) {
      setFormError('Please enter a business name or headline.');
      return;
    }
    if (!cleanDescription) {
      setFormError('Please enter a description of the business.');
      return;
    }
    if (!form.phone.trim() && !form.email.trim()) {
      setFormError('Please provide at least a phone number or contact email.');
      return;
    }

    const safetyCheck = checkContentSafety(
      cleanTitle,
      cleanBusinessName,
      form.category,
      form.location,
      form.rate,
      cleanDescription,
      form.hours
    );
    if (!safetyCheck.safe) {
      setFormError(safetyCheck.reason || 'Content violates Casually safety guidelines.');
      return;
    }
    const websiteCheck = checkWebsiteSafety(form.website);
    if (!websiteCheck.safe) {
      setFormError(websiteCheck.reason || 'Website link is not allowed.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      const payload = {
        type: 'business',
        userId: user.uid,
        title: cleanTitle || cleanBusinessName,
        businessName: cleanBusinessName || cleanTitle,
        category: form.category.trim(),
        location: form.location.trim(),
        rate: formatUserInputWithCurrency(form.rate, userCurrency),
        currencyCode: userCurrency.currencyCode,
        description: cleanDescription,
        phone: form.phone.trim(),
        email: form.email.trim(),
        website: form.website.trim(),
        hours: form.hours.trim(),
        contactPrivate: Boolean(form.contactPrivate),
        logoUrl: form.logoUrl.trim(),
        status: 'posted',
        isPosted: true,
        updatedAt: now,
      };

      if (editingBusiness) {
        await setDoc(
          doc(db, 'marketListings', editingBusiness.id),
          payload,
          { merge: true }
        );
        setBrokenLogoIds((prev) => {
          const next = { ...prev };
          delete next[editingBusiness.id];
          return next;
        });
        setPopupMessage({
          title: 'Updated',
          text: 'Your business listing has been updated.',
        });
      } else {
        await addDoc(collection(db, 'marketListings'), {
          ...payload,
          createdAt: now,
        });
        setPopupMessage({
          title: 'Posted',
          text: 'Your business is now live for all users to view.',
        });
      }
      closeModal();
    } catch (err: any) {
      setFormError(err?.message || 'Could not save business listing.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (business: BusinessListing) => {
    setDeletingId(business.id);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'marketListings', business.id));
      setFeedback({ type: 'ok', text: 'Business listing removed.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not delete business listing.' });
    } finally {
      setDeletingId(null);
    }
  };

  const hasOwnBusinessListing = businesses.some((b) => b.userId === user.uid);
  const isBusinessAccount =
    userProfileType === 'business' ||
    (userProfileType !== 'seeker' && userProfileType !== 'service' && hasOwnBusinessListing);

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl overflow-x-hidden px-3 pt-28 pb-8 sm:px-5">
      {isBusinessAccount && (onCreateVacancy || onCreateGig) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 shadow-sm backdrop-blur-md">
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900">Hire staff or workers</p>
            <p className="text-[11px] text-slate-500">
              Vacancy and GiG posts appear in the Vacancies and GiGs features.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onCreateVacancy && (
              <button
                type="button"
                onClick={onCreateVacancy}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-95"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                <span>Create Vacancy</span>
              </button>
            )}
            {onCreateGig && (
              <button
                type="button"
                onClick={onCreateGig}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50 active:scale-95"
              >
                <Wrench className="h-3.5 w-3.5 text-emerald-700" />
                <span>Create GiG</span>
              </button>
            )}
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`mb-4 flex items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-xs font-medium shadow-sm backdrop-blur-md ${
            feedback.type === 'ok'
              ? 'bg-emerald-50/95 text-emerald-800'
              : 'bg-red-50/95 text-red-700'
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

      {loading ? (
        <div className="flex justify-center pt-10">
          <div className="flex items-center gap-2 rounded-2xl bg-white/95 px-5 py-3.5 text-sm font-medium text-slate-600 shadow-sm backdrop-blur-md">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Loading businesses…</span>
          </div>
        </div>
      ) : filteredBusinesses.length === 0 ? (
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-white/95 p-7 text-center shadow-md backdrop-blur-md">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Building2 className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2 className="font-display mt-3 text-base font-bold text-slate-900">
            {searchQuery.trim()
              ? 'No matching businesses'
              : selectedCategory !== 'All'
                ? `No ${selectedCategory} businesses yet`
                : 'No businesses listed yet'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {searchQuery.trim()
              ? 'Try a different search term or clear the search bar.'
              : selectedCategory !== 'All'
                ? `Be the first to list a ${selectedCategory} business, or view all trades.`
                : 'Use the + icon inside the search bar to list your business.'}
          </p>
          {!searchQuery.trim() && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenCreateModal}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>Add business</span>
              </button>
              {selectedCategory !== 'All' && onClearCategory && (
                <button
                  type="button"
                  onClick={onClearCategory}
                  className="inline-flex min-h-[42px] items-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Show all
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBusinesses.map((business) => {
            const isOwner = business.userId === user.uid;
            const isExpanded = Boolean(expandedIds[business.id]);
            const hideContactForViewer = !isOwner && business.contactPrivate;
            const metaParts = [business.businessName, business.category, business.location].filter(Boolean);
            const safeWebsite = normalizeSafeWebsiteHref(business.website);
            const hasContactDetails = Boolean(
              business.phone || business.email || business.hours || business.website
            );

            return (
              <article
                key={business.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur-md transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <div className="relative h-10 w-10 shrink-0">
                      {business.logoUrl && !brokenLogoIds[business.id] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFullScreenLogo({
                              url: business.logoUrl!,
                              title: business.businessName || business.title,
                            })
                          }
                          aria-label={`View ${business.businessName || business.title} logo full screen`}
                          title="View protected logo"
                          className="h-10 w-10 overflow-hidden rounded-lg bg-slate-100 transition hover:opacity-90 active:scale-95"
                        >
                          <ProtectedImage
                            src={business.logoUrl}
                            alt={business.businessName || business.title}
                            onError={() =>
                              setBrokenLogoIds((prev) => ({ ...prev, [business.id]: true }))
                            }
                          />
                        </button>
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-emerald-700">
                          <Building2 className="h-4 w-4" strokeWidth={2} />
                        </div>
                      )}
                      {Boolean(business.userId && onlineUsers[business.userId]) && (
                        <span
                          aria-label="Online"
                          title="Online"
                          className="pointer-events-none absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display break-words text-sm font-bold leading-snug text-slate-900">
                        {business.title}
                      </h2>
                      {metaParts.length > 0 && (
                        <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-500">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                      {business.userId && userRatings[business.userId] ? (
                        <div
                          aria-label={`Rated ${userRatings[business.userId].avg} out of 5 stars from ${userRatings[business.userId].count} review${userRatings[business.userId].count > 1 ? 's' : ''}`}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200/80 shadow-2xs"
                        >
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3 w-3 ${
                                  s <= Math.round(userRatings[business.userId].avg)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-amber-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="tabular-nums font-bold">
                            {userRatings[business.userId].avg.toFixed(1)}
                          </span>
                          <span className="font-normal text-amber-700/80 tabular-nums">
                            ({userRatings[business.userId].count} {userRatings[business.userId].count === 1 ? 'rating' : 'ratings'})
                          </span>
                        </div>
                      ) : (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          <Star className="h-2.5 w-2.5 text-slate-400" />
                          <span>No ratings yet</span>
                        </div>
                      )}
                    </div>
                  </div>
                  {isOwner && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(business)}
                        aria-label={`Edit ${business.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === business.id}
                        onClick={() => void handleDelete(business)}
                        aria-label={`Delete ${business.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        {deletingId === business.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 break-words text-xs font-semibold tabular-nums text-emerald-700">
                    {business.rate
                      ? formatCurrencyText(business.rate, userCurrency, business.currencyCode)
                      : '\u00A0'}
                  </p>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [business.id]: !prev[business.id],
                      }))
                    }
                    className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-slate-100 px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-200 hover:text-slate-900"
                  >
                    <span>{isExpanded ? 'Hide' : 'Expand'}</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>

                {isExpanded && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="whitespace-pre-line break-words text-xs leading-relaxed text-slate-700">
                      {maskSensitivePrivateText(business.description)}
                    </p>

                    {(hasContactDetails || hideContactForViewer) && (
                      <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900">Contact</p>
                          {isOwner && business.contactPrivate && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                              <Lock className="h-3 w-3" />
                              <span>Private (hidden from others)</span>
                            </span>
                          )}
                        </div>

                        {hideContactForViewer ? (
                          <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-slate-600">
                            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                            <div>
                              <p className="font-semibold text-slate-800">
                                Contact information is private
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                                This business keeps its phone, email, hours, and website private.
                              </p>
                            </div>
                          </div>
                        ) : (
                          <>
                            {business.phone && (
                              <a
                                href={`tel:${business.phone.replace(/[^\d+]/g, '')}`}
                                className="flex items-start gap-2 tabular-nums text-slate-700 hover:text-emerald-700 hover:underline"
                              >
                                <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="break-words">{business.phone}</span>
                              </a>
                            )}
                            {business.email && (
                              <a
                                href={`mailto:${business.email}`}
                                className="flex items-start gap-2 text-slate-700 hover:text-emerald-700 hover:underline"
                              >
                                <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="break-all">{business.email}</span>
                              </a>
                            )}
                            {business.hours && (
                              <p className="flex items-start gap-2 tabular-nums text-slate-600">
                                <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                                <span className="break-words">{business.hours}</span>
                              </p>
                            )}
                            {business.website && (
                              <div className="flex items-start gap-2">
                                <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                                {safeWebsite ? (
                                  <a
                                    href={safeWebsite}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="break-all text-emerald-700 hover:underline"
                                  >
                                    {business.website.replace(/^https?:\/\//i, '')}
                                  </a>
                                ) : (
                                  <span className="break-all text-slate-600">{business.website}</span>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {!isOwner && (
                      <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              listingId: business.id,
                              listingType: 'business',
                              listingTitle: business.businessName || business.title,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition hover:text-rose-600"
                        >
                          <Flag className="h-3 w-3" />
                          <span>Report</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Business Listing Modal */}
      {modalVisible && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="business-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur-md">
              <h2 id="business-modal-title" className="font-display truncate text-sm font-bold text-slate-900">
                {editingBusiness ? 'Edit business' : 'Add business'}
              </h2>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="submit"
                  form="business-listing-form"
                  disabled={saving || uploadingLogo}
                  aria-label={editingBusiness ? 'Save business' : 'Post business'}
                  title={editingBusiness ? 'Save' : 'Post'}
                  className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : editingBusiness ? (
                    <Save className="h-3.5 w-3.5" strokeWidth={2.3} />
                  ) : (
                    <Send className="h-3.5 w-3.5" strokeWidth={2.3} />
                  )}
                  <span>{editingBusiness ? 'Save' : 'Post'}</span>
                </button>
                <button
                  type="button"
                  disabled={saving || uploadingLogo}
                  onClick={closeModal}
                  aria-label="Close"
                  title="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 disabled:opacity-60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form id="business-listing-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5 pb-6">
              {formError && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              {/* Business Picture / Logo Upload */}
              <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {form.logoUrl && !formLogoBroken ? (
                    <img
                      src={form.logoUrl}
                      alt="Business logo preview"
                      referrerPolicy="no-referrer"
                      onError={() => setFormLogoBroken(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-emerald-700">
                      <Building2 className="h-6 w-6" strokeWidth={2} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">Business picture logo</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Metadata-stripped and protected against unauthorized download.
                  </p>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleLogoSelected(e)}
                    className="sr-only"
                  />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={uploadingLogo || saving}
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Camera className="h-3.5 w-3.5" />
                      )}
                      <span>{form.logoUrl ? 'Change logo' : 'Upload logo'}</span>
                    </button>
                    {form.logoUrl && (
                      <button
                        type="button"
                        disabled={uploadingLogo || saving}
                        onClick={() => {
                          setFormLogoBroken(false);
                          setForm((prev) => ({ ...prev, logoUrl: '' }));
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Business headline *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Oakridge Plumbing & Maintenance"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business name
                  </label>
                  <input
                    type="text"
                    value={form.businessName}
                    onChange={(e) => setForm((prev) => ({ ...prev, businessName: e.target.value }))}
                    placeholder="e.g. Oakridge Pty Ltd"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
                <div>
                  <label
                    htmlFor="business-work-trade-select"
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Business work trade
                  </label>
                  <select
                    id="business-work-trade-select"
                    value={isCustomTrade ? CUSTOM_TRADE_VALUE : form.category}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === CUSTOM_TRADE_VALUE) {
                        setIsCustomTrade(true);
                        setForm((prev) => ({
                          ...prev,
                          category: BUSINESS_WORK_TRADES.includes(prev.category) ? '' : prev.category,
                        }));
                      } else {
                        setIsCustomTrade(false);
                        setForm((prev) => ({ ...prev, category: val }));
                      }
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  >
                    <option value="">Select a business work trade...</option>
                    {BUSINESS_WORK_TRADES.map((trade) => (
                      <option key={trade} value={trade}>
                        {trade}
                      </option>
                    ))}
                    <option value={CUSTOM_TRADE_VALUE}>Other / Custom business trade</option>
                  </select>
                  {isCustomTrade && (
                    <input
                      type="text"
                      value={form.category}
                      onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                      placeholder="Enter your business work trade"
                      className="mt-2 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Location / area
                  </label>
                  <LocationAutocompleteInput
                    mode="area"
                    value={form.location}
                    onChange={(val) => setForm((prev) => ({ ...prev, location: val }))}
                    placeholder="e.g. Cape Town"
                    ariaLabel="Location / area"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Rate / pricing
                  </label>
                  <input
                    type="text"
                    value={form.rate}
                    onChange={(e) => setForm((prev) => ({ ...prev, rate: e.target.value }))}
                    placeholder={`e.g. Free quotes or ${userCurrency.sampleHourlyRate}`}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  About the business *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe your business, services offered, and experience."
                  className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">Contact information</p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.contactPrivate}
                    onClick={() =>
                      setForm((prev) => ({ ...prev, contactPrivate: !prev.contactPrivate }))
                    }
                    className={`inline-flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-semibold transition ${
                      form.contactPrivate
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {form.contactPrivate ? (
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
                <p className="mb-3 text-[11px] leading-snug text-slate-500">
                  {form.contactPrivate
                    ? 'Private is on: other users cannot view your phone, email, hours, or website.'
                    : 'Public is on: other users can view your contact details.'}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Phone number
                    </label>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                      placeholder="+27 21 555 0142"
                      className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Contact email
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                      placeholder="hello@business.com"
                      className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Hours
                  </label>
                  <input
                    type="text"
                    value={form.hours}
                    onChange={(e) => setForm((prev) => ({ ...prev, hours: e.target.value }))}
                    placeholder="Mon–Fri, 08:00–17:00"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Website
                  </label>
                  <input
                    type="text"
                    value={form.website}
                    onChange={(e) => setForm((prev) => ({ ...prev, website: e.target.value }))}
                    placeholder="yourbusiness.com"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Posted / Updated Pop-up Message */}
      {popupMessage && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="business-popup-title"
          aria-describedby="business-popup-desc"
          onClick={() => setPopupMessage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
          >
            <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 py-4 text-white">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <Check className="h-5 w-5" strokeWidth={2.5} />
              </div>
              <h3
                id="business-popup-title"
                className="font-display mt-2.5 text-base font-bold text-white"
              >
                {popupMessage.title}
              </h3>
            </div>
            <div className="p-5">
              <p
                id="business-popup-desc"
                className="text-xs leading-relaxed text-slate-600"
              >
                {popupMessage.text}
              </p>
              <button
                type="button"
                onClick={() => setPopupMessage(null)}
                className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Protected Business Logo Viewer */}
      {fullScreenLogo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${fullScreenLogo.title} logo`}
          onClick={() => setFullScreenLogo(null)}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-sm select-none"
        >
          <button
            type="button"
            onClick={() => setFullScreenLogo(null)}
            aria-label="Close full screen logo"
            className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <ProtectedImage
            src={fullScreenLogo.url}
            alt={fullScreenLogo.title}
            onClick={(e) => e.stopPropagation()}
            containerClassName="relative flex max-h-[82dvh] max-w-[92vw] items-center justify-center overflow-hidden rounded-2xl shadow-2xl select-none"
            className="max-h-[82dvh] max-w-[92vw] rounded-2xl object-contain"
          />
          <p className="mt-3 max-w-md break-words text-center text-sm font-medium text-white/90">
            {fullScreenLogo.title}
          </p>
          <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Protected photo · Unauthorized saving restricted</span>
          </span>
        </div>
      )}

      <SafetyReportModal
        target={reportTarget}
        reporterId={user.uid}
        onClose={() => setReportTarget(null)}
        onReported={(id) => {
          setReportedIds((prev) => new Set(prev).add(id));
          setPopupMessage({
            title: 'Listing Removed',
            text: 'Thank you. This listing has been reported and removed from your view.',
          });
        }}
      />
    </div>
  );
}
