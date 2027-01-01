import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Flag,
  Globe,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Save,
  Send,
  ShieldCheck,
  Trash2,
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

const VACANCY_TRADE_OPTIONS = Array.from(new Set([...BUSINESS_WORK_TRADES, ...CASUAL_GIG_TYPES]));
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

export interface VacancyListing {
  id: string;
  userId: string;
  title: string;
  companyName: string;
  category: string;
  location: string;
  address: string;
  salary: string;
  currencyCode?: string;
  employmentType: 'permanent';
  description: string;
  phone: string;
  email: string;
  hours: string;
  website: string;
  logoUrl?: string;
  createdAt?: string;
  updatedAt?: string;
}

interface VacancyFormState {
  title: string;
  companyName: string;
  category: string;
  location: string;
  address: string;
  salary: string;
  description: string;
  phone: string;
  email: string;
  hours: string;
  website: string;
  logoUrl: string;
}

interface VacanciesViewProps {
  user: AppAuthUser;
  searchQuery: string;
  selectedCategory?: string;
  onClearCategory?: () => void;
  locationFilter?: LocationFilterValue;
  onlineUsers?: Record<string, boolean>;
  createModalOpen: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onModalOpenChange?: (open: boolean) => void;
  canCreateVacancy?: boolean;
}

const EMPTY_FORM = (defaults?: Partial<VacancyFormState>): VacancyFormState => ({
  title: defaults?.title || '',
  companyName: defaults?.companyName || '',
  category: defaults?.category || '',
  location: defaults?.location || '',
  address: defaults?.address || '',
  salary: defaults?.salary || '',
  description: defaults?.description || '',
  phone: defaults?.phone || '',
  email: defaults?.email || '',
  hours: defaults?.hours || '',
  website: defaults?.website || '',
  logoUrl: defaults?.logoUrl || '',
});

