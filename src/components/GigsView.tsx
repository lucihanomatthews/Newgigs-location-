import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Globe,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  Navigation,
  Pencil,
  Phone,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';
import { uploadProfilePictureToStorage } from '../lib/supabase';
import {
  matchesLocationFilter,
  type LocationFilterValue,
} from './LocationFilterDropdown';
import {
  mapDocToGigRequest,
  type GigApplicationRequest,
} from './GigRequestPopup';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';
import { BUSINESS_WORK_TRADES, CASUAL_GIG_TYPES } from '../data/casualGigTypes';

const GIG_TRADE_OPTIONS = Array.from(new Set([...CASUAL_GIG_TYPES, ...BUSINESS_WORK_TRADES]));
import { play3DBellSound, unlockAudioContext } from '../lib/sounds';
import {
  formatCurrencyText,
  formatUserInputWithCurrency,
} from '../lib/currency';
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
import { GigPostMapModal } from './GigPostMapModal';
import { GigPinPickerModal } from './GigPinPickerModal';
import { ApplicantProfileModal } from './ApplicantProfileModal';
import type { UserRatingsMap } from '../hooks/useUserRatings';
import {
  buildLocationCandidates,
  geocodeLocationCandidate,
} from '../lib/roadNavigation';

export interface GigListing {
  id: string;
  userId: string;
  title: string;
  posterName: string;
  category: string;
  location: string;
  address?: string;
  pay: string;
  currencyCode?: string;
  description: string;
  phone: string;
  email: string;
  hours: string;
  website: string;
  logoUrl?: string;
  lat?: number;
  lng?: number;
  createdAt?: string;
  updatedAt?: string;
}

interface GigFormState {
  title: string;
  posterName: string;
  category: string;
  location: string;
  address: string;
  pay: string;
  description: string;
  phone: string;
  email: string;
  hours: string;
  website: string;
  logoUrl: string;
  lat?: number;
  lng?: number;
}

interface GigsViewProps {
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
}

const EMPTY_GIG_FORM = (defaults?: Partial<GigFormState>): GigFormState => ({
  title: defaults?.title || '',
  posterName: defaults?.posterName || '',
  category: defaults?.category || '',
  location: defaults?.location || '',
  address: defaults?.address || '',
  pay: defaults?.pay || '',
  description: defaults?.description || '',
  phone: defaults?.phone || '',
  email: defaults?.email || '',
  hours: defaults?.hours || '',
  website: defaults?.website || '',
  logoUrl: defaults?.logoUrl || '',
  lat: defaults?.lat,
  lng: defaults?.lng,
});

