import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Flag,
  Globe,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Star,
  Trash2,
  Unlock,
  Users,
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
import { CASUAL_GIG_TYPES } from '../data/casualGigTypes';
import type { UserRatingsMap } from '../hooks/useUserRatings';
import {
  SeekerInboxModal,
  mapDocToDirectMessage,
} from './SeekerInboxModal';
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
import { UserProfitBalanceCard } from './UserProfitBalanceCard';
import {
  cleanSocialLinksPayload,
  EMPTY_SOCIAL_LINKS,
  extractSocialLinks,
  normalizeSocialHref,
  SOCIAL_PLATFORMS,
  validateSocialLinks,
  type SocialLinksMap,
} from '../lib/socialLinks';

export type SeekerGoal = 'gigs' | 'employment' | 'both';

export interface SeekerListing {
  id: string;
  userId: string;
  title: string;
  fullName: string;
  category: string;
  lookingFor: SeekerGoal;
  location: string;
  address: string;
  expectedRate: string;
  currencyCode?: string;
  description: string;
  phone: string;
  email: string;
  hours: string;
  website: string;
  socialLinks?: SocialLinksMap;
  logoUrl?: string;
  photoPrivate?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface SeekerFormState {
  title: string;
  fullName: string;
  category: string;
  lookingFor: SeekerGoal;
  location: string;
  address: string;
  expectedRate: string;
  description: string;
  phone: string;
  email: string;
  hours: string;
  website: string;
  socialLinks: SocialLinksMap;
  logoUrl: string;
  photoPrivate: boolean;
}

interface SeekersViewProps {
  user: AppAuthUser;
  searchQuery: string;
  selectedCategory?: string;
  onClearCategory?: () => void;
  locationFilter?: LocationFilterValue;
  onlineUsers?: Record<string, boolean>;
  userRatings?: UserRatingsMap;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onModalOpenChange?: (open: boolean) => void;
  pendingOpenInbox?: {
    seekerListingId: string;
    peerId?: string;
    peerName?: string;
  } | null;
  onHandledPendingInbox?: () => void;
}

const EMPTY_FORM = (defaults?: Partial<SeekerFormState>): SeekerFormState => ({
  title: defaults?.title || '',
  fullName: defaults?.fullName || '',
  category: defaults?.category || '',
  lookingFor: defaults?.lookingFor || 'both',
  location: defaults?.location || '',
  address: defaults?.address || '',
  expectedRate: defaults?.expectedRate || '',
  description: defaults?.description || '',
  phone: defaults?.phone || '',
  email: defaults?.email || '',
  hours: defaults?.hours || '',
  website: defaults?.website || '',
  socialLinks: { ...EMPTY_SOCIAL_LINKS, ...(defaults?.socialLinks || {}) },
  logoUrl: defaults?.logoUrl || '',
  photoPrivate: Boolean(defaults?.photoPrivate),
});

function formatGoalLabel(goal: SeekerGoal): string {
  if (goal === 'gigs') return 'Looking for GiGs';
  if (goal === 'employment') return 'Looking for employment';
  return 'Looking for GiGs & employment';
}

function compressPhoto(file: File): Promise<string> {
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

function mapDocToSeeker(id: string, raw: any): SeekerListing | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type !== 'seeker') return null;
  if (!isRecordSafe(raw)) return null;
  const rawGoal = String(raw.lookingFor || '').toLowerCase();
  if (rawGoal !== 'gigs' && rawGoal !== 'employment' && rawGoal !== 'both') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (!title && !description) return null;
  return {
    id,
    userId: typeof raw.userId === 'string' ? raw.userId : (typeof raw.user_id === 'string' ? raw.user_id : ''),
    title: title || 'Work Seeker',
    fullName: typeof raw.fullName === 'string' ? raw.fullName : (typeof raw.posterName === 'string' ? raw.posterName : ''),
    category: typeof raw.category === 'string' ? raw.category : '',
    lookingFor: rawGoal as SeekerGoal,
    location: typeof raw.location === 'string' ? raw.location : '',
    address: typeof raw.address === 'string' ? raw.address : '',
    expectedRate: typeof raw.expectedRate === 'string' ? raw.expectedRate : (typeof raw.pay === 'string' ? raw.pay : ''),
    currencyCode: typeof raw.currencyCode === 'string' ? raw.currencyCode : undefined,
    description,
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    hours: typeof raw.hours === 'string' ? raw.hours : '',
    website: typeof raw.website === 'string' ? raw.website : '',
    socialLinks: extractSocialLinks(raw.socialLinks),
    logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl : undefined,
    photoPrivate: Boolean(raw.photoPrivate),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function SeekersView({
  user,
  searchQuery,
  selectedCategory = 'All',
  onClearCategory,
  locationFilter,
  onlineUsers = {},
  userRatings = {},
  createModalOpen,
  onCloseCreateModal,
  onOpenCreateModal,
  onModalOpenChange,
  pendingOpenInbox,
  onHandledPendingInbox,
}: SeekersViewProps) {
  const userCurrency = useUserCurrency();
  const [seekers, setSeekers] = useState<SeekerListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingSeeker, setEditingSeeker] = useState<SeekerListing | null>(null);
  const [form, setForm] = useState<SeekerFormState>(() => EMPTY_FORM({ email: user.email }));
  const [defaults, setDefaults] = useState<Partial<SeekerFormState>>({
    fullName: user.displayName || '',
    email: user.email,
  });
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [reportedIds, setReportedIds] = useState<Set<string>>(() =>
    getReportedListingIds(user.uid)
  );
  const [reportTarget, setReportTarget] = useState<{
    listingId: string;
    listingType: 'seeker';
    listingTitle: string;
  } | null>(null);
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});
  const [fullScreenLogo, setFullScreenLogo] = useState<{ url: string; title: string } | null>(null);
  const [formLogoBroken, setFormLogoBroken] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [popupMessage, setPopupMessage] = useState<{ title: string; text: string } | null>(null);
  const [inboxSeeker, setInboxSeeker] = useState<SeekerListing | null>(null);
  const [inboxInitialPeer, setInboxInitialPeer] = useState<{
    peerId?: string;
    peerName?: string;
  } | null>(null);
  const [messageCounts, setMessageCounts] = useState<Record<string, number>>({});
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const modalVisible = createModalOpen || editingSeeker !== null || inboxSeeker !== null;

  useEffect(() => {
    setReportedIds(getReportedListingIds(user.uid));
    const onHiddenUpdated = () => setReportedIds(getReportedListingIds(user.uid));
    window.addEventListener('casually:safety-hidden-updated', onHiddenUpdated);
    return () => window.removeEventListener('casually:safety-hidden-updated', onHiddenUpdated);
  }, [user.uid]);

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
    if (!fullScreenLogo) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreenLogo(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [fullScreenLogo]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const counts: Record<string, number> = {};
      const unread: Record<string, number> = {};
      snap.docs.forEach((d) => {
        const msg = mapDocToDirectMessage(d.id, d.data());
        if (!msg) return;
        if (msg.senderId !== user.uid && msg.recipientId !== user.uid) return;
        if (msg.seekerListingId) {
          counts[msg.seekerListingId] = (counts[msg.seekerListingId] || 0) + 1;
          if (msg.recipientId === user.uid && msg.read !== true) {
            unread[msg.seekerListingId] = (unread[msg.seekerListingId] || 0) + 1;
          }
        }
      });
      setMessageCounts(counts);
      setUnreadCounts(unread);
    });
    return () => unsub();
  }, [user.uid]);

  useEffect(() => {
    if (!pendingOpenInbox || loading) return;
    const match = seekers.find((s) => s.id === pendingOpenInbox.seekerListingId);
    if (match) {
      setInboxInitialPeer({
        peerId: pendingOpenInbox.peerId,
        peerName: pendingOpenInbox.peerName,
      });
      setInboxSeeker(match);
    }
    onHandledPendingInbox?.();
  }, [pendingOpenInbox, loading, seekers, onHandledPendingInbox]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'marketListings'), (snap) => {
      const next: SeekerListing[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToSeeker(d.id, d.data());
        if (mapped) next.push(mapped);
      });
      next.sort((a, b) => {
        const ta = a.updatedAt || a.createdAt ? new Date(a.updatedAt || a.createdAt || '').getTime() : 0;
        const tb = b.updatedAt || b.createdAt ? new Date(b.updatedAt || b.createdAt || '').getTime() : 0;
        return tb - ta;
      });
      setSeekers(next);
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
        const bp = data?.businessProfile && typeof data.businessProfile === 'object' ? data.businessProfile : {};
        setDefaults({
          fullName:
            typeof bp.businessName === 'string' && bp.businessName.trim()
              ? bp.businessName
              : user.displayName || '',
          category: typeof bp.category === 'string' ? bp.category : '',
          location: typeof bp.location === 'string' ? bp.location : '',
          address: typeof bp.address === 'string' ? bp.address : '',
          phone: typeof bp.phone === 'string' ? bp.phone : '',
          email:
            typeof bp.contactEmail === 'string' && bp.contactEmail.trim()
              ? bp.contactEmail
              : user.email,
          hours: typeof bp.hours === 'string' ? bp.hours : '',
          website: typeof bp.website === 'string' ? bp.website : '',
          logoUrl: typeof bp.logoUrl === 'string' ? bp.logoUrl : '',
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.uid, user.displayName, user.email]);

  useEffect(() => {
    if (createModalOpen && !editingSeeker) {
      setForm(
        EMPTY_FORM({
          ...defaults,
          lookingFor: 'both',
          category: selectedCategory !== 'All' ? selectedCategory : defaults.category || '',
        })
      );
      setFormLogoBroken(false);
      setFormError(null);
    }
  }, [createModalOpen, editingSeeker, defaults, selectedCategory]);

  const filteredSeekers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = selectedCategory === 'All' ? '' : selectedCategory.toLowerCase();
    const catKeywords = cat
      ? cat
          .split(/[&/,]+/)
          .map((part) => part.trim())
          .filter((part) => part.length >= 3)
      : [];

    return seekers.filter((s) => {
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
      return [
        s.title,
        s.fullName,
        s.category,
        formatGoalLabel(s.lookingFor),
        s.location,
        s.address,
        s.description,
        s.expectedRate,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [seekers, searchQuery, selectedCategory, locationFilter, reportedIds]);

  const closeFormModal = () => {
    setEditingSeeker(null);
    setFormError(null);
    onCloseCreateModal();
  };

  const handleOpenEdit = (seeker: SeekerListing) => {
    setEditingSeeker(seeker);
    setFormLogoBroken(false);
    setFormError(null);
    setForm({
      title: seeker.title,
      fullName: seeker.fullName,
      category: seeker.category,
      lookingFor: seeker.lookingFor,
      location: seeker.location,
      address: seeker.address,
      expectedRate: seeker.expectedRate,
      description: seeker.description,
      phone: seeker.phone,
      email: seeker.email,
      hours: seeker.hours,
      website: seeker.website,
      socialLinks: { ...EMPTY_SOCIAL_LINKS, ...(seeker.socialLinks || {}) },
      logoUrl: seeker.logoUrl || '',
      photoPrivate: Boolean(seeker.photoPrivate),
    });
  };

  const handleLogoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please select an image file.');
      return;
    }
    setUploadingLogo(true);
    setFormError(null);
    try {
      const dataUrl = await compressPhoto(file);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'seeker_logo.jpg');
      setFormLogoBroken(false);
      setForm((prev) => ({ ...prev, logoUrl: uploadedUrl }));
    } catch (err: any) {
      setFormError(err?.message || 'Could not upload photo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmitSeeker = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = form.title.trim();
    const cleanDescription = form.description.trim();
    if (!cleanTitle) {
      setFormError('Please enter your role or skill headline.');
      return;
    }
    if (!cleanDescription) {
      setFormError('Please describe your skills and what you are looking for.');
      return;
    }
    const contentCheck = checkContentSafety(
      cleanTitle,
      cleanDescription,
      form.fullName,
      form.category,
      form.location,
      form.expectedRate,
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
    try {
      const now = new Date().toISOString();
      const cleanedSocial = cleanSocialLinksPayload(form.socialLinks);
      const payload = {
        type: 'seeker',
        lookingFor: form.lookingFor,
        userId: user.uid,
        title: cleanTitle,
        fullName: form.fullName.trim() || user.displayName || user.email,
        category: form.category.trim(),
        location: form.location.trim(),
        address: form.address.trim(),
        expectedRate: formatUserInputWithCurrency(form.expectedRate, userCurrency),
        currencyCode: userCurrency.currencyCode,
        description: cleanDescription,
        phone: form.phone.trim(),
        email: form.email.trim(),
        hours: form.hours.trim(),
        website: form.website.trim(),
        socialLinks: cleanedSocial,
        logoUrl: form.logoUrl.trim(),
        photoPrivate: Boolean(form.photoPrivate),
        updatedAt: now,
      };
      if (editingSeeker) {
        await setDoc(doc(db, 'marketListings', editingSeeker.id), payload, { merge: true });
        setBrokenLogoIds((prev) => {
          const next = { ...prev };
          delete next[editingSeeker.id];
          return next;
        });
        setPopupMessage({
          title: 'Updated',
          text: 'Your seeker listing has been updated.',
        });
      } else {
        await addDoc(collection(db, 'marketListings'), {
          ...payload,
          createdAt: now,
        });
        setPopupMessage({
          title: 'Posted',
          text: 'Your seeker profile is now live for employers and clients to view.',
        });
      }
      closeFormModal();
    } catch (err: any) {
      setFormError(err?.message || 'Could not save seeker listing.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSeeker = async (seeker: SeekerListing) => {
    setDeletingId(seeker.id);
    try {
      await deleteDoc(doc(db, 'marketListings', seeker.id));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl overflow-x-hidden px-3 pt-28 pb-8 sm:px-5">


      {loading ? (
        <div className="flex justify-center pt-10">
          <div className="flex items-center gap-2 rounded-2xl bg-white/95 px-5 py-3.5 text-sm font-medium text-slate-600 shadow-sm backdrop-blur-md">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Loading seekers…</span>
          </div>
        </div>
      ) : filteredSeekers.length === 0 ? (
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-white/95 p-7 text-center shadow-md backdrop-blur-md">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Users className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2 className="font-display mt-3 text-base font-bold text-slate-900">
            {searchQuery.trim()
              ? 'No matching seekers'
              : selectedCategory !== 'All'
                ? `No ${selectedCategory} seekers yet`
                : 'No seekers listed yet'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {searchQuery.trim()
              ? 'Try a different search term or clear the search bar.'
              : selectedCategory !== 'All'
                ? `No ${selectedCategory} seekers looking for gigs or employment yet.`
                : 'Use the + icon inside the search bar to post if you are looking for gigs or employment.'}
          </p>
          {!searchQuery.trim() && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenCreateModal}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>Post seeker profile</span>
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
          {filteredSeekers.map((seeker) => {
            const isOwner = seeker.userId === user.uid;
            const isOnline = Boolean(seeker.userId && onlineUsers[seeker.userId]);
            const isExpanded = Boolean(expandedIds[seeker.id]);
            const hidePhotoForViewer = !isOwner && Boolean(seeker.photoPrivate);
            const metaParts = [
              formatGoalLabel(seeker.lookingFor),
              seeker.fullName,
              seeker.category,
              seeker.location,
            ].filter(Boolean);
            const safeWebsite = normalizeSafeWebsiteHref(seeker.website);

            return (
              <article
                key={seeker.id}
                className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur-md transition hover:shadow-md"
              >
                <div className="flex min-w-0 items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <div className="relative h-10 w-10 shrink-0">
                      {hidePhotoForViewer ? (
                        <div
                          title="Profile photo protected for privacy"
                          className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-600"
                        >
                          <ShieldCheck className="h-4 w-4" strokeWidth={2} />
                        </div>
                      ) : seeker.logoUrl && !brokenLogoIds[seeker.id] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFullScreenLogo({
                              url: seeker.logoUrl!,
                              title: seeker.fullName || seeker.title,
                            })
                          }
                          aria-label={`View ${seeker.fullName || seeker.title} photo full screen`}
                          title="View protected photo"
                          className="h-10 w-10 overflow-hidden rounded-lg bg-slate-100 transition hover:opacity-90 active:scale-95"
                        >
                          <ProtectedImage
                            src={seeker.logoUrl}
                            alt={seeker.fullName || seeker.title}
                            onError={() =>
                              setBrokenLogoIds((prev) => ({ ...prev, [seeker.id]: true }))
                            }
                          />
                        </button>
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-emerald-700">
                          <Users className="h-4 w-4" strokeWidth={2} />
                        </div>
                      )}
                      {isOnline && (
                        <span
                          aria-label="Online"
                          title="Online"
                          className="pointer-events-none absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display break-words text-sm font-bold leading-snug text-slate-900">
                        {seeker.title}
                      </h2>
                      {metaParts.length > 0 && (
                        <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-500">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                      {seeker.userId && userRatings[seeker.userId] ? (
                        <div
                          aria-label={`Rated ${userRatings[seeker.userId].avg} out of 5 stars from ${userRatings[seeker.userId].count} review${userRatings[seeker.userId].count > 1 ? 's' : ''}`}
                          className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200/80 shadow-2xs"
                        >
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={`h-3 w-3 ${
                                  s <= Math.round(userRatings[seeker.userId].avg)
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-amber-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="tabular-nums font-bold">
                            {userRatings[seeker.userId].avg.toFixed(1)}
                          </span>
                          <span className="font-normal text-amber-700/80 tabular-nums">
                            ({userRatings[seeker.userId].count} {userRatings[seeker.userId].count === 1 ? 'rating' : 'ratings'})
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
                        onClick={() => handleOpenEdit(seeker)}
                        aria-label={`Edit ${seeker.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === seeker.id}
                        onClick={() => void handleDeleteSeeker(seeker)}
                        aria-label={`Delete ${seeker.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        {deletingId === seeker.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 break-words text-xs font-semibold tabular-nums text-emerald-700">
                    {seeker.expectedRate
                      ? formatCurrencyText(seeker.expectedRate, userCurrency, seeker.currencyCode)
                      : '\u00A0'}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setInboxInitialPeer(null);
                        setInboxSeeker(seeker);
                      }}
                      aria-label={isOwner ? `Open inbox for ${seeker.title}` : `Inbox ${seeker.fullName || seeker.title}`}
                      title={isOwner ? 'Open inbox' : 'Inbox seeker for a job opportunity'}
                      className={`relative inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-semibold transition active:scale-95 ${
                        isOwner
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      <MessageSquare className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                      <span>
                        Inbox
                        {messageCounts[seeker.id] > 0 ? ` (${messageCounts[seeker.id]})` : ''}
                      </span>
                      {unreadCounts[seeker.id] > 0 && (
                        <span
                          aria-label={`${unreadCounts[seeker.id]} unread`}
                          className="absolute -top-1 -right-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white"
                        >
                          {unreadCounts[seeker.id] > 9 ? '9+' : unreadCounts[seeker.id]}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [seeker.id]: !prev[seeker.id],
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
                </div>

                {isExpanded && (
                  <div className="mt-3 min-w-0 border-t border-slate-100 pt-3">
                    <p className="whitespace-pre-line break-words text-xs leading-relaxed text-slate-700">
                      {maskSensitivePrivateText(seeker.description)}
                    </p>

                    <div className="mt-3 min-w-0 space-y-2 border-t border-slate-100 pt-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900">Contact</p>
                        {isOwner && seeker.photoPrivate && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                            <Lock className="h-3 w-3" />
                            <span>Photo private</span>
                          </span>
                        )}
                      </div>
                      {seeker.phone && (
                        <a
                          href={`tel:${seeker.phone.replace(/[^\d+]/g, '')}`}
                          className="flex min-w-0 items-start gap-2 tabular-nums text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words">{seeker.phone}</span>
                        </a>
                      )}
                      {seeker.email && (
                        <a
                          href={`mailto:${seeker.email}`}
                          className="flex min-w-0 items-start gap-2 text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-all">{seeker.email}</span>
                        </a>
                      )}
                      {seeker.hours && (
                        <p className="flex min-w-0 items-start gap-2 tabular-nums text-slate-600">
                          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words">{seeker.hours}</span>
                        </p>
                      )}
                      {seeker.website && (
                        <div className="flex min-w-0 items-start gap-2">
                          <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {safeWebsite ? (
                            <a
                              href={safeWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-0 break-all text-emerald-700 hover:underline"
                            >
                              {seeker.website.replace(/^https?:\/\//i, '')}
                            </a>
                          ) : (
                            <span className="min-w-0 break-all text-slate-600">{seeker.website}</span>
                          )}
                        </div>
                      )}
                      {seeker.socialLinks &&
                        SOCIAL_PLATFORMS.some((p) => Boolean(seeker.socialLinks?.[p.key])) && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {SOCIAL_PLATFORMS.map((platform) => {
                              const rawSocial = seeker.socialLinks?.[platform.key];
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
                              listingId: seeker.id,
                              listingType: 'seeker',
                              listingTitle: seeker.fullName || seeker.title,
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

      {/* Create / Edit Seeker Listing Modal */}
      {(createModalOpen || editingSeeker !== null) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="seeker-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3">
              <h2 id="seeker-modal-title" className="font-display min-w-0 flex-1 break-words text-sm font-bold text-slate-900">
                {editingSeeker ? 'Edit seeker listing' : 'Add seeker listing'}
              </h2>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="submit"
                  form="seeker-listing-form"
                  disabled={saving || uploadingLogo}
                  aria-label={editingSeeker ? 'Save seeker listing' : 'Post seeker listing'}
                  title={editingSeeker ? 'Save' : 'Post'}
                  className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : editingSeeker ? (
                    <Save className="h-3.5 w-3.5" strokeWidth={2.3} />
                  ) : (
                    <Send className="h-3.5 w-3.5" strokeWidth={2.3} />
                  )}
                  <span>{editingSeeker ? 'Save' : 'Post'}</span>
                </button>
                <button
                  type="button"
                  disabled={saving || uploadingLogo}
                  onClick={closeFormModal}
                  aria-label="Close"
                  title="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 disabled:opacity-60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form
              id="seeker-listing-form"
              onSubmit={(e) => void handleSubmitSeeker(e)}
              className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:p-5"
            >
              {formError && (
                <div className="break-words rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex items-start gap-4 border-b border-slate-100 pb-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {form.logoUrl && !formLogoBroken ? (
                    <img
                      src={form.logoUrl}
                      alt="Seeker photo preview"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onContextMenu={(e) => e.preventDefault()}
                      onError={() => setFormLogoBroken(true)}
                      className="h-full w-full object-cover select-none"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-emerald-700">
                      <Users className="h-6 w-6" strokeWidth={2} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">Profile picture</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    Metadata-stripped &amp; protected against unauthorized saving.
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
                      <span>{form.logoUrl ? 'Change photo' : 'Upload photo'}</span>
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
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                    <span className="text-[11px] font-medium text-slate-700">
                      Keep profile face / photo private
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.photoPrivate}
                      onClick={() =>
                        setForm((prev) => ({ ...prev, photoPrivate: !prev.photoPrivate }))
                      }
                      className={`inline-flex min-h-[26px] items-center gap-1 whitespace-nowrap rounded-md px-2 text-[11px] font-semibold transition ${
                        form.photoPrivate
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {form.photoPrivate ? (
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
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Looking for *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'gigs', label: 'GiGs' },
                      { id: 'employment', label: 'Employment' },
                      { id: 'both', label: 'Both' },
                    ] as const
                  ).map((opt) => {
                    const active = form.lookingFor === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setForm((prev) => ({ ...prev, lookingFor: opt.id }))}
                        className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition ${
                          active
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Role or skill headline *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Reliable Driver & General Worker"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Your name
                  </label>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm((prev) => ({ ...prev, fullName: e.target.value }))}
                    placeholder="Full name"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Trade / category
                  </label>
                  <input
                    type="text"
                    list="seeker-trade-types"
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    placeholder="Choose or type a trade"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                  <datalist id="seeker-trade-types">
                    {CASUAL_GIG_TYPES.map((type) => (
                      <option key={type} value={type} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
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
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Expected rate / salary
                  </label>
                  <input
                    type="text"
                    value={form.expectedRate}
                    onChange={(e) => setForm((prev) => ({ ...prev, expectedRate: e.target.value }))}
                    placeholder={`e.g. ${userCurrency.sampleDailyRate}`}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Skills &amp; experience *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Share your skills, availability, and the gigs or jobs you are seeking."
                  className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="mb-3 text-xs font-bold text-slate-900">Contact information</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Phone number
                    </label>
                    <input
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                      placeholder="+27 82 555 0199"
                      className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Contact email
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                      placeholder="you@email.com"
                      className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                    />
                  </div>
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Availability
                  </label>
                  <input
                    type="text"
                    value={form.hours}
                    onChange={(e) => setForm((prev) => ({ ...prev, hours: e.target.value }))}
                    placeholder="Weekdays & weekends"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Website / portfolio
                  </label>
                  <input
                    type="text"
                    value={form.website}
                    onChange={(e) => setForm((prev) => ({ ...prev, website: e.target.value }))}
                    placeholder="yourportfolio.com"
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
              <h3 className="font-display mt-2.5 text-base font-bold text-white">
                {popupMessage.title}
              </h3>
            </div>
            <div className="p-5">
              <p className="text-xs leading-relaxed text-slate-600">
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

      {/* Full-Screen Protected Photo Viewer */}
      {fullScreenLogo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${fullScreenLogo.title} photo`}
          onClick={() => setFullScreenLogo(null)}
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm select-none"
        >
          <button
            type="button"
            onClick={() => setFullScreenLogo(null)}
            aria-label="Close full screen photo"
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
      {/* Direct Service-to-Seeker Inbox Modal */}
      {inboxSeeker && (
        <SeekerInboxModal
          user={user}
          senderDisplayName={defaults.fullName || user.displayName || ''}
          seekerListingId={inboxSeeker.id}
          seekerTitle={inboxSeeker.title}
          seekerOwnerId={inboxSeeker.userId}
          seekerOwnerName={inboxSeeker.fullName || inboxSeeker.title}
          initialPeerId={inboxInitialPeer?.peerId}
          initialPeerName={inboxInitialPeer?.peerName}
          onClose={() => {
            setInboxSeeker(null);
            setInboxInitialPeer(null);
          }}
        />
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
