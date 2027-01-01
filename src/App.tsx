import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Briefcase,
  Building2,
  Check,
  ClipboardList,
  CreditCard,
  Eye,
  EyeOff,
  HelpCircle,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Search,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  db,
  doc,
  getDoc,
  onAuthStateChanged,
  onSnapshot,
  setDoc,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  type AppAuthUser,
} from './lib/supabaseData';
import { ToolsWallpaper } from './components/ToolsWallpaper';
import { usePlatformBilling } from './hooks/usePlatformBilling';
import {
  computeUserBillingState,
  TRIAL_DURATION_DAYS,
} from './lib/subscriptionBilling';
import { SubscriptionPaymentModal } from './components/SubscriptionPaymentModal';
import { HireServicesView } from './components/HireServicesView';
import { BusinessView } from './components/BusinessView';
import { GigsView } from './components/GigsView';
import { VacanciesView } from './components/VacanciesView';
import { SeekersView } from './components/SeekersView';
import { GigRequestPopup } from './components/GigRequestPopup';
import { LegalTermsModal, type LegalTab } from './components/LegalTermsModal';
import { HelpAboutModal } from './components/HelpAboutModal';
import { ShareAppModal } from './components/ShareAppModal';
import { NewUserOnboardingModal } from './components/NewUserOnboardingModal';
import { LogoutShareReminderModal } from './components/LogoutShareReminderModal';
import { AdminDashboard } from './components/AdminDashboard';
import { useUserCurrency } from './hooks/useUserCurrency';
import { TradeFilterDropdown } from './components/TradeFilterDropdown';
import { BUSINESS_WORK_TRADES } from './data/casualGigTypes';
import {
  EMPTY_LOCATION_FILTER,
  LocationFilterDropdown,
  type LocationFilterValue,
} from './components/LocationFilterDropdown';
import { FeatureInfoButton } from './components/FeatureInfoButton';
import { WelcomeSlideshow } from './components/WelcomeSlideshow';
import {
  recordLastVisitTimestamp,
  WelcomeBackPopup,
} from './components/WelcomeBackPopup';
import {
  NotificationBellButton,
  NotificationPopover,
} from './components/NotificationBell';
import {
  markUserOffline,
  useOnlineUsersMap,
  usePresenceHeartbeat,
} from './hooks/usePresence';
import { useNotifications } from './hooks/useNotifications';
import { useUserRatings } from './hooks/useUserRatings';
import {
  isBellSoundEnabled,
  isClickSoundEnabled,
  playBellSound,
  playClickSound,
  setBellSoundEnabled,
  setClickSoundEnabled,
  unlockAudioContext,
} from './lib/sounds';

type NavTab = 'seekers' | 'vacancies' | 'gigs' | 'services' | 'business';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'seekers', label: 'Seekers', icon: Users },
  { id: 'vacancies', label: 'Vacancies', icon: ClipboardList },
  { id: 'gigs', label: 'GiGs', icon: Wrench },
  { id: 'services', label: 'Hire Services', icon: Briefcase },
  { id: 'business', label: 'Business', icon: Building2 },
];

function isDirectJoinLink(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    if (cleanPath === '/join') return true;
    const params = new URLSearchParams(window.location.search);
    return params.has('join') || params.has('invite');
  } catch {
    return false;
  }
}