function compressGigLogo(file: File): Promise<string> {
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

function mapDocToGig(id: string, raw: any): GigListing | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type !== 'gig') return null;
  if (raw.completed === true || raw.hidden === true || raw.status === 'completed') return null;
  if (!isRecordSafe(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (!title && !description) return null;
  return {
    id,
    userId: typeof raw.userId === 'string' ? raw.userId : (typeof raw.user_id === 'string' ? raw.user_id : ''),
    title: title || 'GiG',
    posterName: typeof raw.posterName === 'string' ? raw.posterName : '',
    category: typeof raw.category === 'string' ? raw.category : '',
    location: typeof raw.location === 'string' ? raw.location : '',
    address: typeof raw.address === 'string' ? raw.address : '',
    pay: typeof raw.pay === 'string' ? raw.pay : '',
    currencyCode: typeof raw.currencyCode === 'string' ? raw.currencyCode : undefined,
    description,
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    hours: typeof raw.hours === 'string' ? raw.hours : '',
    website: typeof raw.website === 'string' ? raw.website : '',
    logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl : undefined,
    lat: typeof raw.lat === 'number' && Number.isFinite(raw.lat) ? raw.lat : undefined,
    lng: typeof raw.lng === 'number' && Number.isFinite(raw.lng) ? raw.lng : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function GigsView({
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
}: GigsViewProps) {
  const userCurrency = useUserCurrency();
  const [gigs, setGigs] = useState<GigListing[]>([]);
  const [requests, setRequests] = useState<GigApplicationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [decisionBusyId, setDecisionBusyId] = useState<string | null>(null);
  const [inspectingRequest, setInspectingRequest] = useState<GigApplicationRequest | null>(null);
  const [applicantSeekerListing, setApplicantSeekerListing] = useState<any | null>(null);
  const [applicantServiceListing, setApplicantServiceListing] = useState<any | null>(null);
  const [loadingApplicantProfile, setLoadingApplicantProfile] = useState(false);

  const handleInspectApplicant = async (req: GigApplicationRequest) => {
    setInspectingRequest(req);
    setApplicantSeekerListing(null);
    setApplicantServiceListing(null);
    setLoadingApplicantProfile(true);
    try {
      const [seekerSnap, serviceSnap] = await Promise.all([
        getDocs(collection(db, 'seekers')),
        getDocs(collection(db, 'services')),
      ]);
      let foundSeeker = null;
      seekerSnap.forEach((d) => {
        const data = d.data();
        if (data.userId === req.buyerId || data.user_id === req.buyerId) {
          foundSeeker = { id: d.id, ...data };
        }
      });
      let foundService = null;
      serviceSnap.forEach((d) => {
        const data = d.data();
        if (data.userId === req.buyerId || data.user_id === req.buyerId) {
          foundService = { id: d.id, ...data };
        }
      });
      setApplicantSeekerListing(foundSeeker);
      setApplicantServiceListing(foundService);
    } catch {}
    setLoadingApplicantProfile(false);
  };
  const [editingGig, setEditingGig] = useState<GigListing | null>(null);
  const [applyingGig, setApplyingGig] = useState<GigListing | null>(null);
  const [applyName, setApplyName] = useState(user.displayName || '');
  const [applyPhone, setApplyPhone] = useState('');
  const [applyEmail, setApplyEmail] = useState(user.email || '');
  const [applyMessage, setApplyMessage] = useState('');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [form, setForm] = useState<GigFormState>(() => EMPTY_GIG_FORM({ email: user.email }));
  const [defaults, setDefaults] = useState<Partial<GigFormState>>({
    posterName: user.displayName || '',
    email: user.email,
  });
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [reportedIds, setReportedIds] = useState<Set<string>>(() =>
    getReportedListingIds(user.uid)
  );
  const [reportTarget, setReportTarget] = useState<{
    listingId: string;
    listingType: 'gig';
    listingTitle: string;
  } | null>(null);
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});
  const [fullScreenLogo, setFullScreenLogo] = useState<{ url: string; title: string } | null>(null);
  const [formLogoBroken, setFormLogoBroken] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [popupMessage, setPopupMessage] = useState<{ title: string; text: string } | null>(null);
  const [waitingRequest, setWaitingRequest] = useState<{
    requestId?: string;
    gigId: string;
    gigTitle: string;
  } | null>(null);
  const [mapViewerOpen, setMapViewerOpen] = useState(false);
  const [mapInitialGigId, setMapInitialGigId] = useState<string | null>(null);
  const [mapAutoNavigate, setMapAutoNavigate] = useState(false);
  const [pinPickerOpen, setPinPickerOpen] = useState(false);
  const [locatingFormGps, setLocatingFormGps] = useState(false);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const modalVisible =
    createModalOpen ||
    editingGig !== null ||
    applyingGig !== null ||
    mapViewerOpen ||
    pinPickerOpen;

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
    if (!waitingRequest) return;
    const matching = waitingRequest.requestId
      ? requests.find((r) => r.id === waitingRequest.requestId)
      : requests.find(
          (r) => r.gigId === waitingRequest.gigId && r.buyerId === user.uid
        );
    if (
      matching &&
      (matching.status === 'approved' ||
        matching.status === 'rejected' ||
        matching.status === 'cancelled')
    ) {
      setWaitingRequest(null);
    }
  }, [requests, waitingRequest, user.uid]);

  useEffect(() => {
    if (!waitingRequest) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWaitingRequest(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [waitingRequest]);

  useEffect(() => {
    const colRef = collection(db, 'marketListings');
    const unsub = onSnapshot(colRef, (snap) => {
      const next: GigListing[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToGig(d.id, d.data());
        if (mapped) next.push(mapped);
      });
      next.sort((a, b) => {
        const ta = a.updatedAt || a.createdAt ? new Date(a.updatedAt || a.createdAt || '').getTime() : 0;
        const tb = b.updatedAt || b.createdAt ? new Date(b.updatedAt || b.createdAt || '').getTime() : 0;
        return tb - ta;
      });
      setGigs(next);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const reqCol = collection(db, 'marketRequests');
    const unsub = onSnapshot(reqCol, (snap) => {
      const next: GigApplicationRequest[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToGigRequest(d.id, d.data());
        if (mapped && mapped.type === 'gig_application') next.push(mapped);
      });
      next.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
      setRequests(next);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getDoc(doc(db, 'users', user.uid)),
      getDocs(collection(db, 'marketListings')),
    ])
      .then(([snap, listingsSnap]) => {
        if (!active) return;
        const data = snap.exists() ? snap.data() : null;
        const bp = data?.businessProfile && typeof data.businessProfile === 'object' ? data.businessProfile : {};
        let ownBiz: any | null = null;
        listingsSnap.forEach((d) => {
          if (ownBiz) return;
          const raw = d.data();
          const ownerId =
            typeof raw?.userId === 'string'
              ? raw.userId
              : typeof raw?.user_id === 'string'
                ? raw.user_id
                : '';
          if (raw?.type === 'business' && ownerId === user.uid) {
            ownBiz = raw;
          }
        });
        const pick = (bpVal: unknown, bizVal: unknown, fallback = '') =>
          typeof bpVal === 'string' && bpVal.trim()
            ? bpVal
            : typeof bizVal === 'string' && bizVal.trim()
              ? bizVal
              : fallback;
        setDefaults({
          posterName: pick(bp.businessName, ownBiz?.businessName || ownBiz?.title, user.displayName || ''),
          category: pick(
            bp.category,
            ownBiz?.category,
            typeof data?.primaryTrade === 'string' ? data.primaryTrade : ''
          ),
          location: pick(bp.location, ownBiz?.location),
          address: typeof bp.address === 'string' ? bp.address : '',
          phone: pick(bp.phone, ownBiz?.phone),
          email: pick(bp.contactEmail, ownBiz?.email, user.email),
          hours: pick(bp.hours, ownBiz?.hours),
          website: pick(bp.website, ownBiz?.website),
          logoUrl: pick(bp.logoUrl, ownBiz?.logoUrl),
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user.uid, user.displayName, user.email]);

  useEffect(() => {
    if (createModalOpen && !editingGig) {
      setForm(
        EMPTY_GIG_FORM({
          ...defaults,
          category: selectedCategory !== 'All' ? selectedCategory : defaults.category || '',
        })
      );
      setFormLogoBroken(false);
      setFormError(null);
    }
  }, [createModalOpen, editingGig, defaults, selectedCategory]);

  const filteredGigs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = selectedCategory === 'All' ? '' : selectedCategory.toLowerCase();
    const catKeywords = cat
      ? cat
          .split(/[&/,]+/)
          .map((part) => part.trim())
          .filter((part) => part.length >= 3)
      : [];

    return gigs.filter((g) => {
      if (reportedIds.has(g.id)) return false;
      if (cat) {
        const haystack = [g.category, g.title, g.description].join(' ').toLowerCase();
        const matchesCategory =
          haystack.includes(cat) ||
          catKeywords.some((kw) => haystack.includes(kw));
        if (!matchesCategory) return false;
      }
      if (!matchesLocationFilter([g.location, g.address], locationFilter)) {
        return false;
      }
      if (!q) return true;
      return [g.title, g.posterName, g.category, g.location, g.address || '', g.description, g.pay]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [gigs, searchQuery, selectedCategory, locationFilter, reportedIds]);

  const closeFormModal = () => {
    setEditingGig(null);
    setFormError(null);
    onCloseCreateModal();
  };

  const handleOpenEdit = (gig: GigListing) => {
    setEditingGig(gig);
    setFormLogoBroken(false);
    setFormError(null);
    setForm({
      title: gig.title,
      posterName: gig.posterName,
      category: gig.category,
      location: gig.location,
      address: gig.address || '',
      pay: gig.pay,
      description: gig.description,
      phone: gig.phone,
      email: gig.email,
      hours: gig.hours,
      website: gig.website,
      logoUrl: gig.logoUrl || '',
      lat: gig.lat,
      lng: gig.lng,
    });
  };

  const handleCaptureGigGps = () => {
    if (!navigator.geolocation) {
      setFormError('Location services are unavailable on this device.');
      return;
    }
    setLocatingFormGps(true);
    setFormError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingFormGps(false);
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }));
      },
      () => {
        setLocatingFormGps(false);
        setFormError('Allow location access or tap "Pin on map" to choose the GiG spot.');
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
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
      const dataUrl = await compressGigLogo(file);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'gig_logo.jpg');
      setFormLogoBroken(false);
      setForm((prev) => ({ ...prev, logoUrl: uploadedUrl }));
    } catch (err: any) {
      setFormError(err?.message || 'Could not upload logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmitGig = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = form.title.trim();
    const cleanDescription = form.description.trim();
    if (!cleanTitle) {
      setFormError('Please enter a GiG title.');
      return;
    }
    if (!cleanDescription) {
      setFormError('Please enter a GiG description.');
      return;
    }
    const contentCheck = checkContentSafety(
      cleanTitle,
      cleanDescription,
      form.posterName,
      form.category,
      form.location,
      form.address,
      form.pay,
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
    setSaving(true);
    setFormError(null);
    try {
      let resolvedLat = typeof form.lat === 'number' && Number.isFinite(form.lat) ? form.lat : undefined;
      let resolvedLng = typeof form.lng === 'number' && Number.isFinite(form.lng) ? form.lng : undefined;

      if (resolvedLat === undefined || resolvedLng === undefined) {
        const candidates = buildLocationCandidates(form.address, form.location);
        if (candidates.length > 0) {
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), 4000);
          try {
            for (const candidate of candidates) {
              if (controller.signal.aborted) break;
              const found = await geocodeLocationCandidate(candidate, controller.signal);
              if (found) {
                resolvedLat = found.lat;
                resolvedLng = found.lng;
                break;
              }
            }
          } finally {
            window.clearTimeout(timeoutId);
          }
        }
      }

      const now = new Date().toISOString();
      const payload: Record<string, any> = {
        type: 'gig',
        userId: user.uid,
        title: cleanTitle,
        posterName: form.posterName.trim() || user.displayName || user.email,
        category: form.category.trim(),
        location: form.location.trim(),
        address: form.address.trim(),
        pay: formatUserInputWithCurrency(form.pay, userCurrency),
        currencyCode: userCurrency.currencyCode,
        description: cleanDescription,
        phone: form.phone.trim(),
        email: form.email.trim(),
        hours: form.hours.trim(),
        website: form.website.trim(),
        logoUrl: form.logoUrl.trim(),
        ...(resolvedLat !== undefined && resolvedLng !== undefined
          ? { lat: resolvedLat, lng: resolvedLng }
          : { lat: null, lng: null }),
        updatedAt: now,
      };
      if (editingGig) {
        await setDoc(doc(db, 'marketListings', editingGig.id), payload, { merge: true });
        setBrokenLogoIds((prev) => {
          const next = { ...prev };
          delete next[editingGig.id];
          return next;
        });
        setPopupMessage({
          title: 'Updated',
          text: 'Your GiG listing has been updated.',
        });
      } else {
        await addDoc(collection(db, 'marketListings'), {
          ...payload,
          createdAt: now,
        });
        setPopupMessage({
          title: 'Posted',
          text: 'Your GiG is now available for users to apply.',
        });
      }
      closeFormModal();
    } catch (err: any) {
      setFormError(err?.message || 'Could not save GiG.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGig = async (gig: GigListing) => {
    setDeletingId(gig.id);
    try {
      await deleteDoc(doc(db, 'marketListings', gig.id));
    } finally {
      setDeletingId(null);
    }
  };

  const [hasSeekerProfile, setHasSeekerProfile] = useState(false);

  useEffect(() => {
    const colRef = collection(db, 'marketListings');
    const unsub = onSnapshot(colRef, (snap) => {
      let found = false;
      snap.docs.forEach((d) => {
        const raw = d.data();
        if (raw && raw.type === 'seeker' && (raw.userId === user.uid || raw.user_id === user.uid)) {
          found = true;
        }
      });
      setHasSeekerProfile(found);
    });
    return () => unsub();
  }, [user.uid]);

  const handleOpenApply = (gig: GigListing) => {
    if (!hasSeekerProfile) {
      setPopupMessage({
        title: 'Seeker Profile Required',
        text: 'You must be on the add a seeker listing list to be able to apply to gigs. Please post your seeker profile first!',
      });
      return;
    }
    setApplyingGig(gig);
    setApplyName(defaults.posterName || user.displayName || '');
    setApplyPhone(defaults.phone || '');
    setApplyEmail(defaults.email || user.email || '');
    setApplyMessage('');
    setApplyError(null);
  };

  const handleSubmitApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingGig) return;
    if (!applyName.trim()) {
      setApplyError('Please enter your name.');
      return;
    }
    if (!applyPhone.trim() && !applyEmail.trim()) {
      setApplyError('Please enter a phone number or email.');
      return;
    }
    const applySafety = checkContentSafety(applyName, applyPhone, applyEmail, applyMessage);
    if (!applySafety.safe) {
      setApplyError(applySafety.reason || 'Application contains blocked or unsafe content.');
      return;
    }
    setApplyBusy(true);
    setApplyError(null);
    try {
      const hasGigCoords =
        typeof applyingGig.lat === 'number' &&
        Number.isFinite(applyingGig.lat) &&
        typeof applyingGig.lng === 'number' &&
        Number.isFinite(applyingGig.lng);
      const now = new Date().toISOString();
      const docRef = await addDoc(collection(db, 'marketRequests'), {
        type: 'gig_application',
        gigId: applyingGig.id,
        gigTitle: applyingGig.title,
        gigAddress: applyingGig.address || '',
        gigLocation: applyingGig.location || '',
        ...(hasGigCoords
          ? {
              ownerLat: applyingGig.lat,
              ownerLng: applyingGig.lng,
              ownerDestLocked: true,
              ownerDestLockedAt: now,
            }
          : {}),
        posterName: applyingGig.posterName,
        ownerId: applyingGig.userId,
        buyerId: user.uid,
        applicantName: applyName.trim(),
        applicantEmail: applyEmail.trim(),
        applicantPhone: applyPhone.trim(),
        message: applyMessage.trim(),
        status: 'pending',
        ownerDismissed: false,
        applicantNotifiedStatus: '',
        createdAt: now,
        updatedAt: now,
      });
      const gigId = applyingGig.id;
      const title = applyingGig.title;
      const createdReqId =
        docRef && typeof (docRef as any).id === 'string'
          ? (docRef as any).id
          : undefined;
      setApplyingGig(null);
      setWaitingRequest({ requestId: createdReqId, gigId, gigTitle: title });
    } catch (err: any) {
      setApplyError(err?.message || 'Could not send apply request.');
    } finally {
      setApplyBusy(false);
    }
  };

  const handleUnapply = async (req: GigApplicationRequest) => {
    setDecisionBusyId(req.id);
    try {
      await deleteDoc(doc(db, 'marketRequests', req.id));
    } finally {
      setDecisionBusyId(null);
    }
  };

  const handleOwnerDecision = async (req: GigApplicationRequest, status: 'approved' | 'rejected') => {
    setDecisionBusyId(req.id);
    try {
      const now = new Date().toISOString();
      const targetGig = gigs.find((g) => g.id === req.gigId);
      const updates: Record<string, any> = {
        status,
        ownerDismissed: true,
        updatedAt: now,
      };
      if (status === 'approved') {
        const resolvedAddress = req.gigAddress || targetGig?.address || '';
        const resolvedLocation = req.gigLocation || targetGig?.location || '';
        updates.navigationActive = true;
        updates.gigAddress = resolvedAddress;
        updates.gigLocation = resolvedLocation;

        let destLat =
          typeof req.ownerLat === 'number' && Number.isFinite(req.ownerLat)
            ? req.ownerLat
            : typeof targetGig?.lat === 'number' && Number.isFinite(targetGig.lat)
              ? targetGig.lat
              : undefined;
        let destLng =
          typeof req.ownerLng === 'number' && Number.isFinite(req.ownerLng)
            ? req.ownerLng
            : typeof targetGig?.lng === 'number' && Number.isFinite(targetGig.lng)
              ? targetGig.lng
              : undefined;

        if (destLat === undefined || destLng === undefined) {
          const candidates = buildLocationCandidates(resolvedAddress, resolvedLocation);
          if (candidates.length > 0) {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 3500);
            try {
              for (const candidate of candidates) {
                if (controller.signal.aborted) break;
                const found = await geocodeLocationCandidate(candidate, controller.signal);
                if (found) {
                  destLat = found.lat;
                  destLng = found.lng;
                  break;
                }
              }
            } finally {
              window.clearTimeout(timeoutId);
            }
          }
        }

        if (destLat !== undefined && destLng !== undefined) {
          updates.ownerLat = destLat;
          updates.ownerLng = destLng;
          updates.ownerDestLocked = true;
          updates.ownerDestLockedAt = now;
        }
      }
      await setDoc(
        doc(db, 'marketRequests', req.id),
        updates,
        { merge: true }
      );
      if (status !== 'approved') {
        setPopupMessage({
          title: 'Rejected',
          text: `${req.applicantName}'s request was rejected.`,
        });
      }
    } finally {
      setDecisionBusyId(null);
    }
  };

  const handleOwnerListingDecision = async (
    gig: GigListing,
    req: GigApplicationRequest,
    decision: 'remove' | 'keep'
  ) => {
    setDecisionBusyId(req.id);
    try {
      const now = new Date().toISOString();
      if (decision === 'remove') {
        try {
          await setDoc(
            doc(db, 'marketListings', gig.id),
            { completed: true, hidden: true, status: 'completed', updatedAt: now },
            { merge: true }
          );
        } catch {
          // Proceed to delete attempt
        }
        try {
          await deleteDoc(doc(db, 'marketListings', gig.id));
        } catch {
          // Flagged completed/hidden so it disappears from app & map immediately
        }
      }
      await setDoc(
        doc(db, 'marketRequests', req.id),
        {
          ownerRemovalDecision: decision === 'remove' ? 'removed' : 'kept',
          gigListingRemoved: decision === 'remove',
          navigationActive: false,
          updatedAt: now,
        },
        { merge: true }
      );
      setPopupMessage({
        title: decision === 'remove' ? 'GiG removed' : 'GiG kept live',
        text:
          decision === 'remove'
            ? `"${gig.title}" has been removed from the app and map.`
            : `"${gig.title}" stays posted for others to view and apply.`,
      });
    } finally {
      setDecisionBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl overflow-x-hidden px-3 pt-28 pb-8 sm:px-5">
      {loading ? (
        <div className="flex justify-center pt-10">
          <div className="flex items-center gap-2 rounded-2xl bg-white/95 px-5 py-3.5 text-sm font-medium text-slate-600 shadow-sm backdrop-blur-md">
            <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
            <span>Loading GiGs…</span>
          </div>
        </div>
      ) : filteredGigs.length === 0 ? (
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-white/95 p-7 text-center shadow-md backdrop-blur-md">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <Wrench className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2 className="font-display mt-3 text-base font-bold text-slate-900">
            {searchQuery.trim()
              ? 'No matching GiGs'
              : selectedCategory !== 'All'
                ? `No ${selectedCategory} GiGs yet`
                : 'No GiGs available yet'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {searchQuery.trim()
              ? 'Try a different search term or clear the search bar.'
              : selectedCategory !== 'All'
                ? `Be the first to post a ${selectedCategory} gig, or browse all casual gig types.`
                : 'Use the + icon inside the search bar to post a GiG that users can apply to.'}
          </p>
          {!searchQuery.trim() && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenCreateModal}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>{selectedCategory !== 'All' ? `Post ${selectedCategory}` : 'Add GiG'}</span>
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
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2 shadow-xs backdrop-blur-md">
            <p className="text-[11px] font-medium text-slate-600">
              {filteredGigs.length} {filteredGigs.length === 1 ? 'GiG' : 'GiGs'} available
            </p>
            <button
              type="button"
              onClick={() => {
                setMapInitialGigId(filteredGigs[0]?.id ?? null);
                setMapAutoNavigate(false);
                setMapViewerOpen(true);
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 active:scale-95"
            >
              <MapPin className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />
              <span>View GiGs on map</span>
            </button>
          </div>
          <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGigs.map((gig) => {
            const isOwner = gig.userId === user.uid;
            const isExpanded = Boolean(expandedIds[gig.id]);
            const metaParts = [gig.posterName, gig.category, gig.location].filter(Boolean);
            const safeWebsite = normalizeSafeWebsiteHref(gig.website);
            const gigRequests = requests.filter((r) => r.gigId === gig.id);
            const myRequest = gigRequests.find((r) => r.buyerId === user.uid) || null;
            const pendingRemovalReq = isOwner
              ? gigRequests.find(
                  (r) => r.gigCompleted && !r.ownerRemovalDecision
                ) || null
              : null;

            return (
              <article
                key={gig.id}
                className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur-md transition hover:shadow-md"
              >
                <div className="flex min-w-0 items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <div className="relative h-10 w-10 shrink-0">
                      {gig.logoUrl && !brokenLogoIds[gig.id] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFullScreenLogo({
                              url: gig.logoUrl!,
                              title: gig.posterName || gig.title,
                            })
                          }
                          aria-label={`View ${gig.posterName || gig.title} logo full screen`}
                          title="View protected logo"
                          className="h-10 w-10 overflow-hidden rounded-lg bg-slate-100 transition hover:opacity-90 active:scale-95"
                        >
                          <ProtectedImage
                            src={gig.logoUrl}
                            alt={gig.posterName || gig.title}
                            onError={() =>
                              setBrokenLogoIds((prev) => ({ ...prev, [gig.id]: true }))
                            }
                          />
                        </button>
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-emerald-700">
                          <Wrench className="h-4 w-4" strokeWidth={2} />
                        </div>
                      )}
                      {Boolean(gig.userId && onlineUsers[gig.userId]) && (
                        <span
                          aria-label="Online"
                          title="Online"
                          className="pointer-events-none absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display break-words text-sm font-bold leading-snug text-slate-900">
                        {gig.title}
                      </h2>
                      {metaParts.length > 0 && (
                        <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-500">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  {isOwner && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(gig)}
                        aria-label={`Edit ${gig.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === gig.id}
                        onClick={() => void handleDeleteGig(gig)}
                        aria-label={`Delete ${gig.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        {deletingId === gig.id ? (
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
                    {formatCurrencyText(gig.pay, userCurrency, gig.currencyCode) || '\u00A0'}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!isOwner && (() => {
                      const canApplyAgain =
                        !myRequest ||
                        myRequest.status === 'rejected' ||
                        myRequest.status === 'cancelled' ||
                        (myRequest.status === 'approved' &&
                          Boolean(myRequest.ratedAt || myRequest.gigCompleted));

                      if (canApplyAgain) {
                        return (
                          <button
                            type="button"
                            onClick={() => handleOpenApply(gig)}
                            aria-label={
                              myRequest
                                ? `Apply again to ${gig.title}`
                                : `Apply to ${gig.title}`
                            }
                            title={myRequest ? 'Apply again' : 'Apply'}
                            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700 active:scale-95"
                          >
                            <Send className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                            <span>{myRequest ? 'Apply again' : 'Apply'}</span>
                          </button>
                        );
                      }

                      if (myRequest.status === 'pending') {
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setWaitingRequest({
                                requestId: myRequest.id,
                                gigId: gig.id,
                                gigTitle: gig.title,
                              })
                            }
                            aria-label={`Waiting for approval on ${gig.title}`}
                            title="Waiting for approval"
                            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                          >
                            <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                            <span>Pending</span>
                          </button>
                        );
                      }

                      return (
                        <span
                          aria-label="Application approved"
                          title="Application approved"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                        </span>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() => {
                        setMapInitialGigId(gig.id);
                        setMapAutoNavigate(false);
                        setMapViewerOpen(true);
                      }}
                      aria-label={`View ${gig.title} on map`}
                      title="View or navigate to GiG post on map"
                      className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-100 active:scale-95"
                    >
                      <MapPin className="h-3 w-3 shrink-0" strokeWidth={2.2} />
                      <span>Map</span>
                    </button>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [gig.id]: !prev[gig.id],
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

                {pendingRemovalReq && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900">
                    <span className="min-w-0 font-medium leading-snug">
                      GiG completed — remove from app &amp; map?
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={decisionBusyId === pendingRemovalReq.id}
                        onClick={() =>
                          void handleOwnerListingDecision(gig, pendingRemovalReq, 'keep')
                        }
                        className="rounded-md border border-amber-300 bg-white px-2 py-1 text-[10px] font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        disabled={decisionBusyId === pendingRemovalReq.id}
                        onClick={() =>
                          void handleOwnerListingDecision(gig, pendingRemovalReq, 'remove')
                        }
                        className="rounded-md bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && (
                  <div className="mt-3 min-w-0 border-t border-slate-100 pt-3">
                    <p className="whitespace-pre-line break-words text-xs leading-relaxed text-slate-700">
                      {maskSensitivePrivateText(gig.description)}
                    </p>

                    <div className="mt-3 min-w-0 space-y-2 border-t border-slate-100 pt-3 text-xs">
                      <p className="font-semibold text-slate-900">Contact</p>
                      {gig.phone && (
                        <a
                          href={`tel:${gig.phone.replace(/[^\d+]/g, '')}`}
                          className="flex min-w-0 items-start gap-2 tabular-nums text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words">{gig.phone}</span>
                        </a>
                      )}
                      {gig.email && (
                        <a
                          href={`mailto:${gig.email}`}
                          className="flex min-w-0 items-start gap-2 text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-all">{gig.email}</span>
                        </a>
                      )}
                      {gig.hours && (
                        <p className="flex min-w-0 items-start gap-2 tabular-nums text-slate-600">
                          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words">{gig.hours}</span>
                        </p>
                      )}
                      {gig.website && (
                        <div className="flex min-w-0 items-start gap-2">
                          <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {safeWebsite ? (
                            <a
                              href={safeWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-0 break-all text-emerald-700 hover:underline"
                            >
                              {gig.website.replace(/^https?:\/\//i, '')}
                            </a>
                          ) : (
                            <span className="min-w-0 break-all text-slate-600">{gig.website}</span>
                          )}
                        </div>
                      )}
                    </div>

                    {!isOwner && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        {!myRequest ? (
                          <button
                            type="button"
                            onClick={() => handleOpenApply(gig)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-95"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Apply</span>
                          </button>
                        ) : (
                          <>
                            {myRequest.status === 'pending' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setWaitingRequest({
                                    requestId: myRequest.id,
                                    gigId: gig.id,
                                    gigTitle: gig.title,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 transition hover:text-emerald-700"
                              >
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                                <span>Waiting for approval</span>
                              </button>
                            ) : (
                              <span
                                className={`min-w-0 break-words text-xs font-semibold ${
                                  myRequest.status === 'approved'
                                    ? 'text-emerald-700'
                                    : 'text-red-600'
                                }`}
                              >
                                {myRequest.status === 'approved'
                                  ? myRequest.ratedAt || myRequest.gigCompleted
                                    ? 'Previously completed'
                                    : 'Application approved'
                                  : myRequest.status === 'cancelled'
                                    ? `Cancelled${myRequest.cancelReason ? `: ${myRequest.cancelReason}` : ''}`
                                    : 'Application rejected'}
                              </span>
                            )}
                            {myRequest.status === 'pending' ? (
                              <button
                                type="button"
                                disabled={decisionBusyId === myRequest.id}
                                onClick={() => void handleUnapply(myRequest)}
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                              >
                                {decisionBusyId === myRequest.id && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                <span>Unapply</span>
                              </button>
                            ) : (
                              (myRequest.status === 'rejected' ||
                                myRequest.status === 'cancelled' ||
                                Boolean(myRequest.ratedAt || myRequest.gigCompleted)) && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenApply(gig)}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white transition hover:bg-emerald-700 active:scale-95"
                                >
                                  <Send className="h-3 w-3" />
                                  <span>Apply again</span>
                                </button>
                              )
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMapInitialGigId(gig.id);
                            setMapAutoNavigate(true);
                            setMapViewerOpen(true);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-[11px] font-semibold text-white transition hover:bg-slate-800 active:scale-95"
                        >
                          <Navigation className="h-3 w-3 text-emerald-400" />
                          <span>Navigate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              listingId: gig.id,
                              listingType: 'gig',
                              listingTitle: gig.title,
                            })
                          }
                          className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition hover:text-rose-600"
                        >
                          <Flag className="h-3 w-3" />
                          <span>Report</span>
                        </button>
                      </div>
                    )}

                    {isOwner && (
                      <div className="mt-3 border-t border-slate-100 pt-3">
                        <p className="text-xs font-semibold text-slate-900">
                          Applications ({gigRequests.length})
                        </p>
                        {gigRequests.length === 0 ? (
                          <p className="mt-1 text-[11px] text-slate-400">
                            No applications yet.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-2.5">
                            {gigRequests.map((req) => (
                              <li
                                key={req.id}
                                className="rounded-lg bg-slate-50 p-2.5 text-xs"
                              >
                                <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-0.5">
                                  <span className="min-w-0 flex-1 break-words font-semibold text-slate-900">
                                    {req.applicantName}
                                  </span>
                                  <span
                                    className={`shrink-0 text-[11px] font-semibold ${
                                      req.status === 'approved'
                                        ? 'text-emerald-700'
                                        : req.status === 'rejected'
                                          ? 'text-red-600'
                                          : 'text-slate-600'
                                    }`}
                                  >
                                    {req.status === 'approved'
                                      ? 'Approved'
                                      : req.status === 'rejected'
                                        ? 'Rejected'
                                        : 'Pending'}
                                  </span>
                                </div>
                                {req.applicantPhone && (
                                  <a
                                    href={`tel:${req.applicantPhone.replace(/[^\d+]/g, '')}`}
                                    className="mt-1 block break-words tabular-nums text-[11px] text-slate-600 hover:underline"
                                  >
                                    {req.applicantPhone}
                                  </a>
                                )}
                                {req.applicantEmail && (
                                  <a
                                    href={`mailto:${req.applicantEmail}`}
                                    className="mt-0.5 block break-all text-[11px] text-slate-600 hover:underline"
                                  >
                                    {req.applicantEmail}
                                  </a>
                                )}
                                {req.message && (
                                  <p className="mt-1 break-words text-[11px] leading-relaxed text-slate-700">
                                    {req.message}
                                  </p>
                                )}
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleInspectApplicant(req)}
                                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
                                  >
                                    <ShieldCheck className="h-3 w-3 text-emerald-600" />
                                    <span>View Listing &amp; Profile</span>
                                  </button>
                                  {req.status === 'pending' && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={decisionBusyId === req.id}
                                        onClick={() => void handleOwnerDecision(req, 'approved')}
                                        className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                                      >
                                        <Check className="h-3 w-3" />
                                        <span>Approve</span>
                                      </button>
                                      <button
                                        type="button"
                                        disabled={decisionBusyId === req.id}
                                        onClick={() => void handleOwnerDecision(req, 'rejected')}
                                        className="inline-flex h-7 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                                      >
                                        <XCircle className="h-3 w-3" />
                                        <span>Reject</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
          </div>
        </>
      )}

      {/* Create / Edit GiG Modal */}
      {(createModalOpen || editingGig !== null) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gig-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3">
              <h2 id="gig-modal-title" className="font-display min-w-0 flex-1 break-words text-sm font-bold text-slate-900">
                {editingGig ? 'Edit GiG' : 'Add GiG'}
              </h2>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="submit"
                  form="gig-listing-form"
                  disabled={saving || uploadingLogo}
                  aria-label={editingGig ? 'Save GiG' : 'Post GiG'}
                  title={editingGig ? 'Save' : 'Post'}
                  className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : editingGig ? (
                    <Save className="h-3.5 w-3.5" strokeWidth={2.3} />
                  ) : (
                    <Send className="h-3.5 w-3.5" strokeWidth={2.3} />
                  )}
                  <span>{editingGig ? 'Save' : 'Post'}</span>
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
              id="gig-listing-form"
              onSubmit={(e) => void handleSubmitGig(e)}
              className="min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:p-5"
            >
              {formError && (
                <div className="break-words rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex items-center gap-4 border-b border-slate-100 pb-4">
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {form.logoUrl && !formLogoBroken ? (
                    <img
                      src={form.logoUrl}
                      alt="GiG logo preview"
                      referrerPolicy="no-referrer"
                      onError={() => setFormLogoBroken(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-emerald-700">
                      <Wrench className="h-6 w-6" strokeWidth={2} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">GiG picture logo</p>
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
                  GiG title *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Weekend Painting Helper"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Posted by
                  </label>
                  <input
                    type="text"
                    value={form.posterName}
                    onChange={(e) => setForm((prev) => ({ ...prev, posterName: e.target.value }))}
                    placeholder="Service or your name"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Gig type / category
                  </label>
                  <input
                    type="text"
                    list="casual-gig-types"
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    placeholder="Choose or type a casual gig"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                  <datalist id="casual-gig-types">
                    {GIG_TRADE_OPTIONS.map((type) => (
                      <option key={type} value={type} />
                    ))}
                  </datalist>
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
                    placeholder="e.g. Johannesburg"
                    ariaLabel="Location / area"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Pay / budget
                  </label>
                  <input
                    type="text"
                    value={form.pay}
                    onChange={(e) => setForm((prev) => ({ ...prev, pay: e.target.value }))}
                    placeholder={`e.g. ${userCurrency.sampleGigPay}`}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Destination address for navigation (optional)
                  </label>
                  <LocationAutocompleteInput
                    mode="address"
                    value={form.address}
                    onChange={(val) => setForm((prev) => ({ ...prev, address: val }))}
                    placeholder="Street, landmark, or business location"
                    ariaLabel="Destination address for navigation"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="min-w-0 text-[11px]">
                    {typeof form.lat === 'number' && typeof form.lng === 'number' ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Exact map pin set ({form.lat.toFixed(4)}, {form.lng.toFixed(4)})
                        </span>
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        Pin the exact GiG spot for approved navigation
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPinPickerOpen(true)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 text-[11px] font-semibold text-emerald-700 transition hover:bg-emerald-50"
                    >
                      <MapPin className="h-3 w-3" />
                      <span>
                        {typeof form.lat === 'number' && typeof form.lng === 'number'
                          ? 'Adjust pin'
                          : 'Pin on map'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={locatingFormGps}
                      onClick={handleCaptureGigGps}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
                    >
                      <LocateFixed
                        className={`h-3 w-3 text-blue-600 ${locatingFormGps ? 'animate-pulse' : ''}`}
                      />
                      <span>{locatingFormGps ? 'Locating…' : 'Use GPS'}</span>
                    </button>
                    {typeof form.lat === 'number' && typeof form.lng === 'number' && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, lat: undefined, lng: undefined }))
                        }
                        className="inline-flex h-8 items-center rounded-lg px-2 text-[11px] font-semibold text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe the work, dates, and what you need."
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
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply to GiG Modal */}
      {applyingGig && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-gig-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3">
              <div className="min-w-0 flex-1">
                <h2 id="apply-gig-title" className="font-display break-words text-sm font-bold text-slate-900">
                  Apply to GiG
                </h2>
                <p className="break-words text-[11px] leading-snug text-slate-500">{applyingGig.title}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="submit"
                  form="apply-gig-form"
                  disabled={applyBusy}
                  className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {applyBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" strokeWidth={2.3} />
                  )}
                  <span>Send</span>
                </button>
                <button
                  type="button"
                  disabled={applyBusy}
                  onClick={() => setApplyingGig(null)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form
              id="apply-gig-form"
              onSubmit={(e) => void handleSubmitApply(e)}
              className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overflow-x-hidden p-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:p-5"
            >
              {applyError && (
                <div className="break-words rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {applyError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Your name *
                </label>
                <input
                  type="text"
                  required
                  value={applyName}
                  onChange={(e) => setApplyName(e.target.value)}
                  placeholder="Full name"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Phone number
                  </label>
                  <input
                    type="tel"
                    value={applyPhone}
                    onChange={(e) => setApplyPhone(e.target.value)}
                    placeholder="+27 82 555 0199"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={applyEmail}
                    onChange={(e) => setApplyEmail(e.target.value)}
                    placeholder="you@email.com"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Short note (optional)
                </label>
                <textarea
                  rows={3}
                  value={applyMessage}
                  onChange={(e) => setApplyMessage(e.target.value)}
                  placeholder="Share your experience or availability."
                  className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Waiting for GiG Owner Approval Overlay */}
      {waitingRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gig-waiting-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
        >
          <div className="relative w-full max-w-xs rounded-2xl border border-slate-200 bg-white/95 p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={() => setWaitingRequest(null)}
              aria-label="Hide waiting screen"
              className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mx-auto flex h-16 w-16 items-center justify-center">
              <div
                aria-hidden="true"
                className="h-14 w-14 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600"
              />
            </div>

            <h3
              id="gig-waiting-title"
              className="font-display mt-3 text-base font-bold text-slate-900"
            >
              Waiting for approval
            </h3>
            <p className="mt-1.5 break-words text-xs leading-relaxed text-slate-600">
              Waiting for the GiG owner to accept or reject your request for{' '}
              <span className="font-semibold text-slate-900">
                {waitingRequest.gigTitle}
              </span>
              .
            </p>

            <button
              type="button"
              onClick={() => setWaitingRequest(null)}
              className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98]"
            >
              Hide &amp; continue using app
            </button>
          </div>
        </div>
      )}

      {/* Posted / Updated / Applied Pop-up Message */}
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

      {/* Full-Screen Protected GiG Logo Viewer */}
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
          <p className="mt-3 max-w-[92vw] break-words text-center text-sm font-medium text-white/90 sm:max-w-md">
            {fullScreenLogo.title}
          </p>
          <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-500/15 px-3 py-1 text-[11px] font-medium text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Protected photo · Unauthorized saving restricted</span>
          </span>
        </div>
      )}

      <GigPostMapModal
        open={mapViewerOpen}
        gigs={filteredGigs}
        initialGigId={mapInitialGigId}
        autoNavigate={mapAutoNavigate}
        userId={user.uid}
        requests={requests}
        onlineUsers={onlineUsers}
        onClose={() => {
          setMapViewerOpen(false);
          setMapAutoNavigate(false);
        }}
        onApplyGig={(g) => {
          setMapViewerOpen(false);
          setMapAutoNavigate(false);
          handleOpenApply(g);
        }}
        onInspectWaiting={(req, g) => {
          setMapViewerOpen(false);
          setMapAutoNavigate(false);
          setWaitingRequest({
            requestId: req.id,
            gigId: g.id,
            gigTitle: g.title,
          });
        }}
      />

      <GigPinPickerModal
        open={pinPickerOpen}
        initialCoords={
          typeof form.lat === 'number' && typeof form.lng === 'number'
            ? { lat: form.lat, lng: form.lng }
            : null
        }
        addressHint={form.address}
        locationHint={form.location}
        onClose={() => setPinPickerOpen(false)}
        onConfirm={(coords) => {
          setForm((prev) => ({ ...prev, lat: coords.lat, lng: coords.lng }));
          setPinPickerOpen(false);
        }}
      />

      <ApplicantProfileModal
        inspectingRequest={inspectingRequest}
        applicantSeekerListing={applicantSeekerListing}
        applicantServiceListing={applicantServiceListing}
        loadingApplicantProfile={loadingApplicantProfile}
        decisionBusyId={decisionBusyId}
        userRatings={userRatings}
        onClose={() => setInspectingRequest(null)}
        onApprove={(req) => {
          setInspectingRequest(null);
          void handleOwnerDecision(req, 'approved');
        }}
        onReject={(req) => {
          setInspectingRequest(null);
          void handleOwnerDecision(req, 'rejected');
        }}
      />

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
