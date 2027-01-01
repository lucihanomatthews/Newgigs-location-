import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  Briefcase,
  Building2,
  ChevronRight,
  ClipboardList,
  Loader2,
  MapPin,
  Plus,
  Wrench,
  X,
} from 'lucide-react';
import {
  collection,
  db,
  doc,
  getDoc,
  onSnapshot,
  type AppAuthUser,
} from '../lib/supabaseData';
import { play3DBellSound, unlockAudioContext } from '../lib/sounds';
import { formatCurrencyText, toNormalizedUsdValue } from '../lib/currency';
import { useUserCurrency } from '../hooks/useUserCurrency';
import { isRecordSafe } from '../lib/privacyAndSafety';

interface VacancyHighlight {
  id: string;
  title: string;
  companyName: string;
  category: string;
  location: string;
  salary: string;
  currencyCode?: string;
  timestampMs: number;
  createdAt?: string;
  isNewSinceLastVisit: boolean;
}

interface HighPayGigHighlight {
  id: string;
  title: string;
  posterName: string;
  category: string;
  location: string;
  pay: string;
  currencyCode?: string;
  payAmount: number;
  timestampMs: number;
  createdAt?: string;
  isNewSinceLastVisit: boolean;
}

interface WelcomeBackPopupProps {
  user: AppAuthUser;
  open: boolean;
  onClose: () => void;
  onNavigateTab: (tab: 'vacancies' | 'gigs') => void;
  onCreateVacancy?: () => void;
  onCreateGig?: () => void;
}

const LAST_VISIT_STORAGE_PREFIX = 'casually_last_visit_';

