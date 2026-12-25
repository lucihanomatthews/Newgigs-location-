import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Gift,
  Home,
  ImagePlus,
  Inbox,
  Laptop,
  Loader2,
  LogOut,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shirt,
  SlidersHorizontal,
  Sofa,
  Store,
  Tag,
  Trash2,
  User,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import marketplaceBanner from './assets/images/newgigs_marketplace_banner_1798102210728.jpg';
import { LocationAutocomplete } from './components/LocationAutocomplete';
import { SuccessPopup } from './components/SuccessPopup';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import {
  CompanyPageDetailModal,
  CompanyPageFormModal,
  CompanyPagesView,
  normalizeCompanyPageRecord,
  type CompanyPage,
  type CompanyPageFormPayload,
} from './components/CompanyPagesView';
import {
  VacanciesView,
  VacancyDetailModal,
  VacancyFormModal,
  formatVacancySalary,
  normalizeVacancyRecord,
  type JobVacancy,
  type VacancyFormPayload,
} from './components/VacanciesView';
import {
  AddServiceModal,
  ServiceDetailModal,
  ServicesView,
  ServiceThumbnail,
  type AddServicePayload,
} from './components/ServicesView';
import {
  WORK_TRADES,
  getWorkTradeIcon,
  matchesWorkTradeQuery,
  normalizeServiceRecord,
  type CompanyService,
  type HireRequestItem,
} from './lib/workTrades';
import {
  SUPPORTED_CURRENCIES,
  buildCurrencyInfo,
  detectUserCurrency,
  formatMoney,
  formatServiceRate,
  saveCurrencyOverride,
  type CurrencyInfo,
} from './lib/currency';
import {
  checkSupabaseConnection,
  ensureSupabaseClient,
  supabaseHost,
  uploadDocumentToStorage,
} from './lib/supabase';
import {
  addDoc,
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
  onAuthStateChanged,
  onSnapshot,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  updateDoc,
  type AppAuthUser,
} from './lib/supabaseData';

interface MarketplaceListing {
  id: string;
  userId?: string;
  title: string;
  price?: number | string;
  priceOrReward?: string;
  currencyCode?: string;
  category?: string;
  condition?: string;
  location?: string;
  description?: string;
  images?: string[];
  providerName?: string;
  contact?: string;
  status?: 'available' | 'sold';
  createdAt?: string;
  updatedAt?: string;
}

interface MarketplaceRequest {
  id: string;
  listingId: string;
  listingTitle: string;
  listingPrice?: string;
  listingImage?: string;
  ownerId: string;
  ownerName?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail?: string;
  message?: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
  updatedAt?: string;
}

type NavTab = 'browse' | 'services' | 'companies' | 'vacancies' | 'selling' | 'saved' | 'requests';
type SortOption = 'newest' | 'price_asc' | 'price_desc';
type ServiceSortOption = 'newest' | 'rate_asc' | 'rate_desc' | 'company_asc';
type RequestFilter = 'all' | 'items' | 'services';

const CATEGORIES = [
  { id: 'all', label: 'Browse all', icon: Store },
  { id: 'Vehicles', label: 'Vehicles', icon: Car },
  { id: 'Electronics', label: 'Electronics', icon: Laptop },
  { id: 'Home & Furniture', label: 'Home & Furniture', icon: Sofa },
  { id: 'Apparel', label: 'Apparel', icon: Shirt },
  { id: 'Property Rentals', label: 'Property Rentals', icon: Home },
  { id: 'Tools & Garden', label: 'Tools & Garden', icon: Wrench },
  { id: 'Services', label: 'Services & GiGs', icon: Briefcase },
  { id: 'Free Stuff', label: 'Free Stuff', icon: Gift },
] as const;

const CONDITIONS = ['New', 'Like New', 'Good', 'Fair'] as const;

const SAVED_STORAGE_KEY = 'newgigs_saved_listing_ids';
const SAVED_SERVICES_KEY = 'newgigs_saved_service_ids';

