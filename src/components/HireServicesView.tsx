import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flag,
  Globe,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Save,
  Send,
  Star,
  Trash2,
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
import type { UserRatingsMap } from '../hooks/useUserRatings';
import { play3DBellSound, unlockAudioContext } from '../lib/sounds';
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
import {
  cleanSocialLinksPayload,
  EMPTY_SOCIAL_LINKS,
  extractSocialLinks,
  normalizeSocialHref,
  SOCIAL_PLATFORMS,
  validateSocialLinks,
  type SocialLinksMap,
} from '../lib/socialLinks';

export interface HireServiceListing {
  id: string;
  userId: string;
  title: string;
  businessName: string;
  category: string;
  location: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  website: string;
  socialLinks?: SocialLinksMap;
  hours: string;
  logoUrl?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface ServiceFormState {
  title: string;
  businessName: string;
  category: string;
  location: string;
  description: string;
  phone: string;
  email: string;
  address: string;
  website: string;
  socialLinks: SocialLinksMap;
  hours: string;
  logoUrl: string;
}

interface HireServicesViewProps {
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
  canCreateService?: boolean;
}

const EMPTY_FORM = (defaults?: Partial<ServiceFormState>): ServiceFormState => ({
  title: defaults?.title || '',
  businessName: defaults?.businessName || '',
  category: defaults?.category || '',
  location: defaults?.location || '',
  description: defaults?.description || '',
  phone: defaults?.phone || '',
  email: defaults?.email || '',
  address: defaults?.address || '',
  website: defaults?.website || '',
  socialLinks: { ...EMPTY_SOCIAL_LINKS, ...(defaults?.socialLinks || {}) },
  hours: defaults?.hours || '',
  logoUrl: defaults?.logoUrl || '',
});

function compressServiceLogo(file: File): Promise<string> {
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

function mapDocToService(id: string, raw: any): HireServiceListing | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.status === 'draft' || raw.isPosted === false) return null;
  if (!isRecordSafe(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (!title && !description) return null;
  return {
    id,
    userId: typeof raw.userId === 'string' ? raw.userId : (typeof raw.user_id === 'string' ? raw.user_id : ''),
    title: title || 'Service',
    businessName: typeof raw.businessName === 'string' ? raw.businessName : '',
    category: typeof raw.category === 'string' ? raw.category : '',
    location: typeof raw.location === 'string' ? raw.location : '',
    description,
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    address: typeof raw.address === 'string' ? raw.address : '',
    website: typeof raw.website === 'string' ? raw.website : '',
    socialLinks: extractSocialLinks(raw.socialLinks),
    hours: typeof raw.hours === 'string' ? raw.hours : '',
    logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl : undefined,
    status: typeof raw.status === 'string' ? raw.status : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function HireServicesView({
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
  canCreateService = true,
}: HireServicesViewProps) {
  const [services, setServices] = useState<HireServiceListing[]>([]);
  const [userProfileType, setUserProfileType] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingService, setEditingService] = useState<HireServiceListing | null>(null);
  const [form, setForm] = useState<ServiceFormState>(() => EMPTY_FORM({ email: user.email }));
  const [profileDefaults, setProfileDefaults] = useState<Partial<ServiceFormState>>({
    email: user.email,
  });
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [reportedIds, setReportedIds] = useState<Set<string>>(() =>
    getReportedListingIds(user.uid)
  );
  const [reportTarget, setReportTarget] = useState<{
    listingId: string;
    listingType: 'service';
    listingTitle: string;
  } | null>(null);
  const [fullScreenLogo, setFullScreenLogo] = useState<{ url: string; title: string } | null>(null);
  const [formLogoBroken, setFormLogoBroken] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [popupMessage, setPopupMessage] = useState<{ title: string; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const canCreate =
    canCreateService &&
    userProfileType !== 'seeker' &&
    userProfileType !== 'business';
  const modalVisible = (createModalOpen && canCreate) || editingService !== null;

  useEffect(() => {
    if (createModalOpen && !canCreate) {
      onCloseCreateModal();
      setPopupMessage({
        title: 'Hire Service Post Restricted',
        text:
          userProfileType === 'business'
            ? 'Business accounts cannot create a Hire Service post. You can create Vacancies and GiG posts instead.'
            : 'Seeker accounts cannot create a Hire Service post. You can post casual GiGs in the GiGs tab.',
      });
    }
  }, [createModalOpen, canCreate, userProfileType, onCloseCreateModal]);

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
    const colRef = collection(db, 'services');
    const unsub = onSnapshot(colRef, (snap) => {
      const next: HireServiceListing[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToService(d.id, d.data());
        if (mapped) next.push(mapped);
      });
      next.sort((a, b) => {
        const ta = a.updatedAt || a.createdAt ? new Date(a.updatedAt || a.createdAt || '').getTime() : 0;
        const tb = b.updatedAt || b.createdAt ? new Date(b.updatedAt || b.createdAt || '').getTime() : 0;
        return tb - ta;
      });
      setServices(next);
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
        setProfileDefaults({
          businessName: typeof bp.businessName === 'string' ? bp.businessName : '',
          category: typeof bp.category === 'string' ? bp.category : '',
          location: typeof bp.location === 'string' ? bp.location : '',
          phone: typeof bp.phone === 'string' ? bp.phone : '',
          email: typeof bp.contactEmail === 'string' && bp.contactEmail.trim() ? bp.contactEmail : user.email,
          address: typeof bp.address === 'string' ? bp.address : '',
          website: typeof bp.website === 'string' ? bp.website : '',
          hours: typeof bp.hours === 'string' ? bp.hours : '',
          logoUrl: typeof bp.logoUrl === 'string' ? bp.logoUrl : undefined,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.uid, user.email]);

  useEffect(() => {
    if (createModalOpen && !editingService) {
      setForm(EMPTY_FORM(profileDefaults));
      setFormLogoBroken(false);
      setFormError(null);
    }
  }, [createModalOpen, editingService, profileDefaults]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = selectedCategory === 'All' ? '' : selectedCategory.toLowerCase();
    const catKeywords = cat
      ? cat
          .split(/[&/,]+/)
          .map((part) => part.trim())
          .filter((part) => part.length >= 3)
      : [];

    return services.filter((s) => {
      if (reportedIds.has(s.id)) return false;
      if (cat) {
        const haystack = [s.category, s.title, s.description].join(' ').toLowerCase();
        const matchesCategory =
          haystack.includes(cat) ||
          catKeywords.some((kw) => haystack.includes(kw));
        if (!matchesCategory) return false;
      }
      if (!matchesLocationFilter([s.location, s.address], locationFilter)) {
        return false;
      }
      if (!q) return true;
      return [s.title, s.businessName, s.category, s.location, s.address, s.description]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [services, searchQuery, selectedCategory, locationFilter, reportedIds]);

  const closeModal = () => {
    setEditingService(null);
    setFormError(null);
    onCloseCreateModal();
  };

  const handleOpenEdit = (service: HireServiceListing) => {
    setEditingService(service);
    setFormLogoBroken(false);
    setFormError(null);
    setForm({
      title: service.title,
      businessName: service.businessName,
      category: service.category,
      location: service.location,
      description: service.description,
      phone: service.phone,
      email: service.email,
      address: service.address,
      website: service.website,
      socialLinks: { ...EMPTY_SOCIAL_LINKS, ...(service.socialLinks || {}) },
      hours: service.hours,
      logoUrl: service.logoUrl || '',
    });
  };

  const handleLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select an image file for the service logo.');
      return;
    }
    setUploadingLogo(true);
    setFormError(null);
    try {
      const dataUrl = await compressServiceLogo(file);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'service_logo.jpg');
      setFormLogoBroken(false);
      setForm((prev) => ({ ...prev, logoUrl: uploadedUrl }));
    } catch (err: any) {
      setFormError(err?.message || 'Could not upload service logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService && !canCreate) {
      setFormError(
        userProfileType === 'business'
          ? 'Business accounts cannot create a Hire Service post. You can create Vacancies and GiG posts instead.'
          : 'Seeker accounts cannot create a Hire Service post. Only casual GiG posts are allowed.'
      );
      return;
    }
    const cleanTitle = form.title.trim();
    const cleanDescription = form.description.trim();
    if (!cleanTitle) {
      setFormError('Please enter a service title.');
      return;
    }
    if (!cleanDescription) {
      setFormError('Please enter a description of the service.');
      return;
    }
    if (!form.phone.trim() && !form.email.trim()) {
      setFormError('Please provide at least a phone number or contact email.');
      return;
    }
    const contentCheck = checkContentSafety(
      cleanTitle,
      cleanDescription,
      form.businessName,
      form.category,
      form.location,
      form.hours,
      form.phone,
      form.email
    );
    if (!contentCheck.safe) {
      setFormError(contentCheck.reason || 'Content violates Casually safety guidelines.');
      return;
    }
    const webCheck = checkWebsiteSafety(form.website);
    if (!webCheck.safe) {
      setFormError(webCheck.reason || 'Website link is not allowed.');
      return;
    }
    const socialCheck = validateSocialLinks(form.socialLinks);
    if (!socialCheck.safe) {
      setFormError(socialCheck.reason || 'Social media link is not allowed.');
      return;
    }

    setSaving(true);
    setFormError(null);
    setFeedback(null);
    try {
      const now = new Date().toISOString();
      const cleanedSocial = cleanSocialLinksPayload(form.socialLinks);
      const payload = {
        userId: user.uid,
        title: cleanTitle,
        businessName: form.businessName.trim(),
        category: form.category.trim(),
        location: form.location.trim(),
        rate: '',
        description: cleanDescription,
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        website: form.website.trim(),
        socialLinks: cleanedSocial,
        hours: form.hours.trim(),
        logoUrl: form.logoUrl.trim(),
        status: 'posted',
        isPosted: true,
        updatedAt: now,
      };

      if (editingService) {
        await setDoc(
          doc(db, 'services', editingService.id),
          payload,
          { merge: true }
        );
        setBrokenLogoIds((prev) => {
          const next = { ...prev };
          delete next[editingService.id];
          return next;
        });
        setPopupMessage({
          title: 'Updated',
          text: 'Your service listing has been updated.',
        });
      } else {
        await addDoc(collection(db, 'services'), {
          ...payload,
          createdAt: now,
        });
        setPopupMessage({
          title: 'Posted',
          text: 'Your service is now live on Hire Services for all users to view.',
        });
      }
      closeModal();
    } catch (err: any) {
      setFormError(err?.message || 'Could not save service listing.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (service: HireServiceListing) => {
    setDeletingId(service.id);
    setFeedback(null);
    try {
      await deleteDoc(doc(db, 'services', service.id));
      setFeedback({ type: 'ok', text: 'Service listing removed.' });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Could not delete service listing.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl overflow-x-hidden px-3 pt-28 pb-8 sm:px-5">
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
            <span>Loading services…</span>
          </div>
        </div>
      ) : filteredServices.length === 0 ? (
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-white/95 p-7 text-center shadow-md backdrop-blur-md">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Briefcase className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2 className="font-display mt-3 text-base font-bold text-slate-900">
            {searchQuery.trim()
              ? 'No matching services'
              : selectedCategory !== 'All'
                ? `No ${selectedCategory} services yet`
                : 'No services listed yet'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {searchQuery.trim()
              ? 'Try a different search term or clear the search bar.'
              : selectedCategory !== 'All'
                ? canCreate
                  ? `Be the first to list a ${selectedCategory} service, or view all trades.`
                  : `No ${selectedCategory} services listed yet.`
                : canCreate
                  ? 'Use the + icon inside the search bar to list a service ready to be hired.'
                  : 'Only Hire Service accounts can post listings here.'}
          </p>
          {!searchQuery.trim() && (canCreate || (selectedCategory !== 'All' && onClearCategory)) && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {canCreate && (
                <button
                  type="button"
                  onClick={onOpenCreateModal}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add service</span>
                </button>
              )}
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
          {filteredServices.map((service) => {
            const isOwner = service.userId === user.uid;
            const isExpanded = Boolean(expandedIds[service.id]);
            const metaParts = [service.businessName, service.category, service.location].filter(Boolean);
            const safeWebsite = normalizeSafeWebsiteHref(service.website);

            return (
              <article
                key={service.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur-md transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="relative h-10 w-10 shrink-0">
                      {service.logoUrl && !brokenLogoIds[service.id] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFullScreenLogo({
                              url: service.logoUrl!,
                              title: service.businessName || service.title,
                            })
                          }
                          aria-label={`View ${service.businessName || service.title} logo full screen`}
                          title="View protected logo"
                          className="h-10 w-10 overflow-hidden rounded-lg bg-slate-100 transition hover:opacity-90 active:scale-95"
                        >
                          <ProtectedImage
                            src={service.logoUrl}
                            alt={service.businessName || service.title}
                            onError={() =>
                              setBrokenLogoIds((prev) => ({ ...prev, [service.id]: true }))
                            }
                          />
                        </button>
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-emerald-700">
                          <Briefcase className="h-4 w-4" strokeWidth={2} />
                        </div>
                      )}
                      {Boolean(service.userId && onlineUsers[service.userId]) && (
                        <span
                          aria-label="Online"
                          title="Online"
                          className="pointer-events-none absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                        />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display truncate text-sm font-bold leading-snug text-slate-900">
                        {service.title}
                      </h2>
                      {metaParts.length > 0 && (
                        <p className="truncate text-[11px] text-slate-500">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                      {service.userId && userRatings[service.userId] ? (
                        <div
                          aria-label={`Rated ${userRatings[service.userId].avg} out of 5 stars from ${userRatings[service.userId].count} review${userRatings[service.userId].count > 1 ? 's' : ''}`}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200/80 shadow-2xs"
                        >
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3 w-3 ${
                                  s <= Math.round(userRatings[service.userId].avg)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-amber-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="tabular-nums font-bold">
                            {userRatings[service.userId].avg.toFixed(1)}
                          </span>
                          <span className="font-normal text-amber-700/80 tabular-nums">
                            ({userRatings[service.userId].count} {userRatings[service.userId].count === 1 ? 'rating' : 'ratings'})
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
                        onClick={() => handleOpenEdit(service)}
                        aria-label={`Edit ${service.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === service.id}
                        onClick={() => void handleDelete(service)}
                        aria-label={`Delete ${service.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        {deletingId === service.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-end">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [service.id]: !prev[service.id],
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
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700">
                      {maskSensitivePrivateText(service.description)}
                    </p>

                    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-xs">
                      <p className="font-semibold text-slate-900">Contact</p>
                      {service.phone && (
                        <a
                          href={`tel:${service.phone.replace(/[^\d+]/g, '')}`}
                          className="flex items-center gap-2 tabular-nums text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{service.phone}</span>
                        </a>
                      )}
                      {service.email && (
                        <a
                          href={`mailto:${service.email}`}
                          className="flex items-center gap-2 text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{service.email}</span>
                        </a>
                      )}
                      {service.hours && (
                        <p className="flex items-center gap-2 tabular-nums text-slate-600">
                          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{service.hours}</span>
                        </p>
                      )}
                      {service.website && (
                        <div className="flex items-center gap-2">
                          <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {safeWebsite ? (
                            <a
                              href={safeWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="truncate text-emerald-700 hover:underline"
                            >
                              {service.website.replace(/^https?:\/\//i, '')}
                            </a>
                          ) : (
                            <span className="truncate text-slate-600">{service.website}</span>
                          )}
                        </div>
                      )}
                      {service.socialLinks &&
                        SOCIAL_PLATFORMS.some((p) => Boolean(service.socialLinks?.[p.key])) && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {SOCIAL_PLATFORMS.map((platform) => {
                              const rawSocial = service.socialLinks?.[platform.key];
                              if (!rawSocial) return null;
                              const href = normalizeSocialHref(platform.key, rawSocial);
                              if (!href) {
                                return (
                                  <span
                                    key={platform.key}
                                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600"
                                  >
                                    <span>{platform.label}:</span>
                                    <span className="max-w-[140px] truncate">{rawSocial}</span>
                                  </span>
                                );
                              }
                              return (
                                <a
                                  key={platform.key}
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/70 px-2 py-1 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                                >
                                  <span>{platform.label}</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              );
                            })}
                          </div>
                        )}
                    </div>

                    {!isOwner && (
                      <div className="mt-3 flex justify-end border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              listingId: service.id,
                              listingType: 'service',
                              listingTitle: service.businessName || service.title,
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

      {/* Create / Edit Service Listing Modal */}
      {modalVisible && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur-md">
              <h2 id="service-modal-title" className="font-display truncate text-sm font-bold text-slate-900">
                {editingService ? 'Edit service' : 'Add service'}
              </h2>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="submit"
                  form="hire-service-form"
                  disabled={saving || uploadingLogo}
                  aria-label={editingService ? 'Save service' : 'Post service'}
                  title={editingService ? 'Save' : 'Post'}
                  className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : editingService ? (
                    <Save className="h-3.5 w-3.5" strokeWidth={2.3} />
                  ) : (
                    <Send className="h-3.5 w-3.5" strokeWidth={2.3} />
                  )}
                  <span>{editingService ? 'Save' : 'Post'}</span>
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

            <form id="hire-service-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5 pb-6">
              {formError && (
                <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              {/* Service Picture / Logo Upload */}
              <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {form.logoUrl && !formLogoBroken ? (
                    <img
                      src={form.logoUrl}
                      alt="Service logo preview"
                      referrerPolicy="no-referrer"
                      onError={() => setFormLogoBroken(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-emerald-700">
                      <Briefcase className="h-6 w-6" strokeWidth={2} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">Service picture logo</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Metadata-stripped and protected against unauthorized saving.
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
                  Service title *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Home Plumbing Repairs"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Business or provider name
                  </label>
                  <input
                    type="text"
                    value={form.businessName}
                    onChange={(e) => setForm((prev) => ({ ...prev, businessName: e.target.value }))}
                    placeholder="e.g. Oakridge Electrical"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Trade / category
                  </label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    placeholder="e.g. Plumbing"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>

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
                  Description of service *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe what you do, availability, and what is included."
                  className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="mb-3 text-xs font-bold text-slate-900">Contact information</p>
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

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-bold text-slate-900">
                    Social media links <span className="font-normal text-slate-500">(optional)</span>
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {SOCIAL_PLATFORMS.map((platform) => (
                      <div key={platform.key} className="min-w-0">
                        <label className="mb-1 block text-[11px] font-medium text-slate-700">
                          {platform.label}
                        </label>
                        <input
                          type="text"
                          value={form.socialLinks[platform.key] || ''}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              socialLinks: {
                                ...prev.socialLinks,
                                [platform.key]: e.target.value,
                              },
                            }))
                          }
                          placeholder={platform.placeholder}
                          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                        />
                      </div>
                    ))}
                  </div>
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
          aria-labelledby="service-popup-title"
          aria-describedby="service-popup-desc"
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
                id="service-popup-title"
                className="font-display mt-2.5 text-base font-bold text-white"
              >
                {popupMessage.title}
              </h3>
            </div>
            <div className="p-5">
              <p
                id="service-popup-desc"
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

      {/* Full-Screen Protected Service Logo Viewer */}
      {fullScreenLogo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${fullScreenLogo.title} logo`}
          onClick={() => setFullScreenLogo(null)}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm select-none"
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
            containerClassName="relative flex max-h-[86dvh] max-w-[92vw] items-center justify-center overflow-hidden rounded-2xl shadow-2xl select-none"
            className="max-h-[86dvh] max-w-[92vw] rounded-2xl object-contain"
          />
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