export function recordLastVisitTimestamp(uid: string | undefined | null): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${LAST_VISIT_STORAGE_PREFIX}${uid}`,
      new Date().toISOString()
    );
  } catch {
    // Ignore storage errors
  }
}

function readPreviousVisitMs(uid: string): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LAST_VISIT_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : null;
  } catch {
    return null;
  }
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Recent';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Recent';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return '1d ago';
  return `${diffDays}d ago`;
}

function getFallbackEmailName(email: string): string {
  const local = email.split('@')[0] || '';
  const cleaned = local.replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function WelcomeBackPopup({
  user,
  open,
  onClose,
  onNavigateTab,
  onCreateVacancy,
  onCreateGig,
}: WelcomeBackPopupProps) {
  const userCurrency = useUserCurrency();
  const [userDocLoaded, setUserDocLoaded] = useState(false);
  const [listingsLoaded, setListingsLoaded] = useState(false);
  const [userProfileType, setUserProfileType] = useState('');
  const [listingsDocs, setListingsDocs] = useState<Array<{ id: string; raw: any }>>([]);
  const [ownServiceName, setOwnServiceName] = useState('');
  const [ownUserDocName, setOwnUserDocName] = useState('');
  const previousVisitMsRef = useRef<number | null>(null);
  const capturedUidRef = useRef<string | null>(null);
  const chimedForOpenRef = useRef(false);

  const loading = !userDocLoaded || !listingsLoaded;

  // Play 3D bell sound whenever the welcome pop-up opens
  useEffect(() => {
    if (open && !chimedForOpenRef.current) {
      chimedForOpenRef.current = true;
      unlockAudioContext();
      play3DBellSound();
    } else if (!open) {
      chimedForOpenRef.current = false;
    }
  }, [open]);

  // Capture the user's previous visit timestamp once per sign-in/open, then stamp now
  useEffect(() => {
    if (!user?.uid) {
      capturedUidRef.current = null;
      previousVisitMsRef.current = null;
      return;
    }
    if (capturedUidRef.current !== user.uid) {
      capturedUidRef.current = user.uid;
      previousVisitMsRef.current = readPreviousVisitMs(user.uid);
      recordLastVisitTimestamp(user.uid);
    }
  }, [user?.uid]);

  // Keep last-visit timestamp up to date when the user leaves/hides the page
  useEffect(() => {
    if (!user?.uid) return;
    const handleLeave = () => {
      recordLastVisitTimestamp(user.uid);
    };
    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);
    return () => {
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
    };
  }, [user?.uid]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  // Load user's profile / service name + live marketListings while popup is open
  useEffect(() => {
    if (!open || !user?.uid) {
      setUserProfileType('');
      setOwnUserDocName('');
      return;
    }
    let active = true;
    setUserDocLoaded(false);
    setListingsLoaded(false);

    getDoc(doc(db, 'users', user.uid))
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data();
          const pt =
            typeof data?.profileType === 'string'
              ? data.profileType.trim().toLowerCase()
              : '';
          setUserProfileType(pt);
          const bpName =
            typeof data?.businessProfile?.businessName === 'string'
              ? data.businessProfile.businessName.trim()
              : '';
          const directName =
            typeof data?.businessName === 'string'
              ? data.businessName.trim()
              : typeof data?.displayName === 'string'
                ? data.displayName.trim()
                : typeof data?.name === 'string'
                  ? data.name.trim()
                  : '';
          setOwnUserDocName(bpName || directName);
        } else {
          setUserProfileType('');
          setOwnUserDocName('');
        }
        setUserDocLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setUserDocLoaded(true);
      });

    const unsubServices = onSnapshot(collection(db, 'services'), (snap) => {
      if (!active) return;
      let foundServiceName = '';
      snap.docs.forEach((d) => {
        if (foundServiceName) return;
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        const ownerId =
          typeof raw.userId === 'string'
            ? raw.userId
            : typeof raw.user_id === 'string'
              ? raw.user_id
              : '';
        if (ownerId === user.uid) {
          const sName =
            typeof raw.serviceName === 'string' && raw.serviceName.trim()
              ? raw.serviceName.trim()
              : typeof raw.title === 'string' && raw.title.trim()
                ? raw.title.trim()
                : '';
          if (sName) foundServiceName = sName;
        }
      });
      setOwnServiceName(foundServiceName);
    });

    const unsubListings = onSnapshot(collection(db, 'marketListings'), (snap) => {
      if (!active) return;
      const docs: Array<{ id: string; raw: any }> = [];
      snap.docs.forEach((d) => {
        const raw = d.data();
        if (raw && typeof raw === 'object') {
          docs.push({ id: d.id, raw });
        }
      });
      setListingsDocs(docs);
      setListingsLoaded(true);
    });

    return () => {
      active = false;
      unsubServices();
      unsubListings();
    };
  }, [open, user?.uid]);

  const {
    greetingName,
    recentVacancies,
    highPayGigs,
    totalNewVacancies,
    totalAvailableGigs,
    topGigPayLabel,
    hasOwnBusinessListing,
  } = useMemo(() => {
    const prevVisitMs = previousVisitMsRef.current;
    const recentWindowMs = Date.now() - 48 * 60 * 60 * 1000;
    const vacancies: VacancyHighlight[] = [];
    const gigs: HighPayGigHighlight[] = [];
    let ownListingName = '';
    let ownsBusinessListing = false;

    for (const { id, raw } of listingsDocs) {
      if (!isRecordSafe(raw)) continue;
      const type = typeof raw.type === 'string' ? raw.type : '';
      const ownerId =
        typeof raw.userId === 'string'
          ? raw.userId
          : typeof raw.user_id === 'string'
            ? raw.user_id
            : '';

      if (ownerId === user.uid) {
        if (type === 'business') {
          ownsBusinessListing = true;
        }
        if (!ownListingName) {
          if (type === 'business' && typeof raw.businessName === 'string' && raw.businessName.trim()) {
            ownListingName = raw.businessName.trim();
          } else if (type === 'seeker' && typeof raw.name === 'string' && raw.name.trim()) {
            ownListingName = raw.name.trim();
          } else if (typeof raw.posterName === 'string' && raw.posterName.trim()) {
            ownListingName = raw.posterName.trim();
          }
        }
      }

      // Skip user's own listings
      if (ownerId && ownerId === user.uid) continue;

      // Explicitly exclude Businesses from "what you might have missed"
      if (type === 'business') continue;

      const iso =
        typeof raw.updatedAt === 'string'
          ? raw.updatedAt
          : typeof raw.createdAt === 'string'
            ? raw.createdAt
            : '';
      const parsedMs = iso ? new Date(iso).getTime() : 0;
      const timestampMs = Number.isFinite(parsedMs) ? parsedMs : 0;
      const isNewSinceLastVisit =
        prevVisitMs !== null
          ? timestampMs > prevVisitMs
          : timestampMs > recentWindowMs;

      if (
        type === 'vacancy' &&
        String(raw.employmentType || '').toLowerCase() === 'permanent'
      ) {
        const title = typeof raw.title === 'string' ? raw.title.trim() : '';
        const description =
          typeof raw.description === 'string' ? raw.description.trim() : '';
        if (!title && !description) continue;

        vacancies.push({
          id,
          title: title || 'Permanent Vacancy',
          companyName:
            typeof raw.companyName === 'string' && raw.companyName.trim()
              ? raw.companyName.trim()
              : typeof raw.posterName === 'string'
                ? raw.posterName.trim()
                : '',
          category: typeof raw.category === 'string' ? raw.category.trim() : '',
          location: typeof raw.location === 'string' ? raw.location.trim() : '',
          salary:
            typeof raw.salary === 'string' && raw.salary.trim()
              ? raw.salary.trim()
              : typeof raw.pay === 'string'
                ? raw.pay.trim()
                : '',
          currencyCode: typeof raw.currencyCode === 'string' ? raw.currencyCode : undefined,
          timestampMs,
          createdAt: iso || undefined,
          isNewSinceLastVisit,
        });
      } else if (type === 'gig') {
        if (raw.completed === true || raw.hidden === true || raw.status === 'completed') {
          continue;
        }
        const title = typeof raw.title === 'string' ? raw.title.trim() : '';
        const description =
          typeof raw.description === 'string' ? raw.description.trim() : '';
        if (!title && !description) continue;

        const pay = typeof raw.pay === 'string' ? raw.pay.trim() : '';
        const rawCurrencyCode =
          typeof raw.currencyCode === 'string' ? raw.currencyCode : undefined;
        gigs.push({
          id,
          title: title || 'GiG',
          posterName: typeof raw.posterName === 'string' ? raw.posterName.trim() : '',
          category: typeof raw.category === 'string' ? raw.category.trim() : '',
          location: typeof raw.location === 'string' ? raw.location.trim() : '',
          pay,
          currencyCode: rawCurrencyCode,
          payAmount: toNormalizedUsdValue(pay, rawCurrencyCode),
          timestampMs,
          createdAt: iso || undefined,
          isNewSinceLastVisit,
        });
      }
    }

    vacancies.sort((a, b) => b.timestampMs - a.timestampMs);

    gigs.sort((a, b) => {
      if (b.payAmount !== a.payAmount) return b.payAmount - a.payAmount;
      if (Boolean(b.pay) !== Boolean(a.pay)) return b.pay ? 1 : -1;
      return b.timestampMs - a.timestampMs;
    });

    const resolvedName =
      (user.displayName && user.displayName.trim()) ||
      ownUserDocName ||
      ownServiceName ||
      ownListingName ||
      getFallbackEmailName(user.email || '');

    const newVacancyCount = vacancies.filter((v) => v.isNewSinceLastVisit).length;
    const topGig = gigs[0];

    return {
      greetingName: resolvedName,
      recentVacancies: vacancies.slice(0, 3),
      highPayGigs: gigs.slice(0, 3),
      totalNewVacancies: newVacancyCount > 0 ? newVacancyCount : vacancies.length,
      totalAvailableGigs: gigs.length,
      topGigPayLabel: topGig?.pay
        ? formatCurrencyText(topGig.pay, userCurrency, topGig.currencyCode)
        : '',
      hasOwnBusinessListing: ownsBusinessListing,
    };
  }, [listingsDocs, ownServiceName, ownUserDocName, user.displayName, user.email, user.uid, userCurrency]);

  if (!open) return null;

  const isBusinessUser =
    userProfileType === 'business' ||
    (userProfileType !== 'seeker' && userProfileType !== 'service' && hasOwnBusinessListing);
  const hasVacancies = recentVacancies.length > 0;
  const hasGigs = highPayGigs.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-back-title"
      onClick={onClose}
      className="fixed inset-0 z-[45] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
      >
        {/* Executive Header */}
        <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300 shadow-inner">
                {!loading && isBusinessUser ? (
                  <Building2 className="h-5 w-5" strokeWidth={2.1} />
                ) : (
                  <BellRing className="h-5 w-5" strokeWidth={2.1} />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-emerald-300/90 uppercase">
                  {loading
                    ? 'Casually'
                    : isBusinessUser
                      ? 'Casually · Business Welcome'
                      : 'Casually · Activity Briefing'}
                </p>
                <h2
                  id="welcome-back-title"
                  className="font-display mt-0.5 break-words text-lg font-bold leading-snug tracking-tight text-white"
                >
                  {greetingName ? `Welcome back, ${greetingName}` : 'Welcome back to Casually'}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  {loading
                    ? 'Preparing your welcome...'
                    : isBusinessUser
                      ? 'Welcome back to the app! Would you like to create a Vacancy or GiG post today?'
                      : 'Catch up on new recent vacancies and available high-pay GiGs while you were away.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close welcome message"
              title="Close"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!loading && !isBusinessUser && (hasGigs || hasVacancies) && (
            <div className="mt-4 grid grid-cols-2 divide-x divide-white/10 rounded-xl border border-white/10 bg-white/5 px-1 py-2.5">
              <div className="px-3">
                <p className="text-[10px] font-medium tracking-wide text-slate-300 uppercase">
                  Available GiGs
                </p>
                <p className="mt-0.5 flex items-baseline gap-1.5 text-sm font-bold tabular-nums text-white">
                  <span>{totalAvailableGigs}</span>
                  {topGigPayLabel && (
                    <span className="text-[11px] font-semibold text-emerald-300">
                      Top {topGigPayLabel}
                    </span>
                  )}
                </p>
              </div>
              <div className="px-3">
                <p className="text-[10px] font-medium tracking-wide text-slate-300 uppercase">
                  Recent Vacancies
                </p>
                <p className="mt-0.5 flex items-baseline gap-1.5 text-sm font-bold tabular-nums text-white">
                  <span>{totalNewVacancies}</span>
                  <span className="text-[11px] font-medium text-slate-300">
                    Permanent
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-5">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs font-medium text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
              <span>Loading your workspace...</span>
            </div>
          ) : isBusinessUser ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onCreateVacancy) {
                    onCreateVacancy();
                  } else {
                    onNavigateTab('vacancies');
                  }
                }}
                className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-sm active:scale-[0.99]"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                    <ClipboardList className="h-5 w-5" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="font-display text-sm font-bold text-slate-900">
                        Create a Vacancy
                      </p>
                      <Plus className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2.5} />
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      Post a permanent job opening. It will appear in the Vacancies feature for applicants.
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onCreateGig) {
                    onCreateGig();
                  } else {
                    onNavigateTab('gigs');
                  }
                }}
                className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-sm active:scale-[0.99]"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
                    <Wrench className="h-5 w-5" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="font-display text-sm font-bold text-slate-900">
                        Create a GiG Post
                      </p>
                      <Plus className="h-3.5 w-3.5 text-emerald-600" strokeWidth={2.5} />
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                      Post a casual or contract job. It will appear in the GiGs feature right away.
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
              </button>

              <p className="px-1 pt-1 text-center text-[11px] leading-relaxed text-slate-500">
                Or close this pop-up to browse Casually and post anytime from the Vacancies or GiGs tabs.
              </p>
            </div>
          ) : !hasVacancies && !hasGigs ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5 text-center shadow-xs">
              <p className="font-display text-sm font-bold text-slate-900">
                You&apos;re all caught up
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Browse active GiGs or explore permanent Vacancies whenever you&apos;re ready.
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('gigs');
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Browse GiGs</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateTab('vacancies');
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  <span>Vacancies</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* High-Pay GiGs Section */}
              {hasGigs && (
                <section aria-labelledby="welcome-gigs-heading">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-100 text-emerald-700">
                        <Wrench className="h-3 w-3" strokeWidth={2.4} />
                      </span>
                      <h3
                        id="welcome-gigs-heading"
                        className="font-display text-xs font-bold tracking-wide text-slate-900 uppercase"
                      >
                        Available High-Pay GiGs
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateTab('gigs');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 transition hover:text-emerald-800 hover:underline"
                    >
                      <span>View all</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {highPayGigs.map((gig) => (
                      <button
                        key={gig.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateTab('gigs');
                        }}
                        className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 text-left shadow-xs transition hover:border-emerald-400 hover:shadow-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="break-words text-xs font-bold text-slate-900">
                              {gig.title}
                            </p>
                            {gig.isNewSinceLastVisit && (
                              <span className="shrink-0 text-[10px] font-bold tracking-wide text-emerald-700 uppercase">
                                · New
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                            {gig.category && <span>{gig.category}</span>}
                            {gig.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                <span>{gig.location}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                            <p className="text-xs font-extrabold tabular-nums text-emerald-700">
                              {gig.pay
                                ? formatCurrencyText(gig.pay, userCurrency, gig.currencyCode)
                                : 'Open'}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {formatRelativeTime(gig.createdAt)}
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* New Recent Vacancies Section */}
              {hasVacancies && (
                <section aria-labelledby="welcome-vacancies-heading">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-md bg-slate-200/80 text-slate-800">
                        <ClipboardList className="h-3 w-3" strokeWidth={2.4} />
                      </span>
                      <h3
                        id="welcome-vacancies-heading"
                        className="font-display text-xs font-bold tracking-wide text-slate-900 uppercase"
                      >
                        New Recent Vacancies
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateTab('vacancies');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 transition hover:text-emerald-800 hover:underline"
                    >
                      <span>View all</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    {recentVacancies.map((vac) => (
                      <button
                        key={vac.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateTab('vacancies');
                        }}
                        className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 text-left shadow-xs transition hover:border-emerald-400 hover:shadow-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="break-words text-xs font-bold text-slate-900">
                              {vac.title}
                            </p>
                            {vac.isNewSinceLastVisit && (
                              <span className="shrink-0 text-[10px] font-bold tracking-wide text-emerald-700 uppercase">
                                · New
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                            {vac.companyName && (
                              <span className="inline-flex items-center gap-1">
                                <Briefcase className="h-3 w-3 shrink-0 text-slate-400" />
                                <span>{vac.companyName}</span>
                              </span>
                            )}
                            {vac.location && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                                <span>{vac.location}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                            <p className="text-xs font-bold tabular-nums text-emerald-700">
                              {vac.salary
                                ? formatCurrencyText(vac.salary, userCurrency, vac.currencyCode)
                                : 'Permanent'}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-400">
                              {formatRelativeTime(vac.createdAt)}
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Executive Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200/80 bg-white px-5 py-3.5">
          <span className="text-[11px] font-medium text-slate-400">
            Press Esc to dismiss
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-slate-900 px-6 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 active:scale-[0.98]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