function parseNumericPrice(listing: MarketplaceListing): number {
  if (typeof listing.price === 'number' && Number.isFinite(listing.price)) return listing.price;
  const raw = String(listing.priceOrReward ?? listing.price ?? '').replace(/[^0-9.]/g, '');
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function formatListingPrice(listing: MarketplaceListing, currency: CurrencyInfo): string {
  const num = parseNumericPrice(listing);
  if (listing.category === 'Free Stuff' || (num === 0 && !listing.priceOrReward && !listing.price)) {
    return 'Free';
  }
  if (typeof listing.priceOrReward === 'string' && listing.priceOrReward.trim()) {
    const trimmed = listing.priceOrReward.trim();
    if (/^free$/i.test(trimmed)) return 'Free';
  }
  return num === 0 ? 'Free' : formatMoney(num, currency);
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return 'Recently listed';
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return 'Recently listed';
  const diffMin = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(time).toLocaleDateString();
}

function getCategoryIcon(category?: string) {
  const match = CATEGORIES.find((c) => c.id === category);
  return match ? match.icon : Tag;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function ListingThumbnail({
  src,
  alt,
  category,
  className = '',
}: {
  src?: string;
  alt: string;
  category?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const Icon = getCategoryIcon(category);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#e4e6eb] to-[#f0f2f5] text-[#65676b] ${className}`}
      >
        <Icon className="h-9 w-9 stroke-[1.5]" />
        <span className="max-w-[80%] truncate text-xs font-medium text-[#65676b]">
          {category || 'Marketplace item'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

export default function App() {
  // 5-second NewGiGs splash screen
  const [showSplash, setShowSplash] = useState(true);
  const [splashFading, setSplashFading] = useState(false);

  // Supabase connection & auth
  const [connStatus, setConnStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [connError, setConnError] = useState('');
  const [activeHost, setActiveHost] = useState(supabaseHost || '');
  const [user, setUser] = useState<AppAuthUser | null>(auth.currentUser);
  const [currency, setCurrency] = useState<CurrencyInfo>(() => detectUserCurrency());

  // Navigation & filter states
  const [activeTab, setActiveTab] = useState<NavTab>('browse');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Services by work trade filter states
  const [selectedTrade, setSelectedTrade] = useState<string>('all');
  const [tradeQuery, setTradeQuery] = useState('');
  const [serviceSortBy, setServiceSortBy] = useState<ServiceSortOption>('newest');
  const [requestsFilter, setRequestsFilter] = useState<RequestFilter>('all');

  // Live Supabase data
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [listingsError, setListingsError] = useState('');
  const [serviceDocs, setServiceDocs] = useState<CompanyService[]>([]);
  const [companyPages, setCompanyPages] = useState<CompanyPage[]>([]);
  const [companySearchQuery, setCompanySearchQuery] = useState('');
  const [vacancies, setVacancies] = useState<JobVacancy[]>([]);
  const [vacancySearchQuery, setVacancySearchQuery] = useState('');
  const [vacancyCompanyFilter, setVacancyCompanyFilter] = useState('all');
  const [vacancyEmploymentFilter, setVacancyEmploymentFilter] = useState('all');
  const [vacancyTradeFilter, setVacancyTradeFilter] = useState('all');
  const [loadingServices, setLoadingServices] = useState(true);
  const [servicesError, setServicesError] = useState('');
  const [requests, setRequests] = useState<MarketplaceRequest[]>([]);
  const [hireRequests, setHireRequests] = useState<HireRequestItem[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // Saved IDs (local UI preference)
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [savedServiceIds, setSavedServiceIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_SERVICES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Modals
  const [selectedListing, setSelectedListing] = useState<MarketplaceListing | null>(null);
  const [selectedService, setSelectedService] = useState<CompanyService | null>(null);
  const [selectedCompanyPage, setSelectedCompanyPage] = useState<CompanyPage | null>(null);
  const [selectedVacancy, setSelectedVacancy] = useState<JobVacancy | null>(null);
  const [editingListing, setEditingListing] = useState<MarketplaceListing | null>(null);
  const [editingService, setEditingService] = useState<CompanyService | null>(null);
  const [editingCompanyPage, setEditingCompanyPage] = useState<CompanyPage | null>(null);
  const [editingVacancy, setEditingVacancy] = useState<JobVacancy | null>(null);
  const [prefillVacancyCompany, setPrefillVacancyCompany] = useState<CompanyPage | null>(null);
  const [companyFormOpen, setCompanyFormOpen] = useState(false);
  const [savingCompanyPage, setSavingCompanyPage] = useState(false);
  const [vacancyFormOpen, setVacancyFormOpen] = useState(false);
  const [savingVacancy, setSavingVacancy] = useState(false);
  const [sendingVacancyApplication, setSendingVacancyApplication] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    type: 'listing' | 'service' | 'company page' | 'vacancy';
    title: string;
    listing?: MarketplaceListing;
    service?: CompanyService;
    page?: CompanyPage;
    vacancy?: JobVacancy;
  } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [addServiceOpen, setAddServiceOpen] = useState(false);
  const [publishingService, setPublishingService] = useState(false);
  const [sendingServiceRequest, setSendingServiceRequest] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [successPopup, setSuccessPopup] = useState<{
    heading: string;
    subtitle: string;
    title: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Auth form state
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create listing form state (up to 4 images)
  const [newTitle, setNewTitle] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newCategory, setNewCategory] = useState<string>('Electronics');
  const [newCondition, setNewCondition] = useState<string>('Like New');
  const [newLocation, setNewLocation] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newImages, setNewImages] = useState<Array<{ id: string; file: File | null; preview: string }>>([]);
  const [publishing, setPublishing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Top bar 3-dot menu state
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const topMenuRef = useRef<HTMLDivElement | null>(null);

  // Listing detail gallery & inquiry message state
  const [activeListingImageIdx, setActiveListingImageIdx] = useState(0);
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [sendingInquiry, setSendingInquiry] = useState(false);

  useEffect(() => {
    setActiveListingImageIdx(0);
  }, [selectedListing?.id]);

  useEffect(() => {
    if (!topMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (topMenuRef.current && !topMenuRef.current.contains(e.target as Node)) {
        setTopMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTopMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [topMenuOpen]);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3600);
  }, []);

  // Show NewGiGs brand splash for exactly 5 seconds
  useEffect(() => {
    const fadeTimer = window.setTimeout(() => {
      setSplashFading(true);
    }, 4600);
    const hideTimer = window.setTimeout(() => {
      setShowSplash(false);
    }, 5000);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  const verifyConnection = useCallback(async () => {
    setConnStatus('checking');
    setConnError('');
    await ensureSupabaseClient();
    setActiveHost(supabaseHost || '');
    const res = await checkSupabaseConnection();
    if (res.connected) {
      setConnStatus('connected');
    } else {
      setConnStatus('error');
      setConnError(res.error || 'Unable to reach Supabase backend.');
    }
  }, []);

  useEffect(() => {
    void verifyConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    return () => unsub();
  }, [verifyConnection]);

  // Persist saved listing & service IDs
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {}
  }, [savedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_SERVICES_KEY, JSON.stringify(savedServiceIds));
    } catch {}
  }, [savedServiceIds]);

  const loadListings = useCallback(async () => {
    setLoadingListings(true);
    setListingsError('');
    try {
      const snap = await getDocs(collection(db, 'marketListings'));
      const mapped = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() || {}) }) as MarketplaceListing)
        .filter((item) => Boolean(item.title));
      setListings(mapped);
    } catch (err: any) {
      setListingsError(err?.message || 'Could not load listings from Supabase.');
    } finally {
      setLoadingListings(false);
    }
  }, []);

  useEffect(() => {
    void loadListings();
    const unsub = onSnapshot(collection(db, 'marketListings'), (snap) => {
      const mapped = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() || {}) }) as MarketplaceListing)
        .filter((item) => Boolean(item.title));
      setListings(mapped);
      setLoadingListings(false);
    });
    return () => unsub();
  }, [loadListings]);

  const applyServicesSnapshot = useCallback(
    (docs: Array<{ id: string; data: () => Record<string, any> | undefined }>) => {
      const nextServices: CompanyService[] = [];
      const nextPages: CompanyPage[] = [];
      const nextVacancies: JobVacancy[] = [];
      docs.forEach((d) => {
        const raw = d.data() || {};
        if (raw.recordType === 'company_page') {
          const page = normalizeCompanyPageRecord(d.id, raw);
          if (page) nextPages.push(page);
        } else if (raw.recordType === 'vacancy') {
          const vac = normalizeVacancyRecord(d.id, raw);
          if (vac) nextVacancies.push(vac);
        } else {
          const svc = normalizeServiceRecord(d.id, raw, 'services');
          if (svc) nextServices.push(svc);
        }
      });
      nextPages.sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
      nextVacancies.sort((a, b) =>
        (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
      setServiceDocs(nextServices);
      setCompanyPages(nextPages);
      setVacancies(nextVacancies);
    },
    []
  );

  const loadServices = useCallback(async () => {
    setLoadingServices(true);
    setServicesError('');
    try {
      const snap = await getDocs(collection(db, 'services'));
      applyServicesSnapshot(snap.docs);
    } catch (err: any) {
      setServicesError(err?.message || 'Could not load company services from Supabase.');
    } finally {
      setLoadingServices(false);
    }
  }, [applyServicesSnapshot]);

  useEffect(() => {
    void loadServices();
    const unsub = onSnapshot(collection(db, 'services'), (snap) => {
      applyServicesSnapshot(snap.docs);
      setLoadingServices(false);
    });
    return () => unsub();
  }, [loadServices, applyServicesSnapshot]);

  const loadRequests = useCallback(async () => {
    if (!user) {
      setRequests([]);
      setHireRequests([]);
      return;
    }
    setLoadingRequests(true);
    try {
      const [marketSnap, hireSnap] = await Promise.all([
        getDocs(collection(db, 'marketRequests')),
        getDocs(collection(db, 'hireRequests')),
      ]);
      const mappedMarket = marketSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() || {}) }) as MarketplaceRequest)
        .filter((r) => r.ownerId === user.uid || r.buyerId === user.uid)
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      const mappedHire = hireSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() || {}) }) as HireRequestItem)
        .filter((r) => r.serviceProviderId === user.uid || r.clientId === user.uid)
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setRequests(mappedMarket);
      setHireRequests(mappedHire);
    } catch {} finally {
      setLoadingRequests(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setRequests([]);
      setHireRequests([]);
      return;
    }
    void loadRequests();
    const unsubMarket = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const mapped = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() || {}) }) as MarketplaceRequest)
        .filter((r) => r.ownerId === user.uid || r.buyerId === user.uid)
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setRequests(mapped);
    });
    const unsubHire = onSnapshot(collection(db, 'hireRequests'), (snap) => {
      const mapped = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() || {}) }) as HireRequestItem)
        .filter((r) => r.serviceProviderId === user.uid || r.clientId === user.uid)
        .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
      setHireRequests(mapped);
    });
    return () => {
      unsubMarket();
      unsubHire();
    };
  }, [user, loadRequests]);

  const toggleSave = (id: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
      showToast('ok', exists ? 'Removed from saved items.' : 'Saved to your list.');
      return next;
    });
  };

  const toggleSaveService = (svc: CompanyService) => {
    const key = `${svc.source}:${svc.id}`;
    setSavedServiceIds((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((x) => x !== key) : [key, ...prev];
      showToast('ok', exists ? 'Removed from saved services.' : 'Service saved.');
      return next;
    });
  };

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const loc = locationFilter.trim().toLowerCase();
    const min = minPrice.trim() === '' ? null : Number(minPrice);
    const max = maxPrice.trim() === '' ? null : Number(maxPrice);

    let list = [...listings];

    if (activeTab === 'selling') {
      list = user ? list.filter((item) => item.userId === user.uid) : [];
    } else if (activeTab === 'saved') {
      list = list.filter((item) => savedIds.includes(item.id));
    }

    if (selectedCategory !== 'all') {
      list = list.filter((item) => item.category === selectedCategory);
    }

    if (q) {
      list = list.filter(
        (item) =>
          item.title?.toLowerCase().includes(q) ||
          item.description?.toLowerCase().includes(q) ||
          item.category?.toLowerCase().includes(q) ||
          item.location?.toLowerCase().includes(q) ||
          item.providerName?.toLowerCase().includes(q)
      );
    }

    if (loc) {
      list = list.filter((item) => item.location?.toLowerCase().includes(loc));
    }

    if (min !== null && Number.isFinite(min)) {
      list = list.filter((item) => parseNumericPrice(item) >= min);
    }

    if (max !== null && Number.isFinite(max)) {
      list = list.filter((item) => parseNumericPrice(item) <= max);
    }

    list.sort((a, b) => {
      if (sortBy === 'price_asc') return parseNumericPrice(a) - parseNumericPrice(b);
      if (sortBy === 'price_desc') return parseNumericPrice(b) - parseNumericPrice(a);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    return list;
  }, [listings, activeTab, user, savedIds, selectedCategory, searchQuery, locationFilter, minPrice, maxPrice, sortBy]);

  const listingCategoryCounts = useMemo(() => {
    const scope =
      activeTab === 'selling'
        ? user
          ? listings.filter((item) => item.userId === user.uid)
          : []
        : activeTab === 'saved'
          ? listings.filter((item) => savedIds.includes(item.id))
          : listings;
    const counts = new Map<string, number>();
    scope.forEach((item) => {
      const cat = item.category || 'General';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    });
    return { total: scope.length, counts };
  }, [listings, activeTab, user, savedIds]);

  const listingSellerCount = useMemo(() => {
    const sellers = new Set(
      filteredListings.map((item) => (item.providerName || item.userId || 'local').trim().toLowerCase())
    );
    return sellers.size;
  }, [filteredListings]);

  // Combine Supabase `services` rows and `marketListings` tagged as Services
  const allCompanyServices = useMemo(() => {
    const marketServices = listings
      .filter((item) => item.category === 'Services')
      .map((item) => normalizeServiceRecord(item.id, item as Record<string, any>, 'marketListings'))
      .filter((item): item is CompanyService => Boolean(item));
    return [...serviceDocs, ...marketServices];
  }, [serviceDocs, listings]);

  const availableTrades = useMemo(() => {
    const counts = new Map<string, number>();
    WORK_TRADES.forEach((t) => counts.set(t.id, 0));

    allCompanyServices.forEach((svc) => {
      const standard = WORK_TRADES.find(
        (t) => t.id.toLowerCase() === svc.trade.toLowerCase() || t.label.toLowerCase() === svc.trade.toLowerCase()
      );
      const key = standard ? standard.id : svc.trade;
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    const list: Array<{ id: string; label: string; count: number }> = [];
    counts.forEach((count, key) => {
      const standard = WORK_TRADES.find((t) => t.id === key);
      list.push({ id: key, label: standard ? standard.label : key, count });
    });

    // Show trades with live services first, keeping standard trade order within each group
    return list.sort((a, b) => {
      if (a.count > 0 && b.count === 0) return -1;
      if (a.count === 0 && b.count > 0) return 1;
      return b.count - a.count;
    });
  }, [allCompanyServices]);

  const filteredServices = useMemo(() => {
    const loc = locationFilter.trim().toLowerCase();
    const min = minPrice.trim() === '' ? null : Number(minPrice);
    const max = maxPrice.trim() === '' ? null : Number(maxPrice);

    let list = [...allCompanyServices];

    if (selectedTrade !== 'all') {
      list = list.filter((svc) => svc.trade.toLowerCase() === selectedTrade.toLowerCase());
    }

    if (tradeQuery.trim()) {
      list = list.filter((svc) => matchesWorkTradeQuery(svc, tradeQuery));
    }

    if (loc) {
      list = list.filter(
        (svc) =>
          svc.location.toLowerCase().includes(loc) ||
          (svc.serviceArea || '').toLowerCase().includes(loc)
      );
    }

    if (min !== null && Number.isFinite(min)) {
      list = list.filter((svc) => svc.rateAmount >= min);
    }

    if (max !== null && Number.isFinite(max)) {
      list = list.filter((svc) => svc.rateAmount <= max);
    }

    list.sort((a, b) => {
      if (serviceSortBy === 'rate_asc') return a.rateAmount - b.rateAmount;
      if (serviceSortBy === 'rate_desc') return b.rateAmount - a.rateAmount;
      if (serviceSortBy === 'company_asc') return a.companyName.localeCompare(b.companyName);
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });

    return list;
  }, [allCompanyServices, selectedTrade, tradeQuery, locationFilter, minPrice, maxPrice, serviceSortBy]);

  const browseTradeMatchCount = useMemo(() => {
    const q = searchQuery.trim();
    if (!q || activeTab !== 'browse') return 0;
    return allCompanyServices.filter((svc) => matchesWorkTradeQuery(svc, q)).length;
  }, [allCompanyServices, searchQuery, activeTab]);

  const savedCompanyServices = useMemo(() => {
    return allCompanyServices.filter((svc) => savedServiceIds.includes(`${svc.source}:${svc.id}`));
  }, [allCompanyServices, savedServiceIds]);

  const knownLocations = useMemo(() => {
    const out: string[] = [];
    listings.forEach((l) => {
      if (l.location) out.push(l.location);
    });
    allCompanyServices.forEach((s) => {
      if (s.location) out.push(s.location);
      if (s.serviceArea) out.push(s.serviceArea);
    });
    companyPages.forEach((p) => {
      if (p.location) out.push(p.location);
    });
    vacancies.forEach((v) => {
      if (v.location) out.push(v.location);
    });
    return out;
  }, [listings, allCompanyServices, companyPages, vacancies]);

  const MAX_LISTING_IMAGES = 4;

  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (picked.length === 0) return;

    const remaining = MAX_LISTING_IMAGES - newImages.length;
    if (remaining <= 0) {
      showToast('err', `You can upload up to ${MAX_LISTING_IMAGES} images per listing.`);
      return;
    }

    const imageFiles = picked.filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      showToast('err', 'Please select image files.');
      return;
    }

    if (imageFiles.length > remaining) {
      showToast('err', `Only the first ${remaining} ${remaining === 1 ? 'image was' : 'images were'} added (maximum ${MAX_LISTING_IMAGES}).`);
    }

    const slice = imageFiles.slice(0, remaining);
    try {
      const additions = await Promise.all(
        slice.map(async (file, idx) => ({
          id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          preview: await readFileAsDataUrl(file),
        }))
      );
      setNewImages((prev) => [...prev, ...additions].slice(0, MAX_LISTING_IMAGES));
    } catch {
      showToast('err', 'Unable to preview one or more selected images.');
    }
  };

  const handleRemoveListingImage = (imageId: string) => {
    setNewImages((prev) => prev.filter((item) => item.id !== imageId));
  };

  const resetCreateForm = () => {
    setEditingListing(null);
    setNewTitle('');
    setNewPrice('');
    setNewCategory('Electronics');
    setNewCondition('Like New');
    setNewLocation('');
    setNewDescription('');
    setNewImages([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleOpenCreate = () => {
    if (!user) {
      setAuthMessage({ type: 'err', text: 'Sign in to publish a listing on NewGiGs.' });
      setAccountOpen(true);
      return;
    }
    resetCreateForm();
    setCreateOpen(true);
  };

  const handleOpenEditListing = (listing: MarketplaceListing) => {
    if (!user) {
      setAccountOpen(true);
      return;
    }
    setSelectedListing(null);
    setEditingListing(listing);
    setNewTitle(listing.title || '');
    const numeric = parseNumericPrice(listing);
    setNewPrice(listing.category === 'Free Stuff' || numeric === 0 ? '' : String(numeric));
    setNewCategory(listing.category || 'Electronics');
    setNewCondition(listing.condition || 'Like New');
    setNewLocation(
      listing.location && !/^local pickup$/i.test(listing.location) ? listing.location : ''
    );
    setNewDescription(listing.description || '');
    setNewImages(
      (listing.images || []).slice(0, MAX_LISTING_IMAGES).map((url, idx) => ({
        id: `existing-${idx}-${url.slice(-12)}`,
        file: null,
        preview: url,
      }))
    );
    if (fileInputRef.current) fileInputRef.current.value = '';
    setCreateOpen(true);
  };

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setAccountOpen(true);
      return;
    }
    if (!newTitle.trim()) {
      showToast('err', 'Please enter a listing title.');
      return;
    }

    setPublishing(true);
    try {
      const imageUrls: string[] = [];
      for (const item of newImages.slice(0, MAX_LISTING_IMAGES)) {
        if (item.file && item.preview) {
          const uploadedUrl = await uploadDocumentToStorage(
            user.uid,
            'market-images',
            item.preview,
            item.file.name,
            item.file.type
          );
          imageUrls.push(uploadedUrl);
        } else if (item.preview) {
          imageUrls.push(item.preview);
        }
      }

      const parsedPrice = newCategory === 'Free Stuff' ? 0 : Math.max(0, Number(newPrice) || 0);
      const nowIso = new Date().toISOString();
      const listingFields = {
        title: newTitle.trim(),
        price: parsedPrice,
        priceOrReward: parsedPrice === 0 ? 'Free' : formatMoney(parsedPrice, currency),
        currencyCode: currency.code,
        category: newCategory,
        condition: newCondition,
        location: newLocation.trim() || 'Local pickup',
        description: newDescription.trim(),
        images: imageUrls,
        updatedAt: nowIso,
      };

      if (editingListing) {
        await updateDoc(doc(db, 'marketListings', editingListing.id), listingFields);
        const updatedRecord: MarketplaceListing = { ...editingListing, ...listingFields };
        setListings((prev) =>
          prev.map((item) => (item.id === editingListing.id ? updatedRecord : item))
        );
        resetCreateForm();
        setCreateOpen(false);
        showToast('ok', 'Listing updated.');
        await loadListings();
      } else {
        const newPayload = {
          ...listingFields,
          userId: user.uid,
          providerName: user.displayName || user.email?.split('@')[0] || 'Seller',
          contact: user.email || '',
          status: 'available' as const,
          createdAt: nowIso,
        };
        const createdRef = await addDoc(collection(db, 'marketListings'), newPayload);
        const createdRecord: MarketplaceListing = { id: createdRef.id, ...newPayload };

        resetCreateForm();
        setCreateOpen(false);
        setActiveTab('browse');
        setSelectedCategory('all');
        setSuccessPopup({
          heading: 'Congratulations!',
          subtitle: 'Your listing is now live on NewGiGs:',
          title: createdRecord.title,
          actionLabel: 'View listing',
          onAction: () => {
            setSuccessPopup(null);
            setSelectedListing(createdRecord);
            setInquiryMessage('');
          },
        });
        await loadListings();
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Could not save listing.');
    } finally {
      setPublishing(false);
    }
  };

  const requestDeleteListing = (listing: MarketplaceListing) => {
    setPendingDelete({
      type: 'listing',
      title: listing.title || 'Untitled listing',
      listing,
    });
  };

  const handleDeleteListing = async (listing: MarketplaceListing) => {
    await deleteDoc(doc(db, 'marketListings', listing.id));
    setSelectedListing((curr) => (curr?.id === listing.id ? null : curr));
    setListings((prev) => prev.filter((item) => item.id !== listing.id));
    showToast('ok', 'Listing deleted.');
  };

  const handleToggleListingStatus = async (listing: MarketplaceListing) => {
    const nextStatus = listing.status === 'sold' ? 'available' : 'sold';
    try {
      await updateDoc(doc(db, 'marketListings', listing.id), {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      setSelectedListing((curr) => (curr?.id === listing.id ? { ...curr, status: nextStatus } : curr));
      setListings((prev) => prev.map((item) => (item.id === listing.id ? { ...item, status: nextStatus } : item)));
      showToast('ok', nextStatus === 'sold' ? 'Marked as sold.' : 'Marked as available.');
    } catch (err: any) {
      showToast('err', err?.message || 'Could not update listing status.');
    }
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListing) return;
    if (!user) {
      setSelectedListing(null);
      setAuthMessage({ type: 'err', text: 'Sign in to message a seller or request an item.' });
      setAccountOpen(true);
      return;
    }
    if (!inquiryMessage.trim()) {
      showToast('err', 'Write a short message to the seller.');
      return;
    }

    setSendingInquiry(true);
    try {
      const nowIso = new Date().toISOString();
      await addDoc(collection(db, 'marketRequests'), {
        listingId: selectedListing.id,
        listingTitle: selectedListing.title,
        listingPrice: formatListingPrice(selectedListing, currency),
        listingImage: selectedListing.images?.[0] || '',
        ownerId: selectedListing.userId || '',
        ownerName: selectedListing.providerName || 'Seller',
        buyerId: user.uid,
        buyerName: user.displayName || user.email?.split('@')[0] || 'Buyer',
        buyerEmail: user.email || '',
        message: inquiryMessage.trim(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setInquiryMessage('');
      showToast('ok', 'Request sent to the seller.');
      await loadRequests();
    } catch (err: any) {
      showToast('err', err?.message || 'Could not send request.');
    } finally {
      setSendingInquiry(false);
    }
  };

  const handleRespondRequest = async (reqItem: MarketplaceRequest, decision: 'accepted' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'marketRequests', reqItem.id), {
        status: decision,
        updatedAt: new Date().toISOString(),
      });
      setRequests((prev) =>
        prev.map((r) => (r.id === reqItem.id ? { ...r, status: decision } : r))
      );
      showToast('ok', decision === 'accepted' ? 'Request accepted.' : 'Request declined.');
    } catch (err: any) {
      showToast('err', err?.message || 'Could not update request.');
    }
  };

  const handleOpenAddService = () => {
    if (!user) {
      setAuthMessage({ type: 'err', text: 'Sign in to add your company service on NewGiGs.' });
      setAccountOpen(true);
      return;
    }
    setEditingService(null);
    setAddServiceOpen(true);
  };

  const handleOpenEditService = (svc: CompanyService) => {
    if (!user) {
      setAccountOpen(true);
      return;
    }
    setSelectedService(null);
    setEditingService(svc);
    setAddServiceOpen(true);
  };

  const handlePublishService = async (payload: AddServicePayload) => {
    if (!user) {
      setAddServiceOpen(false);
      setAccountOpen(true);
      return;
    }
    setPublishingService(true);
    try {
      let imageUrls: string[] = editingService?.images ? [...editingService.images] : [];
      if (payload.imageFile && payload.imagePreview) {
        const uploadedUrl = await uploadDocumentToStorage(
          user.uid,
          'market-images',
          payload.imagePreview,
          payload.imageFile.name,
          payload.imageFile.type
        );
        imageUrls = [uploadedUrl];
      }

      const nowIso = new Date().toISOString();
      const rateUnitClean = payload.rateUnit === 'quote' ? '' : payload.rateUnit;
      const rateDisplay =
        payload.rateUnit === 'quote' || payload.rateAmount <= 0
          ? 'Quote'
          : `${formatMoney(payload.rateAmount, currency)}${rateUnitClean}`;

      const serviceFields = {
        companyName: payload.companyName,
        title: payload.title,
        trade: payload.trade,
        workTrade: payload.trade,
        category: payload.trade,
        rate: payload.rateAmount,
        rateUnit: rateUnitClean,
        rateDisplay,
        currencyCode: currency.code,
        location: payload.location,
        serviceArea: payload.location,
        phone: payload.phone,
        email: payload.email || user.email || '',
        contact: payload.email || payload.phone || user.email || '',
        description: payload.description,
        images: imageUrls,
        updatedAt: nowIso,
      };

      if (editingService) {
        const colName = editingService.source === 'services' ? 'services' : 'marketListings';
        await updateDoc(doc(db, colName, editingService.id), {
          ...serviceFields,
          ...(editingService.source === 'marketListings'
            ? { category: 'Services', subCategory: payload.trade, price: payload.rateAmount }
            : {}),
        });
        setEditingService(null);
        setAddServiceOpen(false);
        showToast('ok', `${payload.companyName} updated.`);
        await Promise.all([loadServices(), loadListings()]);
      } else {
        const createdRef = await addDoc(collection(db, 'services'), {
          ...serviceFields,
          userId: user.uid,
          available: true,
          status: 'available',
          createdAt: nowIso,
        });
        const createdRecord = normalizeServiceRecord(
          createdRef.id,
          { ...serviceFields, userId: user.uid, available: true, status: 'available', createdAt: nowIso },
          'services'
        );

        setAddServiceOpen(false);
        setActiveTab('services');
        setSelectedTrade('all');
        setSuccessPopup({
          heading: 'Congratulations!',
          subtitle: `${payload.companyName} is now live under ${payload.trade}:`,
          title: payload.title,
          actionLabel: 'View service',
          onAction: createdRecord
            ? () => {
                setSuccessPopup(null);
                setSelectedService(createdRecord);
              }
            : undefined,
        });
        await loadServices();
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Could not save company service.');
    } finally {
      setPublishingService(false);
    }
  };

  const requestDeleteService = (svc: CompanyService) => {
    setPendingDelete({
      type: 'service',
      title: svc.title || svc.companyName,
      service: svc,
    });
  };

  const handleDeleteService = async (svc: CompanyService) => {
    const colName = svc.source === 'services' ? 'services' : 'marketListings';
    await deleteDoc(doc(db, colName, svc.id));
    setSelectedService((curr) => (curr?.id === svc.id && curr?.source === svc.source ? null : curr));
    if (svc.source === 'services') {
      setServiceDocs((prev) => prev.filter((item) => item.id !== svc.id));
    } else {
      setListings((prev) => prev.filter((item) => item.id !== svc.id));
    }
    showToast('ok', 'Service removed.');
  };

  const handleOpenCreateCompanyPage = () => {
    if (!user) {
      setAuthMessage({ type: 'err', text: 'Sign in to create your company page on NewGiGs.' });
      setAccountOpen(true);
      return;
    }
    setEditingCompanyPage(null);
    setCompanyFormOpen(true);
  };

  const handleOpenEditCompanyPage = (page: CompanyPage) => {
    if (!user) {
      setAccountOpen(true);
      return;
    }
    setSelectedCompanyPage(null);
    setEditingCompanyPage(page);
    setCompanyFormOpen(true);
  };

  const requestDeleteCompanyPage = (page: CompanyPage) => {
    setPendingDelete({
      type: 'company page',
      title: page.companyName,
      page,
    });
  };

  const handleDeleteCompanyPage = async (page: CompanyPage) => {
    await deleteDoc(doc(db, 'services', page.id));
    setSelectedCompanyPage((curr) => (curr?.id === page.id ? null : curr));
    setCompanyPages((prev) => prev.filter((item) => item.id !== page.id));
    showToast('ok', 'Company page deleted.');
  };

  const handleSaveCompanyPage = async (payload: CompanyPageFormPayload) => {
    if (!user) {
      setCompanyFormOpen(false);
      setAccountOpen(true);
      return;
    }
    setSavingCompanyPage(true);
    try {
      let coverImage = payload.coverPreview || '';
      if (payload.coverFile && payload.coverPreview) {
        coverImage = await uploadDocumentToStorage(
          user.uid,
          'market-images',
          payload.coverPreview,
          payload.coverFile.name,
          payload.coverFile.type
        );
      }

      let logoImage = payload.logoPreview || '';
      if (payload.logoFile && payload.logoPreview) {
        logoImage = await uploadDocumentToStorage(
          user.uid,
          'market-images',
          payload.logoPreview,
          payload.logoFile.name,
          payload.logoFile.type
        );
      }

      const nowIso = new Date().toISOString();
      const pageFields = {
        recordType: 'company_page',
        companyName: payload.companyName,
        title: payload.companyName,
        trade: payload.trade,
        tagline: payload.tagline,
        about: payload.about,
        description: payload.about,
        location: payload.location,
        hours: payload.hours,
        phone: payload.phone,
        email: payload.email,
        website: payload.website,
        coverImage: coverImage || undefined,
        logoImage: logoImage || undefined,
        updatedAt: nowIso,
      };

      if (editingCompanyPage) {
        await updateDoc(doc(db, 'services', editingCompanyPage.id), pageFields);
        const updatedPage: CompanyPage = {
          ...editingCompanyPage,
          ...pageFields,
        };
        setCompanyPages((prev) =>
          prev.map((item) => (item.id === editingCompanyPage.id ? updatedPage : item))
        );
        setSelectedCompanyPage((curr) =>
          curr?.id === editingCompanyPage.id ? updatedPage : curr
        );
        setEditingCompanyPage(null);
        setCompanyFormOpen(false);
        showToast('ok', 'Company page updated.');
      } else {
        const ref = await addDoc(collection(db, 'services'), {
          ...pageFields,
          userId: user.uid,
          createdAt: nowIso,
        });
        const createdPage: CompanyPage = {
          id: ref.id,
          userId: user.uid,
          companyName: payload.companyName,
          trade: payload.trade,
          tagline: payload.tagline,
          about: payload.about,
          location: payload.location,
          hours: payload.hours,
          phone: payload.phone,
          email: payload.email,
          website: payload.website,
          coverImage: coverImage || undefined,
          logoImage: logoImage || undefined,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setCompanyPages((prev) => [createdPage, ...prev.filter((p) => p.id !== ref.id)]);
        setCompanyFormOpen(false);
        setActiveTab('companies');
        setSuccessPopup({
          heading: 'Company page live!',
          subtitle: 'Customers can now view your backcover, company info, and contact details.',
          title: payload.companyName,
          actionLabel: 'View company page',
          onAction: () => {
            setSuccessPopup(null);
            setSelectedCompanyPage(createdPage);
          },
        });
        void loadServices();
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Could not save company page.');
    } finally {
      setSavingCompanyPage(false);
    }
  };

  const handleOpenPostVacancy = (fromCompany?: CompanyPage | null) => {
    if (!user) {
      setAuthMessage({ type: 'err', text: 'Sign in to post a job vacancy on NewGiGs.' });
      setAccountOpen(true);
      return;
    }
    setSelectedCompanyPage(null);
    setEditingVacancy(null);
    setPrefillVacancyCompany(fromCompany || null);
    setVacancyFormOpen(true);
  };

  const handleOpenEditVacancy = (vacancy: JobVacancy) => {
    if (!user) {
      setAccountOpen(true);
      return;
    }
    setSelectedVacancy(null);
    setPrefillVacancyCompany(null);
    setEditingVacancy(vacancy);
    setVacancyFormOpen(true);
  };

  const requestDeleteVacancy = (vacancy: JobVacancy) => {
    setPendingDelete({
      type: 'vacancy',
      title: `${vacancy.title} (${vacancy.companyName})`,
      vacancy,
    });
  };

  const handleDeleteVacancy = async (vacancy: JobVacancy) => {
    await deleteDoc(doc(db, 'services', vacancy.id));
    setSelectedVacancy((curr) => (curr?.id === vacancy.id ? null : curr));
    setVacancies((prev) => prev.filter((item) => item.id !== vacancy.id));
    showToast('ok', 'Vacancy deleted.');
  };

  const handleSaveVacancy = async (payload: VacancyFormPayload) => {
    if (!user) {
      setVacancyFormOpen(false);
      setAccountOpen(true);
      return;
    }
    setSavingVacancy(true);
    try {
      let image = payload.imagePreview || '';
      if (payload.imageFile && payload.imagePreview) {
        image = await uploadDocumentToStorage(
          user.uid,
          'market-images',
          payload.imagePreview,
          payload.imageFile.name,
          payload.imageFile.type
        );
      }

      const nowIso = new Date().toISOString();
      const salaryDisplay = formatVacancySalary(
        payload.salaryAmount,
        payload.salaryPeriod,
        currency
      );
      const vacancyFields = {
        recordType: 'vacancy',
        title: payload.title,
        jobTitle: payload.title,
        companyName: payload.companyName,
        trade: payload.trade,
        employmentType: payload.employmentType,
        salaryAmount: payload.salaryAmount,
        salary: payload.salaryAmount,
        salaryPeriod: payload.salaryPeriod,
        salaryDisplay,
        currencyCode: currency.code,
        location: payload.location,
        description: payload.description,
        requirements: payload.requirements,
        contactEmail: payload.contactEmail,
        contactPhone: payload.contactPhone,
        applyUrl: payload.applyUrl,
        deadline: payload.deadline,
        image: image || undefined,
        open: editingVacancy ? editingVacancy.open : true,
        status: editingVacancy ? (editingVacancy.open ? 'open' : 'closed') : 'open',
        updatedAt: nowIso,
      };

      if (editingVacancy) {
        await updateDoc(doc(db, 'services', editingVacancy.id), vacancyFields);
        const updated: JobVacancy = {
          ...editingVacancy,
          ...vacancyFields,
        };
        setVacancies((prev) =>
          prev.map((item) => (item.id === editingVacancy.id ? updated : item))
        );
        setSelectedVacancy((curr) => (curr?.id === editingVacancy.id ? updated : curr));
        setEditingVacancy(null);
        setPrefillVacancyCompany(null);
        setVacancyFormOpen(false);
        showToast('ok', 'Vacancy updated.');
      } else {
        const ref = await addDoc(collection(db, 'services'), {
          ...vacancyFields,
          userId: user.uid,
          createdAt: nowIso,
        });
        const created: JobVacancy = {
          id: ref.id,
          userId: user.uid,
          title: payload.title,
          companyName: payload.companyName,
          trade: payload.trade,
          employmentType: payload.employmentType,
          salaryAmount: payload.salaryAmount,
          salaryPeriod: payload.salaryPeriod,
          salaryDisplay,
          currencyCode: currency.code,
          location: payload.location,
          description: payload.description,
          requirements: payload.requirements,
          contactEmail: payload.contactEmail,
          contactPhone: payload.contactPhone,
          applyUrl: payload.applyUrl,
          deadline: payload.deadline,
          image: image || undefined,
          open: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setVacancies((prev) => [created, ...prev.filter((v) => v.id !== ref.id)]);
        setPrefillVacancyCompany(null);
        setVacancyFormOpen(false);
        setActiveTab('vacancies');
        setSuccessPopup({
          heading: 'Vacancy published!',
          subtitle: 'Candidates can now discover and apply for this open role:',
          title: `${payload.title} · ${payload.companyName}`,
          actionLabel: 'View vacancy',
          onAction: () => {
            setSuccessPopup(null);
            setSelectedVacancy(created);
          },
        });
        void loadServices();
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Could not save vacancy.');
    } finally {
      setSavingVacancy(false);
    }
  };

  const handleToggleVacancyOpen = async (vacancy: JobVacancy) => {
    const nextOpen = !vacancy.open;
    try {
      await updateDoc(doc(db, 'services', vacancy.id), {
        open: nextOpen,
        status: nextOpen ? 'open' : 'closed',
        updatedAt: new Date().toISOString(),
      });
      setSelectedVacancy((curr) => (curr?.id === vacancy.id ? { ...curr, open: nextOpen } : curr));
      setVacancies((prev) =>
        prev.map((item) => (item.id === vacancy.id ? { ...item, open: nextOpen } : item))
      );
      showToast('ok', nextOpen ? 'Vacancy reopened.' : 'Vacancy marked closed.');
    } catch (err: any) {
      showToast('err', err?.message || 'Could not update vacancy status.');
    }
  };

  const handleApplyToVacancy = async (vacancy: JobVacancy, message: string) => {
    if (!user) {
      setSelectedVacancy(null);
      setAuthMessage({ type: 'err', text: 'Sign in to apply for this job vacancy.' });
      setAccountOpen(true);
      return;
    }
    if (!message.trim()) {
      showToast('err', 'Please write a short introduction before applying.');
      return;
    }
    setSendingVacancyApplication(true);
    try {
      const nowIso = new Date().toISOString();
      await addDoc(collection(db, 'hireRequests'), {
        requestType: 'vacancy_application',
        serviceId: vacancy.id,
        serviceTitle: `Job Application: ${vacancy.title}`,
        companyName: vacancy.companyName,
        trade: vacancy.trade,
        serviceImage: vacancy.image || '',
        serviceProviderId: vacancy.userId || '',
        clientId: user.uid,
        clientName: user.displayName || user.email?.split('@')[0] || 'Applicant',
        clientEmail: user.email || '',
        message: message.trim(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      showToast('ok', `Application sent to ${vacancy.companyName}.`);
      await loadRequests();
    } catch (err: any) {
      showToast('err', err?.message || 'Could not submit application.');
    } finally {
      setSendingVacancyApplication(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!pendingDelete) return;
    setDeletingItem(true);
    try {
      if (pendingDelete.type === 'listing' && pendingDelete.listing) {
        await handleDeleteListing(pendingDelete.listing);
      } else if (pendingDelete.type === 'service' && pendingDelete.service) {
        await handleDeleteService(pendingDelete.service);
      } else if (pendingDelete.type === 'company page' && pendingDelete.page) {
        await handleDeleteCompanyPage(pendingDelete.page);
      } else if (pendingDelete.type === 'vacancy' && pendingDelete.vacancy) {
        await handleDeleteVacancy(pendingDelete.vacancy);
      }
      setPendingDelete(null);
    } catch (err: any) {
      showToast('err', err?.message || `Could not delete ${pendingDelete.type}.`);
    } finally {
      setDeletingItem(false);
    }
  };

  const handleToggleServiceAvailability = async (svc: CompanyService) => {
    const nextAvailable = !svc.available;
    const colName = svc.source === 'services' ? 'services' : 'marketListings';
    try {
      await updateDoc(doc(db, colName, svc.id), {
        available: nextAvailable,
        status: nextAvailable ? 'available' : svc.source === 'services' ? 'unavailable' : 'sold',
        updatedAt: new Date().toISOString(),
      });
      setSelectedService((curr) =>
        curr?.id === svc.id && curr?.source === svc.source ? { ...curr, available: nextAvailable } : curr
      );
      if (svc.source === 'services') {
        setServiceDocs((prev) =>
          prev.map((item) => (item.id === svc.id ? { ...item, available: nextAvailable } : item))
        );
      } else {
        setListings((prev) =>
          prev.map((item) =>
            item.id === svc.id ? { ...item, status: nextAvailable ? 'available' : 'sold' } : item
          )
        );
      }
      showToast('ok', nextAvailable ? 'Service marked available.' : 'Service marked unavailable.');
    } catch (err: any) {
      showToast('err', err?.message || 'Could not update availability.');
    }
  };

  const handleSendHireRequest = async (svc: CompanyService, message: string) => {
    if (!user) {
      setSelectedService(null);
      setAuthMessage({ type: 'err', text: 'Sign in to request a quote from a service company.' });
      setAccountOpen(true);
      return;
    }
    if (!message.trim()) {
      showToast('err', 'Please describe the job you need done.');
      return;
    }
    setSendingServiceRequest(true);
    try {
      const nowIso = new Date().toISOString();
      await addDoc(collection(db, 'hireRequests'), {
        serviceId: svc.id,
        serviceTitle: svc.title,
        companyName: svc.companyName,
        trade: svc.trade,
        serviceImage: svc.images[0] || '',
        serviceProviderId: svc.userId || '',
        clientId: user.uid,
        clientName: user.displayName || user.email?.split('@')[0] || 'Client',
        clientEmail: user.email || '',
        message: message.trim(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      showToast('ok', `Service request sent to ${svc.companyName}.`);
      await loadRequests();
    } catch (err: any) {
      showToast('err', err?.message || 'Could not send service request.');
    } finally {
      setSendingServiceRequest(false);
    }
  };

  const handleRespondHireRequest = async (reqItem: HireRequestItem, decision: 'accepted' | 'rejected') => {
    try {
      await updateDoc(doc(db, 'hireRequests', reqItem.id), {
        status: decision,
        updatedAt: new Date().toISOString(),
      });
      setHireRequests((prev) =>
        prev.map((r) => (r.id === reqItem.id ? { ...r, status: decision } : r))
      );
      showToast('ok', decision === 'accepted' ? 'Service request accepted.' : 'Service request declined.');
    } catch (err: any) {
      showToast('err', err?.message || 'Could not update service request.');
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        const res = await signInWithEmailPassword(auth, authEmail, authPassword);
        if (res.user) {
          setAuthMessage({ type: 'ok', text: `Signed in as ${res.user.email}.` });
          setAuthPassword('');
          setAccountOpen(false);
          showToast('ok', `Welcome back, ${res.user.email}.`);
        }
      } else {
        const res = await signUpWithEmailPassword(auth, authEmail, authPassword);
        if (res.alreadyRegistered) {
          setAuthMessage({ type: 'err', text: 'That email is already registered.' });
        } else if (res.needsEmailConfirmation) {
          setAuthMessage({ type: 'ok', text: 'Account created. Check your inbox to confirm your email.' });
        } else if (res.user) {
          setAuthMessage({ type: 'ok', text: `Signed up as ${res.user.email}.` });
          setAuthPassword('');
          setAccountOpen(false);
          showToast('ok', 'Your NewGiGs account is ready.');
        }
      }
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Authentication failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      await signInWithGoogleOAuth();
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Google sign-in failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutUser(auth);
      setAuthEmail('');
      setAuthPassword('');
      setAuthMode('signup');
      setAuthMessage({
        type: 'ok',
        text: 'You have been logged out. Sign up below or switch to Sign in.',
      });
      setAccountOpen(true);
      showToast('ok', 'Logged out.');
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const activeCategoryLabel =
    activeTab === 'selling'
      ? 'Your listings'
      : activeTab === 'saved'
        ? 'Saved items'
        : activeTab === 'requests'
          ? 'Buyer & seller requests'
          : selectedCategory === 'all'
            ? "Today's picks"
            : selectedCategory;

  const userDisplayLabel = user?.displayName || user?.email?.split('@')[0] || 'Sign in';

  const clearFilters = () => {
    setSearchQuery('');
    setLocationFilter('');
    setMinPrice('');
    setMaxPrice('');
    setSelectedCategory('all');
    setSortBy('newest');
  };

  const clearServiceFilters = () => {
    setTradeQuery('');
    setSelectedTrade('all');
    setLocationFilter('');
    setMinPrice('');
    setMaxPrice('');
    setServiceSortBy('newest');
  };

  const hasServiceFilters = Boolean(
    tradeQuery.trim() || selectedTrade !== 'all' || locationFilter.trim() || minPrice.trim() || maxPrice.trim()
  );

  const sidebarContent = activeTab === 'services' ? (
    <div className="flex h-full min-h-0 flex-col">
      {/* Permanently pinned search bar & filters */}
      <div className="shrink-0 space-y-4 border-b border-[#e4e6eb] bg-white p-4 pb-3.5">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]">
              Services
            </h2>
            <button
              type="button"
              onClick={() => void loadServices()}
              title="Refresh services"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
            >
              <RefreshCw className={`h-4 w-4 ${loadingServices ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <label className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
            <input
              type="search"
              value={tradeQuery}
              onChange={(e) => setTradeQuery(e.target.value)}
              placeholder="Search by work trade"
              className="w-full rounded-full bg-[#f0f2f5] py-2.5 pr-4 pl-10 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:ring-2 focus:ring-[#1877f2]"
            />
          </label>

          <button
            type="button"
            onClick={handleOpenAddService}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e7f3ff] px-4 py-2.5 text-sm font-semibold text-[#1877f2] transition hover:bg-[#dbeafe] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add company service
          </button>
        </div>

        <div className="border-t border-[#e4e6eb] pt-3">
          <p className="mb-2 text-xs font-semibold text-[#65676b]">Filters</p>
          <div className="space-y-2">
            <LocationAutocomplete
              value={locationFilter}
              onChange={setLocationFilter}
              knownLocations={knownLocations}
              placeholder="Location or area"
              ariaLabel="Filter services by location"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={`Min ${currency.symbol}`}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm tabular-nums text-[#1c1e21] placeholder-[#65676b] outline-none focus:border-[#1877f2]"
              />
              <input
                type="number"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={`Max ${currency.symbol}`}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm tabular-nums text-[#1c1e21] placeholder-[#65676b] outline-none focus:border-[#1877f2]"
              />
            </div>
            <select
              value={serviceSortBy}
              onChange={(e) => setServiceSortBy(e.target.value as ServiceSortOption)}
              aria-label="Sort services"
              className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            >
              <option value="newest">Sort: Newest first</option>
              <option value="rate_asc">Sort: Rate low to high</option>
              <option value="rate_desc">Sort: Rate high to low</option>
              <option value="company_asc">Sort: Company A–Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* Scrollable Work Trades List */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-3">
        <p className="mb-2 text-xs font-semibold text-[#65676b]">Work trades</p>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setSelectedTrade('all');
              setMobileFiltersOpen(false);
            }}
            className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition ${
              selectedTrade === 'all'
                ? 'bg-[#e7f3ff] text-[#1877f2]'
                : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
            }`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                selectedTrade === 'all' ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-[#1c1e21]'
              }`}
            >
              <Briefcase className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1 truncate">All trades</span>
            <span className="text-xs text-[#65676b] tabular-nums">{allCompanyServices.length}</span>
          </button>

          {availableTrades.map((trade) => {
            const Icon = getWorkTradeIcon(trade.id);
            const isActive = selectedTrade === trade.id;
            return (
              <button
                key={trade.id}
                type="button"
                onClick={() => {
                  setSelectedTrade(trade.id);
                  setMobileFiltersOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition ${
                  isActive
                    ? 'bg-[#e7f3ff] text-[#1877f2]'
                    : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    isActive ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-[#1c1e21]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate">{trade.label}</span>
                {trade.count > 0 && (
                  <span className="text-xs text-[#65676b] tabular-nums">{trade.count}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  ) : (
    <div className="flex h-full min-h-0 flex-col">
      {/* Permanently pinned search bar & filters */}
      <div className="shrink-0 space-y-4 border-b border-[#e4e6eb] bg-white p-4 pb-3.5">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]">
              Marketplace
            </h2>
            <button
              type="button"
              onClick={() => void loadListings()}
              title="Refresh listings"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
            >
              <RefreshCw className={`h-4 w-4 ${loadingListings ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <label className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeTab === 'requests') setActiveTab('browse');
              }}
              placeholder="Search Marketplace"
              className="w-full rounded-full bg-[#f0f2f5] py-2.5 pr-4 pl-10 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:ring-2 focus:ring-[#1877f2]"
            />
          </label>

          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e7f3ff] px-4 py-2.5 text-sm font-semibold text-[#1877f2] transition hover:bg-[#dbeafe] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Create new listing
          </button>
        </div>

        <div className="border-t border-[#e4e6eb] pt-3">
          <p className="mb-2 text-xs font-semibold text-[#65676b]">Filters</p>
          <div className="space-y-2">
            <LocationAutocomplete
              value={locationFilter}
              onChange={setLocationFilter}
              knownLocations={knownLocations}
              placeholder="Location"
              ariaLabel="Filter listings by location"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={`Min ${currency.symbol}`}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm tabular-nums text-[#1c1e21] placeholder-[#65676b] outline-none focus:border-[#1877f2]"
              />
              <input
                type="number"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={`Max ${currency.symbol}`}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm tabular-nums text-[#1c1e21] placeholder-[#65676b] outline-none focus:border-[#1877f2]"
              />
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort listings"
              className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            >
              <option value="newest">Sort: Newest first</option>
              <option value="price_asc">Sort: Price low to high</option>
              <option value="price_desc">Sort: Price high to low</option>
            </select>
          </div>
        </div>
      </div>

      {/* Scrollable Categories List */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-3">
        <p className="mb-2 text-xs font-semibold text-[#65676b]">Categories</p>
        <div className="space-y-1">
          {CATEGORIES.map((cat) => {
            const Icon = cat.icon;
            const isActive = activeTab === 'browse' && selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  if (cat.id === 'Services') {
                    setActiveTab('services');
                    setSelectedTrade('all');
                  } else {
                    setActiveTab('browse');
                    setSelectedCategory(cat.id);
                  }
                  setMobileFiltersOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition ${
                  isActive
                    ? 'bg-[#e7f3ff] text-[#1877f2]'
                    : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    isActive ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-[#1c1e21]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  // Render exact 5-second NewGiGs splash screen (white background, wordmark only, no logo)
  if (showSplash) {
    return (
      <div
        className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-white px-6 text-[#3f0b0e] ${
          splashFading ? 'splash-exit' : ''
        }`}
        role="status"
        aria-label="Loading NewGiGs"
      >
        <div className="splash-wordmark flex flex-col items-center gap-5 text-center">
          <h1 className="font-display text-5xl font-extrabold tracking-tight text-[#3f0b0e] sm:text-6xl">
            NewGiGs
          </h1>
          <div className="h-1 w-44 overflow-hidden rounded-full bg-[#e4e6eb]">
            <div className="splash-bar h-full w-full bg-[#3f0b0e]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#d9dde3] text-[#1c1e21]">
      {/* Strict 3-zone top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#ced0d4] bg-white px-4 sm:gap-6 sm:px-6">
        <button
          type="button"
          onClick={() => {
            setActiveTab('browse');
            setSelectedCategory('all');
          }}
          className="font-display text-2xl font-extrabold tracking-tight text-[#3f0b0e] whitespace-nowrap shrink-0 cursor-pointer"
        >
          NewGiGs
        </button>

        <nav className="hidden items-center gap-5 md:flex lg:gap-6">
          {[
            { id: 'browse' as const, label: 'Browse' },
            { id: 'services' as const, label: 'Services' },
            { id: 'companies' as const, label: 'Companies' },
            { id: 'vacancies' as const, label: 'Vacancies' },
            { id: 'selling' as const, label: 'Selling' },
            { id: 'saved' as const, label: 'Saved' },
            { id: 'requests' as const, label: 'Requests' },
          ].map((navItem) => {
            const active = activeTab === navItem.id;
            return (
              <button
                key={navItem.id}
                type="button"
                onClick={() => setActiveTab(navItem.id)}
                className={`border-b-2 py-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-[#1877f2] text-[#1877f2]'
                    : 'border-transparent text-[#65676b] hover:text-[#1c1e21]'
                }`}
              >
                {navItem.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setAccountOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#e4e6eb] px-3.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] whitespace-nowrap shrink-0"
          >
            <User className="h-4 w-4" />
            <span className="max-w-[110px] truncate">{userDisplayLabel}</span>
          </button>

          {/* 3-Dot Menu Button */}
          <div ref={topMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setTopMenuOpen((prev) => !prev)}
              aria-label="More options"
              aria-haspopup="menu"
              aria-expanded={topMenuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
            >
              <MoreVertical className="h-5 w-5" />
            </button>

            {topMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 overflow-hidden rounded-xl border border-[#e4e6eb] bg-white py-1.5 shadow-xl"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTopMenuOpen(false);
                    setAccountOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-[#1c1e21] transition hover:bg-[#f0f2f5]"
                >
                  <User className="h-4 w-4 text-[#65676b]" />
                  <span className="truncate">{user ? 'Account settings' : 'Sign in'}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTopMenuOpen(false);
                    handleOpenCreate();
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-[#1c1e21] transition hover:bg-[#f0f2f5]"
                >
                  <Plus className="h-4 w-4 text-[#65676b]" />
                  <span>Create listing</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTopMenuOpen(false);
                    handleOpenCreateCompanyPage();
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-[#1c1e21] transition hover:bg-[#f0f2f5]"
                >
                  <Store className="h-4 w-4 text-[#65676b]" />
                  <span>Create company page</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTopMenuOpen(false);
                    handleOpenPostVacancy();
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-[#1c1e21] transition hover:bg-[#f0f2f5]"
                >
                  <Briefcase className="h-4 w-4 text-[#65676b]" />
                  <span>Post vacancy</span>
                </button>

                <div className="my-1.5 border-t border-[#e4e6eb]" />

                {user ? (
                  <button
                    type="button"
                    role="menuitem"
                    disabled={authBusy}
                    onClick={() => {
                      setTopMenuOpen(false);
                      void handleSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-semibold text-[#3f0b0e] transition hover:bg-red-50 disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Log out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTopMenuOpen(false);
                      setAuthMode('signup');
                      setAuthMessage(null);
                      setAccountOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-semibold text-[#1877f2] transition hover:bg-[#e7f3ff]"
                  >
                    <User className="h-4 w-4" />
                    <span>Create account</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1520px]">
        {/* Persistent Desktop Sidebar (pinned search & filters, scrollable list) */}
        {activeTab !== 'companies' && activeTab !== 'vacancies' && (
          <aside className="sticky top-14 z-20 hidden h-[calc(100vh-3.5rem)] w-[310px] shrink-0 flex-col overflow-visible border-r border-[#e4e6eb] bg-white lg:flex">
            {sidebarContent}
          </aside>
        )}

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 px-4 pb-6 pt-0 sm:px-6 lg:px-8 lg:py-5">
          {/* Pinned Mobile Search, Filter & Tab Strip */}
          <div className="sticky top-14 z-20 -mx-4 mb-3 flex flex-col gap-2 border-b border-[#e4e6eb] bg-white px-4 py-2.5 sm:-mx-6 sm:px-6 lg:hidden">
            <div className="flex items-center gap-2">
              <label className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
                <input
                  type="search"
                  value={
                    activeTab === 'services'
                      ? tradeQuery
                      : activeTab === 'companies'
                        ? companySearchQuery
                        : activeTab === 'vacancies'
                          ? vacancySearchQuery
                          : searchQuery
                  }
                  onChange={(e) =>
                    activeTab === 'services'
                      ? setTradeQuery(e.target.value)
                      : activeTab === 'companies'
                        ? setCompanySearchQuery(e.target.value)
                        : activeTab === 'vacancies'
                          ? setVacancySearchQuery(e.target.value)
                          : setSearchQuery(e.target.value)
                  }
                  placeholder={
                    activeTab === 'services'
                      ? 'Search work trade'
                      : activeTab === 'companies'
                        ? 'Search company pages'
                        : activeTab === 'vacancies'
                          ? 'Search job vacancies'
                          : 'Search Marketplace'
                  }
                  className="w-full rounded-full border border-[#e4e6eb] bg-white py-2.5 pr-4 pl-10 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none focus:border-[#1877f2]"
                />
              </label>
              {activeTab !== 'companies' && activeTab !== 'vacancies' && (
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#e4e6eb] bg-white px-4 text-sm font-semibold text-[#1c1e21] whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filters
                </button>
              )}
              <button
                type="button"
                onClick={
                  activeTab === 'services'
                    ? handleOpenAddService
                    : activeTab === 'companies'
                      ? handleOpenCreateCompanyPage
                      : activeTab === 'vacancies'
                        ? () => handleOpenPostVacancy()
                        : handleOpenCreate
                }
                aria-label={
                  activeTab === 'services'
                    ? 'Add company service'
                    : activeTab === 'companies'
                      ? 'Create company page'
                      : activeTab === 'vacancies'
                        ? 'Post job vacancy'
                        : 'Create new listing'
                }
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1877f2] text-white"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { id: 'browse' as const, label: 'Browse' },
                { id: 'services' as const, label: 'Services' },
                { id: 'companies' as const, label: 'Companies' },
                { id: 'vacancies' as const, label: 'Vacancies' },
                { id: 'selling' as const, label: 'Selling' },
                { id: 'saved' as const, label: 'Saved' },
                { id: 'requests' as const, label: 'Requests' },
              ].map((navItem) => (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setActiveTab(navItem.id)}
                  className={`rounded-full px-4 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                    activeTab === navItem.id
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-white text-[#1c1e21] border border-[#e4e6eb]'
                  }`}
                >
                  {navItem.label}
                </button>
              ))}
            </div>
          </div>

          {/* Inline Error Alert */}
          {(listingsError || connStatus === 'error') && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <span>{listingsError || connError || 'Unable to connect to Supabase.'}</span>
              <button
                type="button"
                onClick={() => {
                  void verifyConnection();
                  void loadListings();
                }}
                className="font-semibold underline hover:text-red-900"
              >
                Retry
              </button>
            </div>
          )}

          {/* JOB VACANCIES VIEW */}
          {activeTab === 'vacancies' ? (
            <VacanciesView
              vacancies={vacancies}
              companyPages={companyPages}
              loading={loadingServices}
              error={servicesError}
              searchQuery={vacancySearchQuery}
              onSearchQueryChange={setVacancySearchQuery}
              companyFilter={vacancyCompanyFilter}
              onCompanyFilterChange={setVacancyCompanyFilter}
              employmentFilter={vacancyEmploymentFilter}
              onEmploymentFilterChange={setVacancyEmploymentFilter}
              tradeFilter={vacancyTradeFilter}
              onTradeFilterChange={setVacancyTradeFilter}
              currency={currency}
              onSelectVacancy={setSelectedVacancy}
              onOpenPostVacancy={() => handleOpenPostVacancy()}
              onRefresh={() => void loadServices()}
              currentUserId={user?.uid}
              onEditVacancy={handleOpenEditVacancy}
              onDeleteVacancy={requestDeleteVacancy}
            />
          ) : activeTab === 'companies' ? (
            <CompanyPagesView
              pages={companyPages}
              loading={loadingServices}
              error={servicesError}
              searchQuery={companySearchQuery}
              onSearchQueryChange={setCompanySearchQuery}
              onSelectPage={setSelectedCompanyPage}
              onOpenCreate={handleOpenCreateCompanyPage}
              onRefresh={() => void loadServices()}
              currentUserId={user?.uid}
              onEditPage={handleOpenEditCompanyPage}
              onDeletePage={requestDeleteCompanyPage}
            />
          ) : activeTab === 'services' ? (
            <ServicesView
              services={filteredServices}
              allServices={allCompanyServices}
              loading={loadingServices}
              error={servicesError}
              tradeQuery={tradeQuery}
              onTradeQueryChange={setTradeQuery}
              selectedTrade={selectedTrade}
              onSelectTrade={setSelectedTrade}
              availableTrades={availableTrades}
              savedIds={savedServiceIds}
              onToggleSave={toggleSaveService}
              onSelectService={setSelectedService}
              onOpenAddService={handleOpenAddService}
              onRefresh={() => {
                void loadServices();
                void loadListings();
              }}
              onClearFilters={clearServiceFilters}
              hasActiveFilters={hasServiceFilters}
              currency={currency}
            />
          ) : activeTab === 'requests' ? (
            <section className="mx-auto max-w-4xl">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-2.5">
                  <h1 className="font-display text-2xl font-bold text-[#1c1e21]">
                    Requests
                  </h1>
                  <span className="text-sm text-[#65676b] tabular-nums">
                    {(requestsFilter === 'items'
                      ? requests.length
                      : requestsFilter === 'services'
                        ? hireRequests.length
                        : requests.length + hireRequests.length)}{' '}
                    {(requestsFilter === 'items'
                      ? requests.length
                      : requestsFilter === 'services'
                        ? hireRequests.length
                        : requests.length + hireRequests.length) === 1
                      ? 'request'
                      : 'requests'}
                  </span>
                </div>

                {user && (
                  <div className="inline-flex items-center gap-1 rounded-lg bg-[#e4e6eb] p-1 text-xs font-semibold">
                    {[
                      { id: 'all' as const, label: 'All' },
                      { id: 'items' as const, label: 'Items' },
                      { id: 'services' as const, label: 'Services' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setRequestsFilter(opt.id)}
                        className={`rounded-md px-3 py-1.5 transition ${
                          requestsFilter === opt.id
                            ? 'bg-white text-[#1c1e21] shadow-xs'
                            : 'text-[#65676b] hover:text-[#1c1e21]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {!user ? (
                <div className="rounded-xl bg-white p-10 text-center shadow-xs">
                  <Inbox className="mx-auto mb-3 h-10 w-10 text-[#65676b]" />
                  <h2 className="text-lg font-semibold text-[#1c1e21]">
                    Sign in to view your requests
                  </h2>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-[#65676b]">
                    Send buy inquiries to sellers, request quotes from service companies, and respond to incoming messages.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAccountOpen(true)}
                    className="mt-5 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                  >
                    Sign in
                  </button>
                </div>
              ) : loadingRequests ? (
                <div className="flex items-center justify-center rounded-xl bg-white py-16 text-sm text-[#65676b]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading requests...
                </div>
              ) : (requestsFilter === 'items'
                  ? requests.length
                  : requestsFilter === 'services'
                    ? hireRequests.length
                    : requests.length + hireRequests.length) === 0 ? (
                <div className="rounded-xl bg-white p-10 text-center shadow-xs">
                  <Inbox className="mx-auto mb-3 h-10 w-10 text-[#65676b]" />
                  <h2 className="text-lg font-semibold text-[#1c1e21]">No requests yet</h2>
                  <p className="mt-1 text-sm text-[#65676b]">
                    Messages sent or received about listings and company services will appear here in real time.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#e4e6eb] overflow-hidden rounded-xl bg-white shadow-xs">
                  {(requestsFilter === 'all' || requestsFilter === 'services') &&
                    hireRequests.map((reqItem) => {
                      const isProvider = reqItem.serviceProviderId === user.uid;
                      return (
                        <div key={`hire-${reqItem.id}`} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#e4e6eb]">
                              <ServiceThumbnail
                                src={reqItem.serviceImage}
                                alt={reqItem.serviceTitle}
                                trade={reqItem.trade}
                                companyName={reqItem.companyName}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#1c1e21]">
                                {reqItem.serviceTitle}
                              </p>
                              <p className="mt-0.5 text-xs text-[#65676b]">
                                {reqItem.trade || 'Service'}
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                {isProvider ? `From ${reqItem.clientName}` : `To ${reqItem.companyName || 'Company'}`}
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span className="capitalize">{reqItem.status}</span>
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span>{formatRelativeDate(reqItem.createdAt)}</span>
                              </p>
                              {reqItem.message && (
                                <p className="mt-1.5 text-sm text-[#1c1e21]">{reqItem.message}</p>
                              )}
                            </div>
                          </div>

                          {isProvider && reqItem.status === 'pending' && (
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRespondHireRequest(reqItem, 'rejected')}
                                className="rounded-lg bg-[#e4e6eb] px-4 py-2 text-xs font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRespondHireRequest(reqItem, 'accepted')}
                                className="rounded-lg bg-[#1877f2] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#166fe5]"
                              >
                                Accept
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                  {(requestsFilter === 'all' || requestsFilter === 'items') &&
                    requests.map((reqItem) => {
                      const isSeller = reqItem.ownerId === user.uid;
                      return (
                        <div key={`mkt-${reqItem.id}`} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-[#e4e6eb]">
                              <ListingThumbnail
                                src={reqItem.listingImage}
                                alt={reqItem.listingTitle}
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#1c1e21]">
                                {reqItem.listingTitle}
                              </p>
                              <p className="mt-0.5 text-xs text-[#65676b]">
                                {isSeller ? `From ${reqItem.buyerName}` : `To ${reqItem.ownerName || 'Seller'}`}
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span className="capitalize">{reqItem.status}</span>
                                <span className="mx-1.5" aria-hidden="true">·</span>
                                <span>{formatRelativeDate(reqItem.createdAt)}</span>
                              </p>
                              {reqItem.message && (
                                <p className="mt-1.5 text-sm text-[#1c1e21]">{reqItem.message}</p>
                              )}
                            </div>
                          </div>

                          {isSeller && reqItem.status === 'pending' && (
                            <div className="flex shrink-0 items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleRespondRequest(reqItem, 'rejected')}
                                className="rounded-lg bg-[#e4e6eb] px-4 py-2 text-xs font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRespondRequest(reqItem, 'accepted')}
                                className="rounded-lg bg-[#1877f2] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#166fe5]"
                              >
                                Accept
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </section>
          ) : (
            /* MARKETPLACE LISTINGS VIEW (matching ServicesView layout) */
            <section className="space-y-5">
              {/* Pinned Listings Search & Category Filter Header */}
              <div className="lg:sticky lg:top-14 lg:z-20 -mx-4 border-b border-[#e4e6eb] bg-white px-4 py-3.5 shadow-xs sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-xl lg:border lg:px-6 lg:py-4">
                <div className="hidden flex-wrap items-center justify-between gap-3 lg:flex">
                  <div className="min-w-0">
                    <h1 className="font-display text-xl font-bold tracking-tight text-[#1c1e21]">
                      {activeTab === 'selling'
                        ? 'Your listings'
                        : activeTab === 'saved'
                          ? 'Saved listings'
                          : 'Search listings by category'}
                    </h1>
                    <p className="mt-0.5 text-xs text-[#65676b]">
                      {activeTab === 'selling'
                        ? 'Manage, edit, or delete the items you have posted on NewGiGs.'
                        : activeTab === 'saved'
                          ? 'Browse items and services you saved to come back to later.'
                          : 'Find items by keyword, category, or location and browse every listing in thumbnail view.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void loadListings()}
                      title="Refresh listings"
                      aria-label="Refresh listings"
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
                    >
                      <RefreshCw className={`h-4 w-4 ${loadingListings ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenCreate}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1877f2] px-4 text-sm font-semibold text-white transition hover:bg-[#166fe5] whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      Create new listing
                    </button>
                  </div>
                </div>

                {/* Prominent Listing Search Input (desktop; mobile uses the pinned top search bar) */}
                <div className="mt-3 hidden flex-col gap-3 sm:flex-row sm:items-center lg:flex">
                  <label className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search listings by item, category, seller, or location"
                      className="w-full rounded-full border border-[#ced0d4] bg-[#f0f2f5] py-2.5 pr-10 pl-11 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:border-[#1877f2] focus:bg-white focus:ring-2 focus:ring-[#1877f2]/20"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute top-1/2 right-3 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#d8dadf] text-[#1c1e21] hover:bg-[#c6c9cf]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </label>
                </div>

                {/* Interactive Category Filter Strip */}
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:mt-3">
                  {CATEGORIES.map((cat) => {
                    const active = selectedCategory === cat.id;
                    const Icon = cat.icon;
                    const count =
                      cat.id === 'all'
                        ? listingCategoryCounts.total
                        : listingCategoryCounts.counts.get(cat.id) || 0;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategory(cat.id === 'all' ? 'all' : active ? 'all' : cat.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#1877f2] text-white'
                            : 'bg-[#f0f2f5] text-[#1c1e21] hover:bg-[#e4e6eb]'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        {cat.id === 'all' ? 'All categories' : cat.label}
                        {(cat.id === 'all' || count > 0) && (
                          <span className={`tabular-nums ${active ? 'text-white/80' : 'text-[#65676b]'}`}>
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Results Header */}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h2 className="font-display text-lg font-bold text-[#1c1e21]">
                    {selectedCategory === 'all'
                      ? searchQuery.trim()
                        ? `Results for "${searchQuery.trim()}"`
                        : activeTab === 'selling'
                          ? 'Your posted listings'
                          : activeTab === 'saved'
                            ? 'Saved listings'
                            : 'All listings'
                      : selectedCategory}
                  </h2>
                  <span className="text-sm text-[#65676b] tabular-nums">
                    ·{' '}
                    {activeTab === 'saved'
                      ? `${filteredListings.length + savedCompanyServices.length} saved`
                      : `${filteredListings.length} ${filteredListings.length === 1 ? 'listing' : 'listings'}`}
                    {activeTab !== 'saved' && filteredListings.length > 0 && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {listingSellerCount} {listingSellerCount === 1 ? 'seller' : 'sellers'}
                      </>
                    )}
                  </span>
                </div>

                {(searchQuery || locationFilter || minPrice || maxPrice || selectedCategory !== 'all') && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-sm font-semibold text-[#1877f2] hover:underline"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {browseTradeMatchCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTradeQuery(searchQuery);
                    setSelectedTrade('all');
                    setActiveTab('services');
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl bg-[#e7f3ff] px-4 py-3 text-left text-sm font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Briefcase className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      View {browseTradeMatchCount} company{' '}
                      {browseTradeMatchCount === 1 ? 'service' : 'services'} matching &ldquo;{searchQuery.trim()}&rdquo;
                    </span>
                  </span>
                  <span className="shrink-0 text-xs underline">Open thumbnails</span>
                </button>
              )}

              {loadingListings ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="overflow-hidden rounded-lg bg-white">
                      <div className="aspect-[4/3] w-full animate-pulse bg-[#e4e6eb]" />
                      <div className="space-y-2 p-3">
                        <div className="h-4 w-20 animate-pulse rounded bg-[#e4e6eb]" />
                        <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#e4e6eb]" />
                        <div className="h-3 w-3/5 animate-pulse rounded bg-[#e4e6eb]" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : activeTab === 'saved' && savedCompanyServices.length > 0 && filteredListings.length === 0 ? (
                <div className="space-y-3">
                  <h2 className="font-display text-lg font-bold text-[#1c1e21]">
                    Saved company services
                  </h2>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                    {savedCompanyServices.map((svc) => (
                      <article
                        key={`saved-svc-${svc.source}:${svc.id}`}
                        className="group relative flex flex-col overflow-hidden rounded-lg bg-white transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedService(svc)}
                          className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#e4e6eb]">
                            <ServiceThumbnail
                              src={svc.images[0]}
                              alt={`${svc.companyName} — ${svc.title}`}
                              trade={svc.trade}
                              companyName={svc.companyName}
                              className="transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                          </div>
                          <div className="flex flex-1 flex-col gap-0.5 p-3">
                            <p className="font-display text-[17px] font-bold leading-tight text-[#1c1e21] tabular-nums">
                              {formatServiceRate(svc.rateAmount, svc.rateUnit, svc.rateDisplay, currency)}
                            </p>
                            <h3 className="truncate text-[14px] font-semibold text-[#1c1e21]">
                              {svc.title}
                            </h3>
                            <p className="mt-0.5 truncate text-[12px] text-[#65676b]">
                              {svc.companyName}
                              <span className="mx-1" aria-hidden="true">·</span>
                              {svc.trade}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSaveService(svc);
                          }}
                          aria-label="Remove from saved"
                          className="absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#1877f2] text-white shadow-sm transition"
                        >
                          <Bookmark className="h-4 w-4 fill-current" />
                        </button>
                      </article>
                    ))}
                  </div>
                </div>
              ) : filteredListings.length === 0 ? (
                <div className="overflow-hidden rounded-xl bg-white shadow-xs">
                  <div className="grid items-stretch md:grid-cols-2">
                    <div className="relative min-h-[240px] bg-[#e4e6eb]">
                      <img
                        src={marketplaceBanner}
                        alt="NewGiGs local marketplace showcase"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="flex flex-col justify-center p-8 sm:p-10">
                      <h2 className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]" style={{ textWrap: 'balance' }}>
                        {activeTab === 'selling' && !user
                          ? 'Sign in to manage your listings'
                          : activeTab === 'saved'
                            ? 'No saved items yet'
                            : 'List your first item on NewGiGs'}
                      </h2>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#65676b]">
                        {activeTab === 'selling' && !user
                          ? 'Create an account or sign in to post items for sale and track buyer inquiries in real time.'
                          : activeTab === 'saved'
                            ? 'Tap the bookmark icon on any listing to keep track of items you are interested in.'
                            : 'Post photos, set a price, and connect directly with buyers right from your live Supabase backend.'}
                      </p>
                      <div className="mt-6 flex flex-wrap gap-3">
                        {activeTab === 'selling' && !user ? (
                          <button
                            type="button"
                            onClick={() => setAccountOpen(true)}
                            className="rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                          >
                            Sign in
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleOpenCreate}
                            className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                          >
                            <Plus className="h-4 w-4" />
                            Create new listing
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                  {filteredListings.map((item) => {
                    const isSaved = savedIds.includes(item.id);
                    return (
                      <article
                        key={item.id}
                        className="group relative flex flex-col overflow-hidden rounded-lg bg-white transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedListing(item);
                            setInquiryMessage('');
                          }}
                          className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#e4e6eb]">
                            <ListingThumbnail
                              src={item.images?.[0]}
                              alt={item.title}
                              category={item.category}
                              className="transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                            {item.status === 'sold' && (
                              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                                <span className="text-xs font-bold tracking-wide text-white">
                                  Sold
                                </span>
                              </div>
                            )}
                          </div>
                          <div className="flex flex-1 flex-col gap-0.5 p-3">
                            <p className="font-display text-[17px] font-bold leading-tight text-[#1c1e21] tabular-nums">
                              {formatListingPrice(item, currency)}
                            </p>
                            <h3 className="truncate text-[14px] font-semibold text-[#1c1e21]">
                              {item.title}
                            </h3>
                            <p className="flex items-center gap-1 truncate text-[12px] font-medium text-[#1c1e21]/80">
                              <Store className="h-3 w-3 shrink-0 text-[#65676b]" />
                              <span className="truncate">{item.providerName || 'Local seller'}</span>
                            </p>
                            <p className="mt-0.5 truncate text-[12px] text-[#65676b]">
                              {item.category || 'General'}
                              <span className="mx-1" aria-hidden="true">·</span>
                              {item.location || 'Local pickup'}
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSave(item.id);
                          }}
                          aria-label={isSaved ? 'Remove from saved' : 'Save listing'}
                          className={`absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full shadow-sm transition ${
                            isSaved
                              ? 'bg-[#1877f2] text-white'
                              : 'bg-white/95 text-[#1c1e21] hover:bg-white'
                          }`}
                        >
                          <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                        </button>

                        {user && item.userId === user.uid && activeTab === 'selling' && (
                          <div className="flex items-center gap-1.5 border-t border-[#e4e6eb] px-3 py-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditListing(item)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-[#e7f3ff] py-1.5 text-xs font-semibold text-[#1877f2] hover:bg-[#dbeafe]"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteListing(item)}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-red-50 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100"
                            >
                              <Trash2 className="h-3 w-3" />
                              Delete
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {activeTab === 'saved' && filteredListings.length > 0 && savedCompanyServices.length > 0 && (
                <div className="mt-8 space-y-3">
                  <h2 className="font-display text-lg font-bold text-[#1c1e21]">
                    Saved company services
                  </h2>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                    {savedCompanyServices.map((svc) => (
                      <article
                        key={`saved-svc-mixed-${svc.source}:${svc.id}`}
                        className="group relative flex flex-col overflow-hidden rounded-lg bg-white transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedService(svc)}
                          className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#e4e6eb]">
                            <ServiceThumbnail
                              src={svc.images[0]}
                              alt={`${svc.companyName} — ${svc.title}`}
                              trade={svc.trade}
                              companyName={svc.companyName}
                              className="transition-transform duration-200 group-hover:scale-[1.03]"
                            />
                          </div>
                          <div className="flex flex-1 flex-col gap-0.5 p-3">
                            <p className="font-display text-[17px] font-bold leading-tight text-[#1c1e21] tabular-nums">
                              {formatServiceRate(svc.rateAmount, svc.rateUnit, svc.rateDisplay, currency)}
                            </p>
                            <h3 className="truncate text-[14px] font-semibold text-[#1c1e21]">
                              {svc.title}
                            </h3>
                            <p className="mt-0.5 truncate text-[12px] text-[#65676b]">
                              {svc.companyName}
                              <span className="mx-1" aria-hidden="true">·</span>
                              {svc.trade}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSaveService(svc);
                          }}
                          aria-label="Remove from saved"
                          className="absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#1877f2] text-white shadow-sm transition"
                        >
                          <Bookmark className="h-4 w-4 fill-current" />
                        </button>
                      </article>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* MOBILE FILTER DRAWER */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative z-10 flex h-full w-[300px] max-w-[88vw] flex-col overflow-visible bg-white shadow-xl">
            <div className="flex shrink-0 justify-end px-4 pt-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21]"
                aria-label="Close filters"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{sidebarContent}</div>
          </div>
        </div>
      )}

      {/* LISTING DETAIL MODAL */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setSelectedListing(null)}
        >
          <div
            className="relative grid max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl md:grid-cols-[1.15fr_1fr]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedListing(null)}
              aria-label="Close listing"
              className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col bg-[#1c1e21]">
              <div className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden md:min-h-[420px]">
                <ListingThumbnail
                  src={selectedListing.images?.[activeListingImageIdx] || selectedListing.images?.[0]}
                  alt={`${selectedListing.title} photo ${activeListingImageIdx + 1}`}
                  category={selectedListing.category}
                />
                {selectedListing.images && selectedListing.images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveListingImageIdx((prev) =>
                          prev === 0 ? selectedListing.images!.length - 1 : prev - 1
                        )
                      }
                      aria-label="Previous photo"
                      className="absolute top-1/2 left-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#1c1e21] shadow-md transition hover:bg-white"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveListingImageIdx((prev) =>
                          prev === selectedListing.images!.length - 1 ? 0 : prev + 1
                        )
                      }
                      aria-label="Next photo"
                      className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#1c1e21] shadow-md transition hover:bg-white"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>
              {selectedListing.images && selectedListing.images.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto bg-black/40 p-2.5">
                  {selectedListing.images.map((imgUrl, idx) => (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => setActiveListingImageIdx(idx)}
                      className={`h-14 w-16 shrink-0 overflow-hidden rounded-md border-2 transition ${
                        idx === activeListingImageIdx
                          ? 'border-[#1877f2]'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`${selectedListing.title} thumbnail ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex max-h-[90vh] flex-col overflow-y-auto p-6">
              <div className="pr-8">
                <h2 className="font-display text-2xl font-bold text-[#1c1e21]">
                  {selectedListing.title}
                </h2>
                <p className="mt-1 font-display text-xl font-bold text-[#1c1e21] tabular-nums">
                  {formatListingPrice(selectedListing, currency)}
                </p>
                <p className="mt-1.5 text-xs text-[#65676b]">
                  {selectedListing.category || 'General'}
                  {selectedListing.condition && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {selectedListing.condition}
                    </>
                  )}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {selectedListing.location || 'Local pickup'}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {formatRelativeDate(selectedListing.createdAt)}
                </p>
              </div>

              <div className="my-5 flex items-center gap-2.5 border-y border-[#e4e6eb] py-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-sm font-bold text-[#1c1e21]">
                  {(selectedListing.providerName || 'S').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#1c1e21]">
                    {selectedListing.providerName || 'Seller'}
                  </p>
                  <p className="text-xs text-[#65676b]">
                    {selectedListing.status === 'sold' ? 'Sold listing' : 'Available now'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSave(selectedListing.id)}
                  className={`ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    savedIds.includes(selectedListing.id)
                      ? 'bg-[#e7f3ff] text-[#1877f2]'
                      : 'bg-[#e4e6eb] text-[#1c1e21] hover:bg-[#d8dadf]'
                  }`}
                >
                  <Bookmark
                    className={`h-3.5 w-3.5 ${
                      savedIds.includes(selectedListing.id) ? 'fill-current' : ''
                    }`}
                  />
                  {savedIds.includes(selectedListing.id) ? 'Saved' : 'Save'}
                </button>
              </div>

              {selectedListing.description && (
                <div className="mb-5">
                  <h3 className="mb-1.5 text-sm font-semibold text-[#1c1e21]">Details</h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#1c1e21]">
                    {selectedListing.description}
                  </p>
                </div>
              )}

              <div className="mt-auto space-y-3 pt-2">
                {user && selectedListing.userId === user.uid ? (
                  <div className="space-y-2">
                    <div className="flex gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEditListing(selectedListing)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                      >
                        <Pencil className="h-4 w-4" />
                        Edit listing
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDeleteListing(selectedListing)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleListingStatus(selectedListing)}
                      className="w-full rounded-lg bg-[#e7f3ff] px-4 py-2 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
                    >
                      {selectedListing.status === 'sold' ? 'Mark as available' : 'Mark as sold'}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSendInquiry} className="space-y-2.5">
                    <label className="block text-sm font-semibold text-[#1c1e21]">
                      Send seller a message
                    </label>
                    <textarea
                      rows={3}
                      value={inquiryMessage}
                      onChange={(e) => setInquiryMessage(e.target.value)}
                      placeholder="Hi, is this still available?"
                      className="w-full rounded-lg border border-[#ced0d4] bg-[#f0f2f5] p-3 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2] focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={sendingInquiry || selectedListing.status === 'sold'}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
                    >
                      {sendingInquiry && <Loader2 className="h-4 w-4 animate-spin" />}
                      {selectedListing.status === 'sold' ? 'Item already sold' : 'Send message'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMPANY SERVICE DETAIL MODAL */}
      {selectedService && (
        <ServiceDetailModal
          service={selectedService}
          isSaved={savedServiceIds.includes(`${selectedService.source}:${selectedService.id}`)}
          isOwner={Boolean(user && selectedService.userId && selectedService.userId === user.uid)}
          currency={currency}
          onClose={() => setSelectedService(null)}
          onToggleSave={() => toggleSaveService(selectedService)}
          onEdit={() => handleOpenEditService(selectedService)}
          onToggleAvailability={() => void handleToggleServiceAvailability(selectedService)}
          onDelete={() => requestDeleteService(selectedService)}
          onSendHireRequest={(msg) => handleSendHireRequest(selectedService, msg)}
          sendingRequest={sendingServiceRequest}
        />
      )}

      {/* COMPANY PAGE DETAIL MODAL */}
      {selectedCompanyPage && (
        <CompanyPageDetailModal
          page={selectedCompanyPage}
          isOwner={Boolean(user && selectedCompanyPage.userId && selectedCompanyPage.userId === user.uid)}
          services={allCompanyServices.filter(
            (svc) =>
              (selectedCompanyPage.userId && svc.userId === selectedCompanyPage.userId) ||
              svc.companyName.toLowerCase() === selectedCompanyPage.companyName.toLowerCase()
          )}
          vacancyCount={
            vacancies.filter(
              (vac) =>
                (selectedCompanyPage.userId && vac.userId === selectedCompanyPage.userId) ||
                vac.companyName.toLowerCase() === selectedCompanyPage.companyName.toLowerCase()
            ).length
          }
          currency={currency}
          onClose={() => setSelectedCompanyPage(null)}
          onEdit={() => handleOpenEditCompanyPage(selectedCompanyPage)}
          onDelete={() => requestDeleteCompanyPage(selectedCompanyPage)}
          onSelectService={(svc) => {
            setSelectedCompanyPage(null);
            setSelectedService(svc);
          }}
          onViewVacancies={() => {
            const targetCompany = selectedCompanyPage.companyName;
            setSelectedCompanyPage(null);
            setVacancyCompanyFilter(targetCompany);
            setActiveTab('vacancies');
          }}
          onPostVacancy={() => handleOpenPostVacancy(selectedCompanyPage)}
        />
      )}

      {/* JOB VACANCY DETAIL MODAL */}
      {selectedVacancy && (
        <VacancyDetailModal
          vacancy={selectedVacancy}
          isOwner={Boolean(user && selectedVacancy.userId && selectedVacancy.userId === user.uid)}
          currency={currency}
          sendingApplication={sendingVacancyApplication}
          onClose={() => setSelectedVacancy(null)}
          onEdit={() => handleOpenEditVacancy(selectedVacancy)}
          onToggleOpen={() => void handleToggleVacancyOpen(selectedVacancy)}
          onDelete={() => requestDeleteVacancy(selectedVacancy)}
          onApply={(msg) => handleApplyToVacancy(selectedVacancy, msg)}
        />
      )}

      {/* CREATE / EDIT JOB VACANCY MODAL */}
      {vacancyFormOpen && (
        <VacancyFormModal
          defaultEmail={user?.email || ''}
          editingVacancy={editingVacancy}
          prefillCompany={prefillVacancyCompany}
          knownLocations={knownLocations}
          currency={currency}
          saving={savingVacancy}
          onClose={() => {
            setEditingVacancy(null);
            setPrefillVacancyCompany(null);
            setVacancyFormOpen(false);
          }}
          onSubmit={handleSaveVacancy}
          onError={(msg) => showToast('err', msg)}
        />
      )}

      {/* CREATE / EDIT COMPANY PAGE MODAL */}
      {companyFormOpen && (
        <CompanyPageFormModal
          defaultEmail={user?.email || ''}
          editingPage={editingCompanyPage}
          knownLocations={knownLocations}
          saving={savingCompanyPage}
          onClose={() => {
            setEditingCompanyPage(null);
            setCompanyFormOpen(false);
          }}
          onSubmit={handleSaveCompanyPage}
          onError={(msg) => showToast('err', msg)}
        />
      )}

      {/* ADD / EDIT COMPANY SERVICE MODAL */}
      {addServiceOpen && (
        <AddServiceModal
          defaultEmail={user?.email || ''}
          defaultTrade={selectedTrade !== 'all' ? selectedTrade : undefined}
          editingService={editingService}
          knownLocations={knownLocations}
          currency={currency}
          publishing={publishingService}
          onClose={() => {
            setEditingService(null);
            setAddServiceOpen(false);
          }}
          onSubmit={handlePublishService}
          onError={(msg) => showToast('err', msg)}
        />
      )}

      {/* CREATE / EDIT LISTING MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          onClick={() => {
            resetCreateForm();
            setCreateOpen(false);
          }}
        >
          <form
            onSubmit={handlePublishListing}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between border-b border-[#e4e6eb] pb-3.5">
              <h2 className="font-display text-xl font-bold text-[#1c1e21]">
                {editingListing ? 'Edit listing' : 'Create new listing'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  resetCreateForm();
                  setCreateOpen(false);
                }}
                aria-label="Close modal"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Multi-Photo Upload (Up to 4 images) */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#65676b]">
                    Listing photos ({newImages.length}/4)
                  </label>
                  <span className="text-[11px] text-[#65676b]">Up to 4 images · First photo is cover</span>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleSelectImage}
                  className="hidden"
                />

                {newImages.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#ced0d4] bg-[#f0f2f5] transition hover:border-[#1877f2]"
                    style={{ minHeight: '150px' }}
                  >
                    <div className="flex flex-col items-center gap-2 py-8 text-[#65676b]">
                      <ImagePlus className="h-8 w-8" />
                      <span className="text-sm font-semibold text-[#1c1e21]">Add up to 4 photos</span>
                      <span className="text-xs">Select multiple images at once or add one by one</span>
                    </div>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {newImages.map((img, idx) => (
                      <div
                        key={img.id}
                        className="group relative aspect-square overflow-hidden rounded-xl border border-[#e4e6eb] bg-[#f0f2f5]"
                      >
                        <img
                          src={img.preview}
                          alt={`Listing photo ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            Cover
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveListingImage(img.id)}
                          aria-label={`Remove photo ${idx + 1}`}
                          className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-red-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {newImages.length < 4 && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#ced0d4] bg-[#f0f2f5] text-[#65676b] transition hover:border-[#1877f2] hover:text-[#1877f2]"
                      >
                        <ImagePlus className="h-6 w-6" />
                        <span className="text-[11px] font-semibold">Add photo</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="What are you selling?"
                  className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                    Price ({currency.symbol} {currency.code})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={newCategory === 'Free Stuff'}
                    value={newCategory === 'Free Stuff' ? '0' : newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#1877f2] disabled:bg-[#f0f2f5]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#65676b]">Condition</label>
                  <select
                    value={newCondition}
                    onChange={(e) => setNewCondition(e.target.value)}
                    className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                  >
                    {CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#65676b]">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                  >
                    {CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#65676b]">Location</label>
                  <LocationAutocomplete
                    value={newLocation}
                    onChange={setNewLocation}
                    knownLocations={knownLocations}
                    placeholder="City or neighborhood"
                    ariaLabel="Listing location"
                    inputClassName="py-2.5"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">Description</label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Share details, pickup times, or condition notes."
                  className="w-full rounded-lg border border-[#ced0d4] p-3 text-sm outline-none focus:border-[#1877f2]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    resetCreateForm();
                    setCreateOpen(false);
                  }}
                  className="rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={publishing}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
                >
                  {publishing && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingListing ? 'Save changes' : 'Publish listing'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ACCOUNT & SUPABASE AUTH MODAL */}
      {accountOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setAccountOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#e4e6eb] pb-3.5">
              <div>
                <p className="font-display text-lg font-extrabold tracking-tight text-[#3f0b0e]">
                  NewGiGs
                </p>
                <h2 className="font-display text-sm font-semibold text-[#65676b]">
                  {user ? 'Account' : authMode === 'signup' ? 'Create your account' : 'Sign in to your account'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAccountOpen(false)}
                aria-label="Close account dialog"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {user ? (
              <div className="space-y-4">
                <div className="flex items-center gap-3 rounded-xl bg-[#f0f2f5] p-3.5">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1877f2] text-base font-bold text-white">
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1c1e21]">
                      {user.displayName || user.email}
                    </p>
                    <p className="truncate text-xs text-[#65676b]">{user.email}</p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div className="grid grid-cols-2 rounded-lg bg-[#f0f2f5] p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setAuthMode('signin')}
                    className={`rounded-md py-2 transition ${
                      authMode === 'signin'
                        ? 'bg-white text-[#1c1e21] shadow-xs'
                        : 'text-[#65676b]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`rounded-md py-2 transition ${
                      authMode === 'signup'
                        ? 'bg-white text-[#1c1e21] shadow-xs'
                        : 'text-[#65676b]'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                />

                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
                >
                  {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {authMode === 'signin' ? 'Sign in' : 'Create account'}
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full rounded-lg border border-[#ced0d4] bg-white px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#f0f2f5] disabled:opacity-50"
                >
                  Continue with Google
                </button>
              </form>
            )}

            {authMessage && (
              <p
                className={`mt-3 text-xs font-medium ${
                  authMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {authMessage.text}
              </p>
            )}

            <div className="mt-5 border-t border-[#e4e6eb] pt-3.5">
              <label className="mb-1.5 block text-xs font-semibold text-[#65676b]">
                Country currency
              </label>
              <select
                value={currency.code}
                onChange={(e) => {
                  const next = buildCurrencyInfo(e.target.value);
                  saveCurrencyOverride(next.code);
                  setCurrency(next);
                  showToast('ok', `Currency set to ${next.code} (${next.symbol}).`);
                }}
                aria-label="Select currency"
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-xs text-[#1c1e21] outline-none focus:border-[#1877f2]"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.countryName} — {c.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#e4e6eb] pt-3.5 text-xs text-[#65676b]">
              <span className="truncate pr-3 font-mono">{activeHost || 'Supabase'}</span>
              <span className="inline-flex shrink-0 items-center gap-1 font-medium">
                {connStatus === 'connected' ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Connected
                  </>
                ) : connStatus === 'error' ? (
                  <>
                    <XCircle className="h-3.5 w-3.5 text-red-600" /> Offline
                  </>
                ) : (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking
                  </>
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* SERIOUS DELETE CONFIRMATION POP-UP */}
      {pendingDelete && (
        <DeleteConfirmModal
          itemType={pendingDelete.type}
          itemTitle={pendingDelete.title}
          deleting={deletingItem}
          onConfirm={() => void handleExecuteDelete()}
          onCancel={() => {
            if (!deletingItem) setPendingDelete(null);
          }}
        />
      )}

      {/* CONGRATULATION POP-UP */}
      {successPopup && (
        <SuccessPopup
          heading={successPopup.heading}
          subtitle={successPopup.subtitle}
          title={successPopup.title}
          actionLabel={successPopup.actionLabel}
          onAction={successPopup.onAction}
          onClose={() => setSuccessPopup(null)}
        />
      )}

      {/* TOAST FEEDBACK */}
      {toast && (
        <div
          className={`fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
            toast.type === 'ok' ? 'bg-[#1c1e21]' : 'bg-red-600'
          }`}
        >
          {toast.type === 'ok' ? <Check className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4" />}
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