export default function App() {
  const [invitedToJoin] = useState<boolean>(() => isDirectJoinLink());
  const userCurrency = useUserCurrency();
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab | null>(null);
  const [userProfileType, setUserProfileType] = useState<string>('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddServiceModal, setShowAddServiceModal] = useState(false);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [showAddBusinessModal, setShowAddBusinessModal] = useState(false);
  const [businessModalOpen, setBusinessModalOpen] = useState(false);
  const [showAddGigModal, setShowAddGigModal] = useState(false);
  const [gigModalOpen, setGigModalOpen] = useState(false);
  const [showAddVacancyModal, setShowAddVacancyModal] = useState(false);
  const [vacancyModalOpen, setVacancyModalOpen] = useState(false);
  const [showAddSeekerModal, setShowAddSeekerModal] = useState(false);
  const [seekerModalOpen, setSeekerModalOpen] = useState(false);
  const [selectedTrades, setSelectedTrades] = useState<Record<NavTab, string>>({
    seekers: 'All',
    vacancies: 'All',
    gigs: 'All',
    services: 'All',
    business: 'All',
  });
  const [selectedLocations, setSelectedLocations] = useState<
    Record<NavTab, LocationFilterValue>
  >({
    seekers: EMPTY_LOCATION_FILTER,
    vacancies: EMPTY_LOCATION_FILTER,
    gigs: EMPTY_LOCATION_FILTER,
    services: EMPTY_LOCATION_FILTER,
    business: EMPTY_LOCATION_FILTER,
  });
  const [clickSoundOn, setClickSoundOn] = useState<boolean>(() => isClickSoundEnabled());
  const [bellSoundOn, setBellSoundOn] = useState<boolean>(() => isBellSoundEnabled());
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [pendingInboxOpen, setPendingInboxOpen] = useState<{
    seekerListingId: string;
    peerId?: string;
    peerName?: string;
  } | null>(null);
  const [showIntro, setShowIntro] = useState(
    () => !isDirectJoinLink() && !localStorage.getItem('osm_current_auth_user')
  );
  const [showOnboardingModal, setShowOnboardingModal] = useState(false);
  const [onboardingNotice, setOnboardingNotice] = useState<{ title: string; text: string } | null>(null);
  const [introClosing, setIntroClosing] = useState(false);
  const [welcomeBackOpen, setWelcomeBackOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalTab>('terms');
  const [helpAboutOpen, setHelpAboutOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [logoutReminderOpen, setLogoutReminderOpen] = useState(false);
  const [adminDashboardOpen, setAdminDashboardOpen] = useState(false);
  const [userDocData, setUserDocData] = useState<Record<string, any> | null>(null);
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [termsRequiredForUser, setTermsRequiredForUser] = useState(false);
  const [savingTermsAgreement, setSavingTermsAgreement] = useState(false);
  const welcomeShownForUidRef = useRef<string | null>(null);
  const trialBackfilledUidRef = useRef<string | null>(null);
  const justSignedUpRef = useRef(false);
  const isAdmin = Boolean(
    user?.email && user.email.trim().toLowerCase() === 'lucihanomatthews@gmail.com'
  );
  const { settings: platformBillingSettings } = usePlatformBilling(Boolean(user));
  const billingState = computeUserBillingState(
    userDocData,
    platformBillingSettings,
    isAdmin
  );
  const paymentGateActive = Boolean(
    user &&
      !showIntro &&
      !showOnboardingModal &&
      !termsRequiredForUser &&
      billingState.requiresPaymentGate
  );
  const anyModalOpen =
    serviceModalOpen ||
    businessModalOpen ||
    gigModalOpen ||
    vacancyModalOpen ||
    seekerModalOpen ||
    settingsOpen ||
    adminDashboardOpen ||
    subscriptionModalOpen ||
    paymentGateActive;

  usePresenceHeartbeat(user);
  const onlineUsers = useOnlineUsersMap(Boolean(user));
  const userRatings = useUserRatings(Boolean(user));
  const { notifications, unreadCount, markAllRead, clearAll, clearSelected } = useNotifications(user);

  useEffect(() => {
    const handleUnlock = () => {
      unlockAudioContext();
    };
    const handleGlobalClick = (e: MouseEvent) => {
      unlockAudioContext();
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button, a, [role="button"], input[type="checkbox"], input[type="radio"], select, summary'
      ) as HTMLElement | null;
      if (!interactive) return;
      if (interactive.dataset.noGlobalClickSound === 'true') return;
      if ((interactive as HTMLButtonElement | HTMLInputElement).disabled) return;
      playClickSound();
    };

    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    window.addEventListener('click', handleGlobalClick);
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
      window.removeEventListener('click', handleGlobalClick);
    };
  }, []);

  useEffect(() => {
    if (anyModalOpen || activeTab === null) {
      setNotificationsOpen(false);
    }
  }, [anyModalOpen, activeTab]);

  useEffect(() => {
    if (!settingsOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !helpAboutOpen &&
        !legalModalOpen &&
        !shareModalOpen &&
        !subscriptionModalOpen
      ) {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [settingsOpen, helpAboutOpen, legalModalOpen, shareModalOpen, subscriptionModalOpen]);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(null, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setShowIntro(false);
        setActiveTab((prev) => prev ?? 'gigs');
      } else {
        setUserProfileType('');
        setUserDocData(null);
        setSubscriptionModalOpen(false);
        trialBackfilledUidRef.current = null;
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!user?.uid) {
      setUserDocData(null);
      setUserProfileType('');
      trialBackfilledUidRef.current = null;
      return;
    }
    let active = true;
    const unsub = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      if (!active) return;
      const data = snap.exists() ? (snap.data() as Record<string, any>) : null;
      setUserDocData(data);
      const pt =
        typeof data?.profileType === 'string'
          ? data.profileType.trim().toLowerCase()
          : '';
      setUserProfileType(pt);
      if (!data?.onboardingCompleted) {
        setShowOnboardingModal(true);
      }
      if (trialBackfilledUidRef.current !== user.uid && !data?.trialStartedAt) {
        trialBackfilledUidRef.current = user.uid;
        const fallbackStart =
          (typeof data?.createdAt === 'string' && data.createdAt) ||
          (typeof data?.termsAcceptedAt === 'string' && data.termsAcceptedAt) ||
          new Date().toISOString();
        void setDoc(
          doc(db, 'users', user.uid),
          {
            email: user.email,
            trialStartedAt: fallbackStart,
            subscriptionStatus:
              typeof data?.subscriptionStatus === 'string' && data.subscriptionStatus
                ? data.subscriptionStatus
                : 'trial',
          },
          { merge: true }
        ).catch(() => {});
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [user?.uid, user?.email]);

  // Verify that every signed-in user/service/business has agreed to current Terms & Privacy
  useEffect(() => {
    if (!user?.uid) {
      setTermsRequiredForUser(false);
      return;
    }
    const uid = user.uid;
    const localKey = `casually_terms_accepted_${uid}`;
    const pendingFlagKey = 'casually_pending_terms_accept';
    let active = true;

    const persistAcceptance = async () => {
      const now = new Date().toISOString();
      try {
        window.localStorage.setItem(localKey, now);
      } catch {
        // Ignore storage errors
      }
      await setDoc(
        doc(db, 'users', uid),
        {
          email: user.email,
          termsAcceptedAt: now,
          privacyAcceptedAt: now,
          termsVersion: '2026-01',
        },
        { merge: true }
      ).catch(() => {});
    };

    let hasPendingAgreement = false;
    try {
      if (window.sessionStorage.getItem(pendingFlagKey) === '1') {
        window.sessionStorage.removeItem(pendingFlagKey);
        hasPendingAgreement = true;
      }
    } catch {
      // Ignore storage errors
    }

    if (hasPendingAgreement) {
      setTermsRequiredForUser(false);
      void persistAcceptance();
      return;
    }

    let hasLocal = false;
    try {
      hasLocal = Boolean(window.localStorage.getItem(localKey));
    } catch {
      hasLocal = false;
    }

    if (hasLocal) {
      setTermsRequiredForUser(false);
      return;
    }

    getDoc(doc(db, 'users', uid))
      .then((snap) => {
        if (!active) return;
        const data = snap.exists() ? snap.data() : null;
        if (data?.termsAcceptedAt) {
          try {
            window.localStorage.setItem(localKey, String(data.termsAcceptedAt));
          } catch {}
          setTermsRequiredForUser(false);
        } else {
          setTermsRequiredForUser(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setTermsRequiredForUser(true);
      });

    return () => {
      active = false;
    };
  }, [user?.uid, user?.email]);

  useEffect(() => {
    if (!user || showIntro || anyModalOpen || termsRequiredForUser || showOnboardingModal) return;
    if (welcomeShownForUidRef.current === user.uid) return;
    welcomeShownForUidRef.current = user.uid;
    if (justSignedUpRef.current) {
      justSignedUpRef.current = false;
      recordLastVisitTimestamp(user.uid);
      return;
    }
    setWelcomeBackOpen(true);
  }, [user, showIntro, anyModalOpen, termsRequiredForUser, showOnboardingModal]);

  useEffect(() => {
    if (showOnboardingModal) {
      setWelcomeBackOpen(false);
    }
  }, [showOnboardingModal]);

  const handleDirectCreateVacancy = () => {
    setWelcomeBackOpen(false);
    setShowAddGigModal(false);
    setShowAddBusinessModal(false);
    setShowAddServiceModal(false);
    setShowAddSeekerModal(false);
    setNotificationsOpen(false);
    setActiveTab('vacancies');
    setShowAddVacancyModal(true);
  };

  const handleDirectCreateGig = () => {
    setWelcomeBackOpen(false);
    setShowAddVacancyModal(false);
    setShowAddBusinessModal(false);
    setShowAddServiceModal(false);
    setShowAddSeekerModal(false);
    setNotificationsOpen(false);
    setActiveTab('gigs');
    setShowAddGigModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'signup' && !agreedToTerms) {
      setNotice({
        type: 'err',
        text: 'Please agree to the Terms and Conditions and Privacy Policy to create an account.',
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (mode === 'signup') {
        justSignedUpRef.current = true;
        try {
          window.sessionStorage.setItem('casually_pending_terms_accept', '1');
        } catch {}
        const res = await signUpWithEmailPassword(null, email, password);
        if (res.alreadyRegistered) {
          justSignedUpRef.current = false;
          try {
            window.sessionStorage.removeItem('casually_pending_terms_accept');
          } catch {}
          setNotice({ type: 'err', text: 'Email already registered. Sign in instead.' });
        } else if (res.needsEmailConfirmation) {
          justSignedUpRef.current = false;
          setPassword('');
          setNotice({ type: 'ok', text: 'Check your email to confirm your account.' });
        } else {
          setPassword('');
        }
      } else {
        justSignedUpRef.current = false;
        await signInWithEmailPassword(null, email, password);
        setPassword('');
      }
    } catch (err: any) {
      justSignedUpRef.current = false;
      try {
        window.sessionStorage.removeItem('casually_pending_terms_accept');
      } catch {}
      setNotice({ type: 'err', text: err?.message || 'Authentication failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    if (mode === 'signup' && !agreedToTerms) {
      setNotice({
        type: 'err',
        text: 'Please tick the Terms and Conditions and Privacy Policy checkbox before signing up with Google.',
      });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      if (agreedToTerms) {
        try {
          window.sessionStorage.setItem('casually_pending_terms_accept', '1');
        } catch {}
      }
      await signInWithGoogleOAuth();
    } catch (err: any) {
      try {
        window.sessionStorage.removeItem('casually_pending_terms_accept');
      } catch {}
      setNotice({ type: 'err', text: err?.message || 'Google sign-in failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setNotice(null);
    try {
      recordLastVisitTimestamp(user?.uid);
      await markUserOffline(user?.uid);
      await signOutUser(null);
      welcomeShownForUidRef.current = null;
      trialBackfilledUidRef.current = null;
      justSignedUpRef.current = false;
      setWelcomeBackOpen(false);
      setUserDocData(null);
      setSubscriptionModalOpen(false);
      setShowOnboardingModal(false);
      setAdminDashboardOpen(false);
      setEmail('');
      setPassword('');
      setAgreedToTerms(false);
      setMode('signup');
      setActiveTab(null);
      setUserProfileType('');
      setSettingsOpen(false);
      setHelpAboutOpen(false);
      setShareModalOpen(false);
      setSearchQuery('');
      setShowAddServiceModal(false);
      setServiceModalOpen(false);
      setShowAddBusinessModal(false);
      setBusinessModalOpen(false);
      setShowAddGigModal(false);
      setGigModalOpen(false);
      setShowAddVacancyModal(false);
      setVacancyModalOpen(false);
      setShowAddSeekerModal(false);
      setSeekerModalOpen(false);
      setNotificationsOpen(false);
      setPendingInboxOpen(null);
      setSelectedTrades({
        seekers: 'All',
        vacancies: 'All',
        gigs: 'All',
        services: 'All',
        business: 'All',
      });
      setSelectedLocations({
        seekers: EMPTY_LOCATION_FILTER,
        vacancies: EMPTY_LOCATION_FILTER,
        gigs: EMPTY_LOCATION_FILTER,
        services: EMPTY_LOCATION_FILTER,
        business: EMPTY_LOCATION_FILTER,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setBusy(false);
    }
  };

  const introVisible = showIntro && !introClosing;

  if (!authReady && !showIntro) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center bg-slate-100 text-xs font-medium text-slate-600">
        <ToolsWallpaper />
        <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
      </div>
    );
  }

  const searchPlaceholder =
    activeTab === 'seekers'
      ? 'Search seekers...'
      : activeTab === 'vacancies'
        ? 'Search vacancies...'
        : activeTab === 'gigs'
          ? 'Search gigs...'
          : activeTab === 'business'
            ? 'Search businesses...'
            : 'Search hire services...';

  const canCreateForTab = (tab: NavTab | null): boolean => {
    if (!tab) return false;
    if (tab === 'services') {
      return userProfileType !== 'seeker' && userProfileType !== 'business';
    }
    if (tab === 'vacancies') {
      return userProfileType !== 'seeker';
    }
    if (tab === 'business') {
      return userProfileType !== 'seeker';
    }
    return true;
  };

  const canCreateOnActiveTab = canCreateForTab(activeTab);

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-slate-100 text-slate-900">
      <ToolsWallpaper />

      {user && activeTab !== null && !anyModalOpen && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-40 flex flex-col items-center px-3 sm:px-5">
          <div className="pointer-events-auto relative w-full max-w-xl">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className={`h-12 w-full rounded-full border border-slate-200/90 bg-white/95 pl-11 text-sm text-slate-900 placeholder:text-slate-400 shadow-lg backdrop-blur-md outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 ${
                canCreateOnActiveTab
                  ? searchQuery
                    ? 'pr-[76px]'
                    : 'pr-[48px]'
                  : searchQuery
                    ? 'pr-[44px]'
                    : 'pr-4'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className={`absolute top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 ${
                  canCreateOnActiveTab ? 'right-12' : 'right-3'
                }`}
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {canCreateOnActiveTab && (
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  if (activeTab === 'services') setShowAddServiceModal(true);
                  else if (activeTab === 'business') setShowAddBusinessModal(true);
                  else if (activeTab === 'gigs') setShowAddGigModal(true);
                  else if (activeTab === 'vacancies') setShowAddVacancyModal(true);
                  else if (activeTab === 'seekers') setShowAddSeekerModal(true);
                }}
                aria-label={
                  activeTab === 'services'
                    ? 'Add service'
                    : activeTab === 'business'
                      ? 'Add business'
                      : activeTab === 'gigs'
                        ? 'Add GiG'
                        : activeTab === 'vacancies'
                          ? 'Add permanent vacancy'
                          : 'Add seeker profile'
                }
                title={
                  activeTab === 'services'
                    ? 'Add service'
                    : activeTab === 'business'
                      ? 'Add business'
                      : activeTab === 'gigs'
                        ? 'Add GiG'
                        : activeTab === 'vacancies'
                          ? 'Add permanent vacancy'
                          : 'Add seeker profile'
                }
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700 active:scale-95"
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
              </button>
            )}
          </div>
          <NotificationPopover
            notifications={notifications}
            open={notificationsOpen}
            onClose={() => {
              setNotificationsOpen(false);
              markAllRead();
            }}
            onClearAll={clearAll}
            onClearSelected={clearSelected}
            onSelectNotification={(item) => {
              markAllRead();
              setNotificationsOpen(false);
              if (item.kind === 'message' && item.seekerListingId) {
                setPendingInboxOpen({
                  seekerListingId: item.seekerListingId,
                  peerId: item.peerId,
                  peerName: item.peerName,
                });
                setActiveTab('seekers');
                return;
              }
              setActiveTab(item.targetTab);
            }}
          />
          {!notificationsOpen && (
            <div className="pointer-events-auto mt-2 flex w-full max-w-xl flex-wrap items-center gap-1.5">
              <TradeFilterDropdown
                value={selectedTrades[activeTab]}
                onChange={(trade) =>
                  setSelectedTrades((prev) => ({ ...prev, [activeTab]: trade }))
                }
                resetKey={activeTab}
                trades={activeTab === 'business' ? BUSINESS_WORK_TRADES : undefined}
                allLabel={activeTab === 'business' ? 'All business trades' : 'All trades'}
                ariaLabel={activeTab === 'business' ? 'Business work trades' : 'Work trades'}
              />
              <LocationFilterDropdown
                value={selectedLocations[activeTab]}
                onChange={(next) =>
                  setSelectedLocations((prev) => ({ ...prev, [activeTab]: next }))
                }
                resetKey={activeTab}
              />
              <FeatureInfoButton featureId={activeTab} />
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(false);
                    setAdminDashboardOpen(true);
                  }}
                  aria-label="Admin Dashboard"
                  title="Platform Admin Dashboard (Lucihanomatthews@gmail.com)"
                  className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-amber-300/90 bg-amber-50 text-amber-700 shadow-sm backdrop-blur-md transition hover:border-amber-400 hover:bg-amber-100 hover:text-amber-800 active:scale-95"
                >
                  <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2.2} />
                </button>
              )}
              <NotificationBellButton
                unreadCount={unreadCount}
                open={notificationsOpen}
                onToggle={() => {
                  setNotificationsOpen((prev) => {
                    const next = !prev;
                    if (!next) markAllRead();
                    return next;
                  });
                }}
                className="relative inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-sm backdrop-blur-md transition hover:border-emerald-300 hover:text-emerald-700 active:scale-95"
              />
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  setSettingsOpen(true);
                }}
                aria-label="Settings"
                title="Settings"
                className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-600 shadow-sm backdrop-blur-md transition hover:border-emerald-300 hover:text-emerald-700 active:scale-95"
              >
                <Settings className="h-3.5 w-3.5" strokeWidth={2.2} />
              </button>
            </div>
          )}
        </div>
      )}

      {user && activeTab === null && !anyModalOpen && (
        <div className="pointer-events-none fixed top-4 right-4 z-40 flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false);
                  setAdminDashboardOpen(true);
                }}
                aria-label="Admin Dashboard"
                title="Platform Admin Dashboard (Lucihanomatthews@gmail.com)"
                className="pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-amber-700 shadow-md backdrop-blur-md transition hover:border-amber-400 hover:bg-amber-100 hover:text-amber-800 active:scale-95"
              >
                <ShieldAlert className="h-4 w-4" strokeWidth={2.2} />
              </button>
            )}
            <NotificationBellButton
              unreadCount={unreadCount}
              open={notificationsOpen}
              onToggle={() => {
                setNotificationsOpen((prev) => {
                  const next = !prev;
                  if (!next) markAllRead();
                  return next;
                });
              }}
              className="pointer-events-auto relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-md backdrop-blur-md transition hover:border-emerald-300 hover:text-emerald-700 active:scale-95"
            />
            <button
              type="button"
              onClick={() => {
                setNotificationsOpen(false);
                setSettingsOpen(true);
              }}
              aria-label="Settings"
              title="Settings"
              className="pointer-events-auto inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200/90 bg-white/95 text-slate-700 shadow-md backdrop-blur-md transition hover:border-emerald-300 hover:text-emerald-700 active:scale-95"
            >
              <Settings className="h-4 w-4" strokeWidth={2.2} />
            </button>
          </div>
          {notificationsOpen && (
            <div className="w-[min(22rem,calc(100vw-2rem))]">
              <NotificationPopover
                notifications={notifications}
                open={notificationsOpen}
                onClose={() => {
                  setNotificationsOpen(false);
                  markAllRead();
                }}
                onClearAll={clearAll}
                onClearSelected={clearSelected}
                onSelectNotification={(item) => {
                  markAllRead();
                  setNotificationsOpen(false);
                  if (item.kind === 'message' && item.seekerListingId) {
                    setPendingInboxOpen({
                      seekerListingId: item.seekerListingId,
                      peerId: item.peerId,
                      peerName: item.peerName,
                    });
                    setActiveTab('seekers');
                    return;
                  }
                  setActiveTab(item.targetTab);
                }}
              />
            </div>
          )}
        </div>
      )}

      <main
        className={`relative z-10 flex min-h-0 w-full min-w-0 flex-1 ${
          user &&
          (activeTab === 'seekers' ||
            activeTab === 'vacancies' ||
            activeTab === 'services' ||
            activeTab === 'business' ||
            activeTab === 'gigs')
            ? 'items-start overflow-y-auto overflow-x-hidden'
            : 'items-center justify-center p-4'
        }`}
      >
        {user && activeTab === 'seekers' && (
          <SeekersView
            user={user}
            searchQuery={searchQuery}
            selectedCategory={selectedTrades.seekers}
            onClearCategory={() =>
              setSelectedTrades((prev) => ({ ...prev, seekers: 'All' }))
            }
            locationFilter={selectedLocations.seekers}
            createModalOpen={showAddSeekerModal}
            onCloseCreateModal={() => setShowAddSeekerModal(false)}
            onOpenCreateModal={() => setShowAddSeekerModal(true)}
            onModalOpenChange={setSeekerModalOpen}
            onlineUsers={onlineUsers}
            userRatings={userRatings}
            pendingOpenInbox={pendingInboxOpen}
            onHandledPendingInbox={() => setPendingInboxOpen(null)}
          />
        )}
        {user && activeTab === 'vacancies' && (
          <VacanciesView
            user={user}
            searchQuery={searchQuery}
            selectedCategory={selectedTrades.vacancies}
            onClearCategory={() =>
              setSelectedTrades((prev) => ({ ...prev, vacancies: 'All' }))
            }
            locationFilter={selectedLocations.vacancies}
            createModalOpen={showAddVacancyModal}
            onCloseCreateModal={() => setShowAddVacancyModal(false)}
            onOpenCreateModal={() => setShowAddVacancyModal(true)}
            onModalOpenChange={setVacancyModalOpen}
            onlineUsers={onlineUsers}
            canCreateVacancy={canCreateForTab('vacancies')}
          />
        )}
        {user && activeTab === 'services' && (
          <HireServicesView
            user={user}
            searchQuery={searchQuery}
            selectedCategory={selectedTrades.services}
            onClearCategory={() =>
              setSelectedTrades((prev) => ({ ...prev, services: 'All' }))
            }
            locationFilter={selectedLocations.services}
            createModalOpen={showAddServiceModal}
            onCloseCreateModal={() => setShowAddServiceModal(false)}
            onOpenCreateModal={() => setShowAddServiceModal(true)}
            onModalOpenChange={setServiceModalOpen}
            onlineUsers={onlineUsers}
            userRatings={userRatings}
            canCreateService={canCreateForTab('services')}
          />
        )}
        {user && activeTab === 'business' && (
          <BusinessView
            user={user}
            searchQuery={searchQuery}
            selectedCategory={selectedTrades.business}
            onClearCategory={() =>
              setSelectedTrades((prev) => ({ ...prev, business: 'All' }))
            }
            locationFilter={selectedLocations.business}
            createModalOpen={showAddBusinessModal}
            onCloseCreateModal={() => setShowAddBusinessModal(false)}
            onOpenCreateModal={() => setShowAddBusinessModal(true)}
            onModalOpenChange={setBusinessModalOpen}
            onlineUsers={onlineUsers}
            userRatings={userRatings}
            onCreateVacancy={handleDirectCreateVacancy}
            onCreateGig={handleDirectCreateGig}
            canCreateBusiness={canCreateForTab('business')}
          />
        )}
        {user && activeTab === 'gigs' && (
          <GigsView
            user={user}
            searchQuery={searchQuery}
            selectedCategory={selectedTrades.gigs}
            onClearCategory={() =>
              setSelectedTrades((prev) => ({ ...prev, gigs: 'All' }))
            }
            locationFilter={selectedLocations.gigs}
            createModalOpen={showAddGigModal}
            onCloseCreateModal={() => setShowAddGigModal(false)}
            onOpenCreateModal={() => setShowAddGigModal(true)}
            onModalOpenChange={setGigModalOpen}
            onlineUsers={onlineUsers}
            userRatings={userRatings}
          />
        )}
        {!user && (
            <div
              className={`w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-md backdrop-blur-[2px] transition-all duration-700 ease-out ${
                introVisible
                  ? 'translate-y-5 scale-[0.96] opacity-0'
                  : 'translate-y-0 scale-100 opacity-100'
              }`}
            >
              <form onSubmit={handleSubmit} className="space-y-2.5">
                <div className="mb-1 text-center">
                  <span className="font-display text-lg font-extrabold tracking-tight text-black">
                    Casually
                  </span>
                </div>
                <h1 className="font-display text-center text-sm font-bold tracking-tight text-slate-700">
                  {mode === 'signup' ? 'Create account' : 'Sign in'}
                </h1>

                {invitedToJoin && mode === 'signup' && (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-center text-[11px] font-medium text-emerald-800">
                    Invited to join Casually — create your account below.
                  </div>
                )}

                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                />

                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {notice && (
                  <div
                    className={`flex items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                      notice.type === 'ok'
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    <span>{notice.text}</span>
                    <button
                      type="button"
                      onClick={() => setNotice(null)}
                      aria-label="Clear message"
                      className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {mode === 'signup' && (
                  <div className="space-y-1.5 pt-1">
                    <label className="flex cursor-pointer items-start gap-2 text-[11px] text-slate-600 select-none">
                      <input
                        type="checkbox"
                        required
                        checked={agreedToTerms}
                        onChange={(e) => setAgreedToTerms(e.target.checked)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="leading-snug">
                        As a user, service, or business, I agree to the{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalModalTab('terms');
                            setLegalModalOpen(true);
                          }}
                          className="font-semibold text-emerald-700 underline hover:text-emerald-800"
                        >
                          Terms &amp; Conditions
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setLegalModalTab('privacy');
                            setLegalModalOpen(true);
                          }}
                          className="font-semibold text-emerald-700 underline hover:text-emerald-800"
                        >
                          Privacy Policy
                        </button>
                      </span>
                    </label>
                    <p className="flex items-start gap-1.5 text-[10px] leading-snug text-slate-500">
                      <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                      <span>
                        Profile face photos &amp; private info are protected. Explicit content &amp; scams are blocked.
                      </span>
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {mode === 'signup' ? 'Sign up' : 'Sign in'}
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogle()}
                  className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Continue with Google
                </button>

                <p className="pt-0.5 text-center text-[11px] text-slate-500">
                  {mode === 'signup' ? 'Already have an account?' : "Don't have an account?"}{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'signup' ? 'signin' : 'signup');
                      setNotice(null);
                    }}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    {mode === 'signup' ? 'Sign in' : 'Sign up'}
                  </button>
                </p>
              </form>
            </div>
        )}
      </main>

      {/* Bottom Menu Bar: shown only after successful signup or sign-in, hidden when adding/editing */}
      {user && !anyModalOpen && (
        <nav
          aria-label="Bottom navigation"
          className="relative z-40 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-0.5 sm:px-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const isGigs = item.id === 'gigs';
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={active}
                  onClick={() => {
                    if (active) return;
                    setShowAddServiceModal(false);
                    setServiceModalOpen(false);
                    setShowAddBusinessModal(false);
                    setBusinessModalOpen(false);
                    setShowAddGigModal(false);
                    setGigModalOpen(false);
                    setShowAddVacancyModal(false);
                    setVacancyModalOpen(false);
                    setShowAddSeekerModal(false);
                    setSeekerModalOpen(false);
                    setNotificationsOpen(false);
                    setActiveTab(item.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-1 text-black transition ${
                    active ? 'cursor-default' : 'cursor-pointer active:scale-95'
                  }`}
                >
                  {isGigs ? (
                    <span className="gig-circle-glow flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-emerald-500 bg-white">
                      <Icon
                        className="h-5 w-5 shrink-0 text-black"
                        strokeWidth={active ? 2.6 : 2.2}
                      />
                    </span>
                  ) : (
                    <Icon
                      className="h-5 w-5 shrink-0 text-black"
                      strokeWidth={active ? 2.6 : 2}
                    />
                  )}
                  <span
                    className={`max-w-full text-center text-[10px] leading-tight text-black ${
                      active ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {user && settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2.5 border-b border-slate-100 px-5 pt-5 pb-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-black">
                  <Settings className="h-5 w-5" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <h1 id="settings-modal-title" className="font-display text-sm font-bold text-slate-900">
                    Settings
                  </h1>
                  <p className="break-all text-[11px] text-slate-500">{user.email}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <FeatureInfoButton featureId="settings" />
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      setAdminDashboardOpen(true);
                    }}
                    aria-label="Admin Dashboard"
                    title="Platform Admin Dashboard (Lucihanomatthews@gmail.com)"
                    className="flex h-[30px] w-[30px] items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-amber-700 transition hover:bg-amber-100 hover:text-amber-800"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" strokeWidth={2.2} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close settings"
                  className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            <div className="mt-4 space-y-2.5 border-b border-slate-100 pb-4">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                Sound
              </p>

              <button
                type="button"
                role="switch"
                aria-checked={clickSoundOn}
                data-no-global-click-sound="true"
                onClick={() => {
                  const next = !clickSoundOn;
                  setClickSoundOn(next);
                  setClickSoundEnabled(next);
                  if (next) {
                    unlockAudioContext();
                    playClickSound(true);
                  }
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs">
                    {clickSoundOn ? (
                      <Volume2 className="h-4 w-4 text-emerald-700" />
                    ) : (
                      <VolumeX className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">Click sound</p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      Sound when tapping icons &amp; features
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                    clickSoundOn ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      clickSoundOn ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={bellSoundOn}
                data-no-global-click-sound="true"
                onClick={() => {
                  const next = !bellSoundOn;
                  setBellSoundOn(next);
                  setBellSoundEnabled(next);
                  if (next) {
                    unlockAudioContext();
                    playBellSound(true);
                  }
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-700 shadow-xs">
                    {bellSoundOn ? (
                      <Bell className="h-4 w-4 text-emerald-700" />
                    ) : (
                      <BellOff className="h-4 w-4 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">Bell sound</p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      Ring for messages, requests, GiGs, vacancies &amp; seekers
                    </p>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors ${
                    bellSoundOn ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      bellSoundOn ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="mt-4 space-y-2 border-b border-slate-100 pb-4">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                Region &amp; Currency
              </p>
              <div
                aria-label={`Currency locked to ${userCurrency.currencyName} (${userCurrency.currencyCode}) for ${userCurrency.countryName}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-xs font-bold text-emerald-700 shadow-xs">
                    {userCurrency.symbol}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {userCurrency.currencyName} ({userCurrency.currencyCode})
                    </p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      Automatic for {userCurrency.countryName} · Locked
                    </p>
                  </div>
                </div>
                <div
                  title="Currency is automatically set from your country and cannot be changed"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200/70 text-slate-500"
                >
                  <Lock className="h-3.5 w-3.5" strokeWidth={2.2} />
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-b border-slate-100 pb-4">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                {TRIAL_DURATION_DAYS}-Day Trial &amp; Subscription
              </p>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-xs">
                    <CreditCard className="h-4 w-4" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {billingState.phase === 'admin'
                        ? 'Admin Exempt'
                        : billingState.phase === 'active'
                          ? `Active · ${billingState.paidDaysLeft}d left`
                          : billingState.phase === 'trial'
                            ? `${TRIAL_DURATION_DAYS}-Day Trial · ${billingState.trialDaysLeft}d left`
                            : billingState.phase === 'pending_review'
                              ? 'Proof Under Review'
                              : billingState.phase === 'rejected'
                                ? 'Payment Proof Rejected'
                                : 'Trial Ended · Payment Required'}
                    </p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      {billingState.phase === 'admin'
                        ? 'Configure monthly fees & bank details in Admin'
                        : `${
                            billingState.role === 'business'
                              ? 'Business'
                              : billingState.role === 'service'
                                ? 'Hire Service'
                                : 'Seeker'
                          } fee: ${userCurrency.symbol}${billingState.monthlyFee.toFixed(2)}/mo via bank transfer`}
                    </p>
                  </div>
                </div>
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsOpen(false);
                      setSubscriptionModalOpen(true);
                    }}
                    className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                  >
                    {billingState.phase === 'trial' || billingState.phase === 'active'
                      ? 'Billing'
                      : 'Pay / Proof'}
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-2 border-b border-slate-100 pb-4">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                Privacy &amp; Safety
              </p>
              <button
                type="button"
                onClick={() => {
                  setLegalModalTab('privacy');
                  setLegalModalOpen(true);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-xs">
                    <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Terms, Conditions &amp; Privacy Policy
                    </p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      Face photo privacy, scam &amp; explicit content rules
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-emerald-700">
                  View
                </span>
              </button>
            </div>

            <div className="mt-4 space-y-2 border-b border-slate-100 pb-4">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                Share App
              </p>
              <button
                type="button"
                onClick={() => setShareModalOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-xs">
                    <Share2 className="h-4 w-4" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Share Casually
                    </p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      Share exact join link to all social media platforms
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-emerald-700">
                  Share
                </span>
              </button>
            </div>

            <div className="mt-4 space-y-2 border-b border-slate-100 pb-4">
              <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                Help &amp; About
              </p>
              <button
                type="button"
                onClick={() => setHelpAboutOpen(true)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition hover:bg-slate-50"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-xs">
                    <HelpCircle className="h-4 w-4" strokeWidth={2.2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      Help &amp; About Casually
                    </p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      Complete guide explaining every feature &amp; how the app works
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-emerald-700">
                  Open
                </span>
              </button>
            </div>

            {isAdmin && (
              <div className="mt-4 space-y-2 border-b border-slate-100 pb-4">
                <p className="text-[11px] font-semibold tracking-wide text-amber-700 uppercase">
                  Administration
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    setAdminDashboardOpen(true);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/80 px-3 py-2.5 text-left transition hover:bg-amber-100/90"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-amber-700 shadow-xs border border-amber-200">
                      <ShieldAlert className="h-4 w-4" strokeWidth={2.2} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        Admin Executive Dashboard
                      </p>
                      <p className="text-[11px] leading-snug text-slate-600">
                        Full-screen signups, approvals &amp; subscription fee balance
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-amber-800">
                    Open
                  </span>
                </button>
              </div>
            )}

            {notice && (
              <div className="mt-3 break-words rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {notice.text}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => setLogoutReminderOpen(true)}
              className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>Log out</span>
            </button>
            </div>
          </div>
        </div>
      )}

      {user && (
        <WelcomeBackPopup
          user={user}
          open={welcomeBackOpen}
          onClose={() => setWelcomeBackOpen(false)}
          onNavigateTab={(tab) => setActiveTab(tab)}
          onCreateVacancy={handleDirectCreateVacancy}
          onCreateGig={handleDirectCreateGig}
        />
      )}

      {user && <GigRequestPopup user={user} />}

      <LegalTermsModal
        open={legalModalOpen || (Boolean(user) && !showIntro && termsRequiredForUser)}
        initialTab={legalModalTab}
        requireAgreement={Boolean(user) && !showIntro && termsRequiredForUser}
        savingAgreement={savingTermsAgreement}
        onClose={() => setLegalModalOpen(false)}
        onAgree={
          !user || termsRequiredForUser
            ? async () => {
                if (!user) {
                  setAgreedToTerms(true);
                  setLegalModalOpen(false);
                  return;
                }
                setSavingTermsAgreement(true);
                const now = new Date().toISOString();
                try {
                  try {
                    window.localStorage.setItem(`casually_terms_accepted_${user.uid}`, now);
                  } catch {}
                  await setDoc(
                    doc(db, 'users', user.uid),
                    {
                      email: user.email,
                      termsAcceptedAt: now,
                      privacyAcceptedAt: now,
                      termsVersion: '2026-01',
                    },
                    { merge: true }
                  );
                  setTermsRequiredForUser(false);
                  setLegalModalOpen(false);
                } finally {
                  setSavingTermsAgreement(false);
                }
              }
            : undefined
        }
      />

      <HelpAboutModal
        open={helpAboutOpen}
        onClose={() => setHelpAboutOpen(false)}
        onOpenLegal={(tab) => {
          setHelpAboutOpen(false);
          setLegalModalTab(tab);
          setLegalModalOpen(true);
        }}
        countryName={userCurrency.countryName}
        currencyLabel={`${userCurrency.currencyName} (${userCurrency.currencyCode})`}
      />

      <ShareAppModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
      />

      {isAdmin && user && (
        <AdminDashboard
          open={adminDashboardOpen}
          onClose={() => setAdminDashboardOpen(false)}
          adminUser={user}
        />
      )}

      {user && !isAdmin && (
        <SubscriptionPaymentModal
          open={paymentGateActive || subscriptionModalOpen}
          blocking={paymentGateActive}
          user={user}
          userDisplayName={
            (typeof userDocData?.displayName === 'string' && userDocData.displayName) ||
            user.displayName ||
            user.email
          }
          billingState={billingState}
          platformSettings={platformBillingSettings}
          onClose={() => setSubscriptionModalOpen(false)}
          onLogout={() => void handleSignOut()}
        />
      )}

      <LogoutShareReminderModal
        open={logoutReminderOpen}
        onClose={() => setLogoutReminderOpen(false)}
        onShare={() => {
          setSettingsOpen(false);
          setShareModalOpen(true);
        }}
        onConfirmLogout={() => void handleSignOut()}
      />

      {user && (
        <NewUserOnboardingModal
          open={showOnboardingModal}
          user={user}
          onComplete={(profileType, selectedTrade) => {
            setUserProfileType(profileType);
            setShowOnboardingModal(false);
            if (profileType === 'seeker') {
              setActiveTab('seekers');
              setSelectedTrades((prev) => ({ ...prev, seekers: selectedTrade }));
              setShowAddSeekerModal(true);
              setOnboardingNotice({
                title: 'Congratulations!',
                text: 'Congratulations on becoming a Seeker on Casually! Post your seeker listing now to start applying for gigs and jobs.',
              });
            } else if (profileType === 'service') {
              setActiveTab('services');
              setSelectedTrades((prev) => ({ ...prev, services: selectedTrade }));
              setShowAddServiceModal(true);
              setOnboardingNotice({
                title: 'Documents Submitted',
                text: 'Your service documents have been submitted. Review takes 24 hours or less. When approved, Casually will congratulate your service!',
              });
            } else {
              setActiveTab('business');
              setSelectedTrades((prev) => ({ ...prev, business: selectedTrade }));
              setShowAddBusinessModal(true);
              setOnboardingNotice({
                title: 'Documents Submitted',
                text: 'Your business documents have been submitted. Review takes 24 hours or less. When approved, Casually will congratulate your business!',
              });
            }
          }}
        />
      )}

      {onboardingNotice && (
        <div
          role="alertdialog"
          aria-modal="true"
          onClick={() => setOnboardingNotice(null)}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200 bg-white text-center shadow-2xl"
          >
            <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 py-4 text-white">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <Check className="h-5 w-5" strokeWidth={2.5} />
              </div>
              <h3 className="font-display mt-2.5 text-base font-bold text-white">
                {onboardingNotice.title}
              </h3>
            </div>
            <div className="p-5">
              <p className="text-xs leading-relaxed text-slate-600">
                {onboardingNotice.text}
              </p>
              <button
                type="button"
                onClick={() => setOnboardingNotice(null)}
                className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {showIntro && (
        <WelcomeSlideshow
          onStartClose={() => setIntroClosing(true)}
          onClose={() => {
            setShowIntro(false);
            setIntroClosing(false);
            setActiveTab('gigs');
          }}
        />
      )}
    </div>
  );
}