function compressLogo(file: File): Promise<string> {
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

function mapDocToPermanentVacancy(id: string, raw: any): VacancyListing | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type !== 'vacancy') return null;
  if (String(raw.employmentType || '').toLowerCase() !== 'permanent') return null;
  if (!isRecordSafe(raw)) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  if (!title && !description) return null;
  return {
    id,
    userId: typeof raw.userId === 'string' ? raw.userId : (typeof raw.user_id === 'string' ? raw.user_id : ''),
    title: title || 'Permanent Vacancy',
    companyName: typeof raw.companyName === 'string' ? raw.companyName : (typeof raw.posterName === 'string' ? raw.posterName : ''),
    category: typeof raw.category === 'string' ? raw.category : '',
    location: typeof raw.location === 'string' ? raw.location : '',
    address: typeof raw.address === 'string' ? raw.address : '',
    salary: typeof raw.salary === 'string' ? raw.salary : (typeof raw.pay === 'string' ? raw.pay : ''),
    currencyCode: typeof raw.currencyCode === 'string' ? raw.currencyCode : undefined,
    employmentType: 'permanent',
    description,
    phone: typeof raw.phone === 'string' ? raw.phone : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    hours: typeof raw.hours === 'string' ? raw.hours : '',
    website: typeof raw.website === 'string' ? raw.website : '',
    logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function VacanciesView({
  user,
  searchQuery,
  selectedCategory = 'All',
  onClearCategory,
  locationFilter,
  onlineUsers = {},
  createModalOpen,
  onCloseCreateModal,
  onOpenCreateModal,
  onModalOpenChange,
  canCreateVacancy = true,
}: VacanciesViewProps) {
  const userCurrency = useUserCurrency();
  const [vacancies, setVacancies] = useState<VacancyListing[]>([]);
  const [userProfileType, setUserProfileType] = useState('');
  const [requests, setRequests] = useState<GigApplicationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [decisionBusyId, setDecisionBusyId] = useState<string | null>(null);
  const [editingVacancy, setEditingVacancy] = useState<VacancyListing | null>(null);
  const [applyingVacancy, setApplyingVacancy] = useState<VacancyListing | null>(null);
  const [applyName, setApplyName] = useState(user.displayName || '');
  const [applyPhone, setApplyPhone] = useState('');
  const [applyEmail, setApplyEmail] = useState(user.email || '');
  const [applyMessage, setApplyMessage] = useState('');
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [form, setForm] = useState<VacancyFormState>(() => EMPTY_FORM({ email: user.email }));
  const [defaults, setDefaults] = useState<Partial<VacancyFormState>>({
    companyName: user.displayName || '',
    email: user.email,
  });
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [reportedIds, setReportedIds] = useState<Set<string>>(() =>
    getReportedListingIds(user.uid)
  );
  const [reportTarget, setReportTarget] = useState<{
    listingId: string;
    listingType: 'vacancy';
    listingTitle: string;
  } | null>(null);
  const [brokenLogoIds, setBrokenLogoIds] = useState<Record<string, boolean>>({});
  const [fullScreenLogo, setFullScreenLogo] = useState<{ url: string; title: string } | null>(null);
  const [formLogoBroken, setFormLogoBroken] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [popupMessage, setPopupMessage] = useState<{ title: string; text: string } | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const canCreate = canCreateVacancy && userProfileType !== 'seeker';
  const modalVisible = (createModalOpen && canCreate) || editingVacancy !== null || applyingVacancy !== null;

  useEffect(() => {
    if (createModalOpen && !canCreate) {
      onCloseCreateModal();
      setPopupMessage({
        title: 'Vacancy Post Restricted',
        text: 'Seeker accounts can only create casual GiG posts and seeker listings.',
      });
    }
  }, [createModalOpen, canCreate, onCloseCreateModal]);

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
    const unsub = onSnapshot(collection(db, 'marketListings'), (snap) => {
      const next: VacancyListing[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToPermanentVacancy(d.id, d.data());
        if (mapped) next.push(mapped);
      });
      next.sort((a, b) => {
        const ta = a.updatedAt || a.createdAt ? new Date(a.updatedAt || a.createdAt || '').getTime() : 0;
        const tb = b.updatedAt || b.createdAt ? new Date(b.updatedAt || b.createdAt || '').getTime() : 0;
        return tb - ta;
      });
      setVacancies(next);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const next: GigApplicationRequest[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToGigRequest(d.id, d.data());
        if (mapped && mapped.type === 'vacancy_application') next.push(mapped);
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
      new Promise<any | null>((resolve) => {
        const unsub = onSnapshot(collection(db, 'marketListings'), (snap) => {
          unsub();
          let ownBiz: any | null = null;
          snap.docs.forEach((d) => {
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
          resolve(ownBiz);
        });
      }),
    ])
      .then(([snap, ownBiz]) => {
        if (!active) return;
        const data = snap.exists() ? snap.data() : null;
        const pt =
          typeof data?.profileType === 'string'
            ? data.profileType.trim().toLowerCase()
            : '';
        setUserProfileType(pt);
        const bp = data?.businessProfile && typeof data.businessProfile === 'object' ? data.businessProfile : {};
        const pick = (bpVal: unknown, bizVal: unknown, fallback = '') =>
          typeof bpVal === 'string' && bpVal.trim()
            ? bpVal
            : typeof bizVal === 'string' && bizVal.trim()
              ? bizVal
              : fallback;
        setDefaults({
          companyName: pick(bp.businessName, ownBiz?.businessName || ownBiz?.title, user.displayName || ''),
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
    if (createModalOpen && !editingVacancy) {
      setForm(
        EMPTY_FORM({
          ...defaults,
          category: selectedCategory !== 'All' ? selectedCategory : defaults.category || '',
        })
      );
      setFormLogoBroken(false);
      setFormError(null);
    }
  }, [createModalOpen, editingVacancy, defaults, selectedCategory]);

  const filteredVacancies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cat = selectedCategory === 'All' ? '' : selectedCategory.toLowerCase();
    const catKeywords = cat
      ? cat
          .split(/[&/,]+/)
          .map((part) => part.trim())
          .filter((part) => part.length >= 3)
      : [];

    return vacancies.filter((v) => {
      if (reportedIds.has(v.id)) return false;
      if (cat) {
        const haystack = [v.category, v.title, v.description].join(' ').toLowerCase();
        const matchesCategory =
          haystack.includes(cat) ||
          catKeywords.some((kw) => haystack.includes(kw));
        if (!matchesCategory) return false;
      }
      if (!matchesLocationFilter([v.location, v.address], locationFilter)) {
        return false;
      }
      if (!q) return true;
      return [v.title, v.companyName, v.category, v.location, v.address, v.description, v.salary]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [vacancies, searchQuery, selectedCategory, locationFilter, reportedIds]);

  const closeFormModal = () => {
    setEditingVacancy(null);
    setFormError(null);
    onCloseCreateModal();
  };

  const handleOpenEdit = (vacancy: VacancyListing) => {
    setEditingVacancy(vacancy);
    setFormLogoBroken(false);
    setFormError(null);
    setForm({
      title: vacancy.title,
      companyName: vacancy.companyName,
      category: vacancy.category,
      location: vacancy.location,
      address: vacancy.address,
      salary: vacancy.salary,
      description: vacancy.description,
      phone: vacancy.phone,
      email: vacancy.email,
      hours: vacancy.hours,
      website: vacancy.website,
      logoUrl: vacancy.logoUrl || '',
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
      const dataUrl = await compressLogo(file);
      const uploadedUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, 'vacancy_logo.jpg');
      setFormLogoBroken(false);
      setForm((prev) => ({ ...prev, logoUrl: uploadedUrl }));
    } catch (err: any) {
      setFormError(err?.message || 'Could not upload logo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmitVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVacancy && !canCreate) {
      setFormError('Seeker accounts can only create casual GiG posts.');
      return;
    }
    const cleanTitle = form.title.trim();
    const cleanDescription = form.description.trim();
    if (!cleanTitle) {
      setFormError('Please enter a job title.');
      return;
    }
    if (!cleanDescription) {
      setFormError('Please enter a job description.');
      return;
    }
    const contentCheck = checkContentSafety(
      cleanTitle,
      cleanDescription,
      form.companyName,
      form.category,
      form.location,
      form.salary,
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
      const now = new Date().toISOString();
      const payload = {
        type: 'vacancy',
        employmentType: 'permanent',
        userId: user.uid,
        title: cleanTitle,
        companyName: form.companyName.trim() || user.displayName || user.email,
        category: form.category.trim(),
        location: form.location.trim(),
        address: form.address.trim(),
        salary: formatUserInputWithCurrency(form.salary, userCurrency),
        currencyCode: userCurrency.currencyCode,
        description: cleanDescription,
        phone: form.phone.trim(),
        email: form.email.trim(),
        hours: form.hours.trim(),
        website: form.website.trim(),
        logoUrl: form.logoUrl.trim(),
        updatedAt: now,
      };
      if (editingVacancy) {
        await setDoc(doc(db, 'marketListings', editingVacancy.id), payload, { merge: true });
        setBrokenLogoIds((prev) => {
          const next = { ...prev };
          delete next[editingVacancy.id];
          return next;
        });
        setPopupMessage({
          title: 'Updated',
          text: 'Your permanent job vacancy has been updated.',
        });
      } else {
        await addDoc(collection(db, 'marketListings'), {
          ...payload,
          createdAt: now,
        });
        setPopupMessage({
          title: 'Posted',
          text: 'Your permanent job vacancy is now live for users to apply.',
        });
      }
      closeFormModal();
    } catch (err: any) {
      setFormError(err?.message || 'Could not save vacancy.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteVacancy = async (vacancy: VacancyListing) => {
    setDeletingId(vacancy.id);
    try {
      await deleteDoc(doc(db, 'marketListings', vacancy.id));
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenApply = (vacancy: VacancyListing) => {
    setApplyingVacancy(vacancy);
    setApplyName(defaults.companyName || user.displayName || '');
    setApplyPhone(defaults.phone || '');
    setApplyEmail(defaults.email || user.email || '');
    setApplyMessage('');
    setApplyError(null);
  };

  const handleSubmitApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingVacancy) return;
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
      const now = new Date().toISOString();
      await addDoc(collection(db, 'marketRequests'), {
        type: 'vacancy_application',
        gigId: applyingVacancy.id,
        gigTitle: applyingVacancy.title,
        posterName: applyingVacancy.companyName,
        ownerId: applyingVacancy.userId,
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
      const title = applyingVacancy.title;
      setApplyingVacancy(null);
      setPopupMessage({
        title: 'Applied',
        text: `Your application for "${title}" was sent for review.`,
      });
    } catch (err: any) {
      setApplyError(err?.message || 'Could not send application.');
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
      await setDoc(
        doc(db, 'marketRequests', req.id),
        {
          status,
          ownerDismissed: true,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      setPopupMessage({
        title: status === 'approved' ? 'Approved' : 'Rejected',
        text:
          status === 'approved'
            ? `${req.applicantName}'s application was approved.`
            : `${req.applicantName}'s application was rejected.`,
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
            <span>Loading vacancies…</span>
          </div>
        </div>
      ) : filteredVacancies.length === 0 ? (
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-white/95 p-7 text-center shadow-md backdrop-blur-md">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
            <ClipboardList className="h-6 w-6" strokeWidth={2} />
          </div>
          <h2 className="font-display mt-3 text-base font-bold text-slate-900">
            {searchQuery.trim()
              ? 'No matching permanent vacancies'
              : selectedCategory !== 'All'
                ? `No permanent ${selectedCategory} vacancies yet`
                : 'No permanent vacancies yet'}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            {searchQuery.trim()
              ? 'Try a different search term or clear the search bar.'
              : selectedCategory !== 'All'
                ? canCreate
                  ? `Be the first to post a permanent ${selectedCategory} vacancy, or view all trades.`
                  : `No permanent ${selectedCategory} vacancies yet.`
                : canCreate
                  ? 'Use the + icon inside the search bar to post a permanent job vacancy.'
                  : 'Browse permanent vacancies and apply when you see a good fit.'}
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
                  <span>Add permanent vacancy</span>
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
          {filteredVacancies.map((vacancy) => {
            const isOwner = vacancy.userId === user.uid;
            const isOnline = Boolean(vacancy.userId && onlineUsers[vacancy.userId]);
            const isExpanded = Boolean(expandedIds[vacancy.id]);
            const metaParts = ['Permanent', vacancy.companyName, vacancy.category, vacancy.location].filter(Boolean);
            const safeWebsite = normalizeSafeWebsiteHref(vacancy.website);
            const vacancyRequests = requests.filter((r) => r.gigId === vacancy.id);
            const myRequest = vacancyRequests.find((r) => r.buyerId === user.uid) || null;

            return (
              <article
                key={vacancy.id}
                className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white/95 p-3.5 shadow-sm backdrop-blur-md transition hover:shadow-md"
              >
                <div className="flex min-w-0 items-start justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <div className="relative h-10 w-10 shrink-0">
                      {vacancy.logoUrl && !brokenLogoIds[vacancy.id] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setFullScreenLogo({
                              url: vacancy.logoUrl!,
                              title: vacancy.companyName || vacancy.title,
                            })
                          }
                          aria-label={`View ${vacancy.companyName || vacancy.title} logo full screen`}
                          title="View protected logo"
                          className="h-10 w-10 overflow-hidden rounded-lg bg-slate-100 transition hover:opacity-90 active:scale-95"
                        >
                          <ProtectedImage
                            src={vacancy.logoUrl}
                            alt={vacancy.companyName || vacancy.title}
                            onError={() =>
                              setBrokenLogoIds((prev) => ({ ...prev, [vacancy.id]: true }))
                            }
                          />
                        </button>
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-emerald-700">
                          <ClipboardList className="h-4 w-4" strokeWidth={2} />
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
                        {vacancy.title}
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
                        onClick={() => handleOpenEdit(vacancy)}
                        aria-label={`Edit ${vacancy.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === vacancy.id}
                        onClick={() => void handleDeleteVacancy(vacancy)}
                        aria-label={`Delete ${vacancy.title}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        {deletingId === vacancy.id ? (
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
                    {formatCurrencyText(vacancy.salary, userCurrency, vacancy.currencyCode) || '\u00A0'}
                  </p>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [vacancy.id]: !prev[vacancy.id],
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
                  <div className="mt-3 min-w-0 border-t border-slate-100 pt-3">
                    <p className="whitespace-pre-line break-words text-xs leading-relaxed text-slate-700">
                      {maskSensitivePrivateText(vacancy.description)}
                    </p>

                    <div className="mt-3 min-w-0 space-y-2 border-t border-slate-100 pt-3 text-xs">
                      <p className="font-semibold text-slate-900">Contact</p>
                      {vacancy.phone && (
                        <a
                          href={`tel:${vacancy.phone.replace(/[^\d+]/g, '')}`}
                          className="flex min-w-0 items-start gap-2 tabular-nums text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words">{vacancy.phone}</span>
                        </a>
                      )}
                      {vacancy.email && (
                        <a
                          href={`mailto:${vacancy.email}`}
                          className="flex min-w-0 items-start gap-2 text-slate-700 hover:text-emerald-700 hover:underline"
                        >
                          <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-all">{vacancy.email}</span>
                        </a>
                      )}
                      {vacancy.hours && (
                        <p className="flex min-w-0 items-start gap-2 tabular-nums text-slate-600">
                          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="min-w-0 break-words">{vacancy.hours}</span>
                        </p>
                      )}
                      {vacancy.website && (
                        <div className="flex min-w-0 items-start gap-2">
                          <Globe className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {safeWebsite ? (
                            <a
                              href={safeWebsite}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-0 break-all text-emerald-700 hover:underline"
                            >
                              {vacancy.website.replace(/^https?:\/\//i, '')}
                            </a>
                          ) : (
                            <span className="min-w-0 break-all text-slate-600">{vacancy.website}</span>
                          )}
                        </div>
                      )}
                    </div>

                    {!isOwner && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        {!myRequest ? (
                          <button
                            type="button"
                            onClick={() => handleOpenApply(vacancy)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-95"
                          >
                            <Send className="h-3.5 w-3.5" />
                            <span>Apply</span>
                          </button>
                        ) : (
                          <>
                            <span
                              className={`text-xs font-semibold ${
                                myRequest.status === 'approved'
                                  ? 'text-emerald-700'
                                  : myRequest.status === 'rejected'
                                    ? 'text-red-600'
                                    : 'text-slate-600'
                              }`}
                            >
                              {myRequest.status === 'approved'
                                ? 'Application approved'
                                : myRequest.status === 'rejected'
                                  ? 'Application rejected'
                                  : 'Application pending'}
                            </span>
                            {myRequest.status === 'pending' && (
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
                            )}
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              listingId: vacancy.id,
                              listingType: 'vacancy',
                              listingTitle: vacancy.title,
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
                          Applications ({vacancyRequests.length})
                        </p>
                        {vacancyRequests.length === 0 ? (
                          <p className="mt-1 text-[11px] text-slate-400">
                            No applications yet.
                          </p>
                        ) : (
                          <ul className="mt-2 space-y-2.5">
                            {vacancyRequests.map((req) => (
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
                                {req.status === 'pending' && (
                                  <div className="mt-2 flex items-center gap-1.5">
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
                                  </div>
                                )}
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
      )}

      {/* Create / Edit Permanent Vacancy Modal */}
      {((createModalOpen && canCreate) || editingVacancy !== null) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="vacancy-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3">
              <h2 id="vacancy-modal-title" className="font-display min-w-0 flex-1 break-words text-sm font-bold text-slate-900">
                {editingVacancy ? 'Edit permanent vacancy' : 'Add permanent vacancy'}
              </h2>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="submit"
                  form="vacancy-listing-form"
                  disabled={saving || uploadingLogo}
                  aria-label={editingVacancy ? 'Save vacancy' : 'Post vacancy'}
                  title={editingVacancy ? 'Save' : 'Post'}
                  className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : editingVacancy ? (
                    <Save className="h-3.5 w-3.5" strokeWidth={2.3} />
                  ) : (
                    <Send className="h-3.5 w-3.5" strokeWidth={2.3} />
                  )}
                  <span>{editingVacancy ? 'Save' : 'Post'}</span>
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
              id="vacancy-listing-form"
              onSubmit={(e) => void handleSubmitVacancy(e)}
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
                      alt="Company logo preview"
                      referrerPolicy="no-referrer"
                      onError={() => setFormLogoBroken(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-emerald-700">
                      <ClipboardList className="h-6 w-6" strokeWidth={2} />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900">Company picture logo</p>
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
                  Job title * (Permanent)
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Full-Time Maintenance Technician"
                  className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Company / employer
                  </label>
                  <input
                    type="text"
                    value={form.companyName}
                    onChange={(e) => setForm((prev) => ({ ...prev, companyName: e.target.value }))}
                    placeholder="e.g. Harborview Group"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
                <div className="min-w-0">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Trade / category
                  </label>
                  <input
                    type="text"
                    list="vacancy-trade-types"
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                    placeholder="Choose or type a trade"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                  <datalist id="vacancy-trade-types">
                    {VACANCY_TRADE_OPTIONS.map((type) => (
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
                    Salary / package
                  </label>
                  <input
                    type="text"
                    value={form.salary}
                    onChange={(e) => setForm((prev) => ({ ...prev, salary: e.target.value }))}
                    placeholder={`e.g. ${userCurrency.sampleSalary}`}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm tabular-nums text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Job description *
                </label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Describe duties, requirements, and benefits for this permanent role."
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
                      placeholder="+27 21 555 0142"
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
                      placeholder="hr@company.com"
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
                    placeholder="company.com"
                    className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply to Permanent Vacancy Modal */}
      {applyingVacancy && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-vacancy-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
        >
          <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3">
              <div className="min-w-0 flex-1">
                <h2 id="apply-vacancy-title" className="font-display break-words text-sm font-bold text-slate-900">
                  Apply for vacancy
                </h2>
                <p className="break-words text-[11px] leading-snug text-slate-500">{applyingVacancy.title}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="submit"
                  form="apply-vacancy-form"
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
                  onClick={() => setApplyingVacancy(null)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form
              id="apply-vacancy-form"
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
                  placeholder="Share your experience and availability for this permanent role."
                  className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>
            </form>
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

      {/* Full-Screen Protected Logo Viewer */}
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
