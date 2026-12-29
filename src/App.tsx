import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Plus,
  Search,
  Settings,
  User,
  Users,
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
import { ALL_WORK_TRADES } from './data/workTrades';
import {
  SignupOnboardingFlow,
  type OnboardingProfile,
} from './components/SignupOnboardingFlow';
import {
  BusinessProfileView,
  type BusinessProfileRecord,
  type TimelineGigItem,
} from './components/BusinessProfileView';
import {
  FullScreenBusinessTimeline,
  FullScreenSeekerTimeline,
  SeekerOwnProfileTimeline,
} from './components/TimelineProfileViews';
import { CircleSlideshow } from './components/CircleSlideshow';
import {
  SearchNotificationBell,
  type NotificationMessageItem,
} from './components/SearchNotificationBell';
import { TradeFilterSelect } from './components/TradeFilterSelect';
import {
  SearchLocationFilter,
  type LocationFilterState,
} from './components/SearchLocationFilter';
import { GigApplyLoadingOverlay } from './components/GigApplyLoadingOverlay';
import { SearchApplicationsListModal } from './components/SearchApplicationsListModal';
import {
  ChatModal,
  type ChatMessageItem,
  type ChatTarget,
} from './components/ChatModal';

type ProfileType = 'seeker' | 'business';

const PROFILE_TYPE_KEY = 'casually_profile_type';
function loadProfileType(): ProfileType | null {
  try {
    const raw = localStorage.getItem(PROFILE_TYPE_KEY);
    if (raw === 'seeker' || raw === 'business') return raw;
  } catch {}
  return null;
}
function saveProfileType(val: ProfileType) {
  try {
    localStorage.setItem(PROFILE_TYPE_KEY, val);
  } catch {}
}
function clearProfileType() {
  try {
    localStorage.removeItem(PROFILE_TYPE_KEY);
  } catch {}
}

const ONBOARDING_PROFILE_PREFIX = 'casually_onboarding_profile_';
function loadLocalOnboardingProfile(uid: string): OnboardingProfile | null {
  try {
    const raw = localStorage.getItem(`${ONBOARDING_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as OnboardingProfile;
  } catch {}
  return null;
}
function saveLocalOnboardingProfile(uid: string, profile: OnboardingProfile) {
  try {
    localStorage.setItem(`${ONBOARDING_PROFILE_PREFIX}${uid}`, JSON.stringify(profile));
  } catch {}
}
function clearLocalOnboardingProfile(uid: string) {
  try {
    localStorage.removeItem(`${ONBOARDING_PROFILE_PREFIX}${uid}`);
  } catch {}
}

const BUSINESS_PROFILE_PREFIX = 'casually_business_profile_';
function emptyBusinessProfile(email = ''): BusinessProfileRecord {
  return {
    businessName: '',
    category: '',
    logoURL: '',
    backcoverURL: '',
    description: '',
    address: '',
    phone: '',
    email,
    website: '',
    isPrivate: false,
    updatedAt: '',
  };
}
function loadLocalBusinessProfile(uid: string, email = ''): BusinessProfileRecord {
  try {
    const raw = localStorage.getItem(`${BUSINESS_PROFILE_PREFIX}${uid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { ...emptyBusinessProfile(email), ...parsed };
      }
    }
  } catch {}
  return emptyBusinessProfile(email);
}
function saveLocalBusinessProfile(uid: string, profile: BusinessProfileRecord) {
  try {
    localStorage.setItem(`${BUSINESS_PROFILE_PREFIX}${uid}`, JSON.stringify(profile));
  } catch {}
}

function groupByTrade<T>(
  items: T[],
  getTrade: (item: T) => string
): Array<{ trade: string; items: T[] }> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const raw = String(getTrade(item) || '').trim();
    const key = raw || 'Other';
    const existing = groups.get(key);
    if (existing) {
      existing.push(item);
    } else {
      groups.set(key, [item]);
    }
  }
  return Array.from(groups.entries())
    .sort(([a], [b]) => {
      if (a === 'Other') return 1;
      if (b === 'Other') return -1;
      return a.localeCompare(b);
    })
    .map(([trade, list]) => ({ trade, items: list }));
}

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [profileType, setProfileType] = useState<ProfileType | null>(() => loadProfileType());
  const [profileTypePromptOpen, setProfileTypePromptOpen] = useState<boolean>(
    () => !loadProfileType()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [onboardingProfile, setOnboardingProfile] = useState<OnboardingProfile | null>(null);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileRecord>(() =>
    emptyBusinessProfile()
  );
  const [onboardingLoading, setOnboardingLoading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editingOnboarding, setEditingOnboarding] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'seekers' | 'businesses' | 'gigs' | 'hire' | 'profile'
  >('gigs');
  const [userRows, setUserRows] = useState<Array<{ id: string; data: Record<string, any> }>>([]);
  const [serviceRows, setServiceRows] = useState<Array<{ id: string; data: Record<string, any> }>>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [selectedSeekerRow, setSelectedSeekerRow] = useState<{
    id: string;
    data: Record<string, any>;
  } | null>(null);
  const [selectedBusinessRow, setSelectedBusinessRow] = useState<{
    id: string;
    data: Record<string, any>;
  } | null>(null);
  const [failedImgIds, setFailedImgIds] = useState<Record<string, true>>({});
  const markImgFailed = (key: string) =>
    setFailedImgIds((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  const [postGigOpen, setPostGigOpen] = useState(false);
  const [postingGig, setPostingGig] = useState(false);
  const [gigTitle, setGigTitle] = useState('');
  const [gigCategory, setGigCategory] = useState('');
  const [gigLocation, setGigLocation] = useState('');
  const [gigPrice, setGigPrice] = useState('');
  const [gigDescription, setGigDescription] = useState('');
  const [gigError, setGigError] = useState('');
  const [hireRequests, setHireRequests] = useState<Array<{ id: string; data: Record<string, any> }>>(
    []
  );
  const [hireTargetRow, setHireTargetRow] = useState<{
    id: string;
    data: Record<string, any>;
  } | null>(null);
  const [hireServiceTitle, setHireServiceTitle] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [hireLocation, setHireLocation] = useState('');
  const [hireBudget, setHireBudget] = useState('');
  const [hireNotes, setHireNotes] = useState('');
  const [hireSubmitting, setHireSubmitting] = useState(false);
  const [hireLoadingState, setHireLoadingState] = useState<'loading' | 'success' | null>(null);
  const [hireError, setHireError] = useState('');
  const [hireNotice, setHireNotice] = useState('');
  const [chatTarget, setChatTarget] = useState<ChatTarget | null>(null);
  const [updatingRequestId, setUpdatingRequestId] = useState('');
  const [notifSeenAt, setNotifSeenAt] = useState<string>(() => {
    try {
      return localStorage.getItem('casually_notif_seen_at') || '';
    } catch {
      return '';
    }
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const [applicationsModalOpen, setApplicationsModalOpen] = useState(false);
  const [clearedNotifIds, setClearedNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('casually_cleared_notif_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });
  const [businessTradeFilter, setBusinessTradeFilter] = useState('');
  const [hireTradeFilter, setHireTradeFilter] = useState('');
  const [gigTradeFilter, setGigTradeFilter] = useState('');
  const [seekerTradeFilter, setSeekerTradeFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState<LocationFilterState>({
    country: '',
    province: '',
    place: '',
  });
  const [applyGigRow, setApplyGigRow] = useState<{
    id: string;
    data: Record<string, any>;
  } | null>(null);
  const [applyMessage, setApplyMessage] = useState('');
  const [applyPhone, setApplyPhone] = useState('');
  const [applyRate, setApplyRate] = useState('');
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyLoadingState, setApplyLoadingState] = useState<'loading' | 'success' | null>(null);
  const [applyError, setApplyError] = useState('');
  const [applyNotice, setApplyNotice] = useState('');
  const [unapplyingRequestId, setUnapplyingRequestId] = useState('');
  const [dismissedPopupIds, setDismissedPopupIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('casually_dismissed_app_popups');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!user) {
      setUserRows([]);
      setServiceRows([]);
      setHireRequests([]);
      return;
    }
    setLoadingDirectory(true);
    let usersDone = false;
    let servicesDone = false;
    const finish = () => {
      if (usersDone && servicesDone) setLoadingDirectory(false);
    };
    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setUserRows(snap.docs.map((d) => ({ id: d.id, data: d.data() || {} })));
        usersDone = true;
        finish();
      },
      () => {
        usersDone = true;
        finish();
      }
    );
    const unsubServices = onSnapshot(
      collection(db, 'services'),
      (snap) => {
        setServiceRows(snap.docs.map((d) => ({ id: d.id, data: d.data() || {} })));
        servicesDone = true;
        finish();
      },
      () => {
        servicesDone = true;
        finish();
      }
    );
    const unsubHireRequests = onSnapshot(
      collection(db, 'hireRequests'),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, data: d.data() || {} }));
        rows.sort((a, b) => {
          const ta = Date.parse(a.data?.createdAt || '') || 0;
          const tb = Date.parse(b.data?.createdAt || '') || 0;
          return tb - ta;
        });
        setHireRequests(rows);
      },
      () => {}
    );
    return () => {
      unsubUsers();
      unsubServices();
      unsubHireRequests();
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(null, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setOnboardingProfile(null);
        setBusinessProfile(emptyBusinessProfile());
        setOnboardingLoading(false);
        return;
      }

      const localBiz = loadLocalBusinessProfile(nextUser.uid, nextUser.email || '');
      setBusinessProfile(localBiz);

      const local = loadLocalOnboardingProfile(nextUser.uid);
      if (local) {
        setOnboardingProfile(local);
      }

      setOnboardingLoading(!local && loadProfileType() !== 'business');
      try {
        const snap = await getDoc(doc(db, 'users', nextUser.uid));
        if (!active) return;
        const remote = snap.exists() ? snap.data() : null;
        if (remote?.profileType === 'business' || remote?.profileType === 'seeker') {
          setProfileType(remote.profileType);
          saveProfileType(remote.profileType);
          setProfileTypePromptOpen(false);
        }
        if (remote?.businessProfile && typeof remote.businessProfile === 'object') {
          const mergedBiz: BusinessProfileRecord = {
            ...emptyBusinessProfile(nextUser.email || ''),
            ...remote.businessProfile,
          };
          setBusinessProfile(mergedBiz);
          saveLocalBusinessProfile(nextUser.uid, mergedBiz);
        }
        if (remote && remote.onboardingComplete && typeof remote.trade === 'string') {
          const merged: OnboardingProfile = {
            trade: remote.trade || '',
            photoURL: typeof remote.photoURL === 'string' ? remote.photoURL : '',
            avatarId: typeof remote.avatarId === 'string' ? remote.avatarId : '',
            basicInfo: {
              fullName: remote.basicInfo?.fullName || remote.displayName || '',
              dateOfBirth: remote.basicInfo?.dateOfBirth || '',
              location: remote.basicInfo?.location || '',
              bio: remote.basicInfo?.bio || '',
            },
            contactInfo: {
              phone: remote.contactInfo?.phone || '',
              email: remote.contactInfo?.email || nextUser.email || '',
              address: remote.contactInfo?.address || '',
            },
            workExperiences: Array.isArray(remote.workExperiences) ? remote.workExperiences : [],
            references: Array.isArray(remote.references) ? remote.references : [],
            onboardingComplete: true,
            updatedAt: typeof remote.updatedAt === 'string' ? remote.updatedAt : new Date().toISOString(),
          };
          setOnboardingProfile(merged);
          saveLocalOnboardingProfile(nextUser.uid, merged);
        }
      } catch {
        // Fall back to local profile state
      } finally {
        if (active) setOnboardingLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleSelectProfileType = (chosen: ProfileType) => {
    setProfileType(chosen);
    saveProfileType(chosen);
    setProfileTypePromptOpen(false);
    if (chosen === 'business') {
      setActiveTab('profile');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === 'signup') {
        const res = await signUpWithEmailPassword(null, email, password);
        if (res.alreadyRegistered) {
          setNotice({ type: 'err', text: 'Email already registered. Sign in instead.' });
        } else if (res.needsEmailConfirmation) {
          setPassword('');
          setNotice({ type: 'ok', text: 'Check your email to confirm your account.' });
        } else {
          setPassword('');
        }
      } else {
        await signInWithEmailPassword(null, email, password);
        setPassword('');
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Authentication failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await signInWithGoogleOAuth();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Google sign-in failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      if (user) {
        await signOutUser(null);
      }
      setProfileType(null);
      clearProfileType();
      setProfileTypePromptOpen(true);
      setSearchQuery('');
      setSearchFocused(false);
      setOnboardingProfile(null);
      setBusinessProfile(emptyBusinessProfile());
      setEditingOnboarding(false);
      setSelectedSeekerRow(null);
      setSelectedBusinessRow(null);
      setFailedImgIds({});
      setActiveTab('gigs');
      setEmail('');
      setPassword('');
      setMode('signup');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (showSplash) {
    return (
      <div className="relative flex h-dvh flex-col items-center justify-center bg-slate-100">
        <ToolsWallpaper />
        <div className="relative z-10 flex flex-col items-center justify-center p-6 text-center">
          <h1 className="font-display text-5xl font-extrabold tracking-tight text-[#4a0404] drop-shadow-xs">
            Casually
          </h1>
          <p className="mt-2 text-xs font-medium text-slate-600">
            Local marketplace &amp; trade services
          </p>
        </div>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center bg-slate-100 text-xs font-medium text-slate-600">
        <ToolsWallpaper />
        <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="relative flex h-dvh flex-col bg-slate-100 text-slate-900">
        <ToolsWallpaper />
        <main className="relative z-10 flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-md backdrop-blur-[2px]">
            <form onSubmit={handleSubmit} className="space-y-2.5">
              <div className="text-center mb-1">
                <span className="font-display text-lg font-extrabold tracking-tight text-black">
                  Casually
                </span>
              </div>
              <h1 className="font-display text-center text-sm font-bold tracking-tight text-slate-700">
                {mode === 'signup' ? 'Create account' : 'Sign in'}
              </h1>

              {profileType && (
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-600">
                  <span className="font-medium capitalize">{profileType} account</span>
                  <button
                    type="button"
                    onClick={() => setProfileTypePromptOpen(true)}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    Change
                  </button>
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
                <label className="flex items-start gap-2 pt-1 text-[11px] text-slate-600 select-none cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    I agree to the{' '}
                    <span className="font-semibold text-emerald-700 underline">
                      Terms and Conditions
                    </span>{' '}
                    and Privacy Policy
                  </span>
                </label>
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
        </main>
        {/* Bottom Menu Bar with nothing in */}
        <nav
          aria-label="Bottom navigation"
          className="relative z-10 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="mx-auto flex h-16 max-w-md items-center justify-center px-4" />
        </nav>

        {/* Startup pop-up after 5s name display: choose Seeker or Business profile */}
        {profileTypePromptOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose profile type"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-[340px] rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
              <div className="mb-4 text-center">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Welcome to Casually
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Choose the type of profile you want to create
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectProfileType('seeker')}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-black hover:bg-white active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black text-white">
                    <Search className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900">Create seeker profile</p>
                    <p className="text-[11px] text-slate-500">
                      Find and apply for casual gigs near you
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectProfileType('business')}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-black hover:bg-white active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900">Create business profile</p>
                    <p className="text-[11px] text-slate-500">
                      Post gigs &amp; customize your backcover
                    </p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const handleCompleteOnboarding = async (profile: OnboardingProfile) => {
    setSavingProfile(true);
    try {
      saveLocalOnboardingProfile(user.uid, profile);
      try {
        await setDoc(
          doc(db, 'users', user.uid),
          {
            displayName: profile.basicInfo.fullName,
            email: profile.contactInfo.email || user.email || '',
            photoURL: profile.photoURL,
            avatarId: profile.avatarId,
            trade: profile.trade,
            profileType: profileType || 'seeker',
            basicInfo: profile.basicInfo,
            contactInfo: profile.contactInfo,
            workExperiences: profile.workExperiences,
            references: profile.references,
            onboardingComplete: true,
            updatedAt: profile.updatedAt,
          },
          { merge: true }
        );
      } catch {
        // Keep local onboarding profile if remote schema rejects optional fields
      }
      setOnboardingProfile(profile);
      setEditingOnboarding(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveBusinessProfile = async (next: BusinessProfileRecord) => {
    saveLocalBusinessProfile(user.uid, next);
    setBusinessProfile(next);
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          displayName: next.businessName,
          email: next.email || user.email || '',
          photoURL: next.logoURL,
          trade: next.category,
          profileType: 'business',
          businessProfile: next,
          updatedAt: next.updatedAt,
        },
        { merge: true }
      );
    } catch {
      // Local copy persists even if remote schema differs
    }
  };

  const handleDeleteSeekerProfile = async () => {
    clearLocalOnboardingProfile(user.uid);
    try {
      await deleteDoc(doc(db, 'users', user.uid));
    } catch {
      // Still clear local profile state if remote delete fails
    }
    setUserRows((prev) => prev.filter((r) => r.id !== user.uid));
    setOnboardingProfile(null);
    setEditingOnboarding(false);
  };

  const handleOpenPostGig = () => {
    setGigError('');
    setGigCategory((prev) => prev || businessProfile.category || '');
    setGigLocation((prev) => prev || businessProfile.address || '');
    setPostGigOpen(true);
  };

  const handlePostGig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gigTitle.trim()) {
      setGigError('Please enter a gig title.');
      return;
    }
    setGigError('');
    setPostingGig(true);
    try {
      const posterName =
        businessProfile.businessName || user.displayName || user.email || 'Business';
      const posterLogo = businessProfile.logoURL || '';
      const payload = {
        title: gigTitle.trim(),
        category: gigCategory.trim(),
        locationLabel: gigLocation.trim(),
        price: gigPrice.trim(),
        description: gigDescription.trim(),
        ownerId: user.uid,
        userId: user.uid,
        posterId: user.uid,
        posterName,
        posterEmail: businessProfile.email || user.email || '',
        posterLogo,
        posterPhotoURL: posterLogo,
        createdAt: new Date().toISOString(),
      };
      await addDoc(collection(db, 'services'), payload);
      setGigTitle('');
      setGigPrice('');
      setGigDescription('');
      setPostGigOpen(false);
    } catch (err: any) {
      setGigError(err?.message || 'Could not post gig.');
    } finally {
      setPostingGig(false);
    }
  };

  const handleOpenHireModal = (
    row: { id: string; data: Record<string, any> },
    preset?: { title?: string; location?: string; budget?: string }
  ) => {
    const d = row.data || {};
    const bp = d.businessProfile || {};
    setHireError('');
    setHireNotice('');
    setHireServiceTitle(preset?.title || bp.category || d.trade || '');
    setHireDate('');
    setHireLocation(
      preset?.location ||
        (isBusiness
          ? businessProfile.address || ''
          : onboardingProfile?.basicInfo.location || '')
    );
    setHireBudget(preset?.budget || '');
    setHireNotes('');
    setHireTargetRow(row);
  };

  const handleSubmitHireRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hireTargetRow) return;
    if (!hireServiceTitle.trim()) {
      setHireError('Please enter the service you want to hire.');
      return;
    }
    setHireError('');
    setHireSubmitting(true);
    try {
      const targetData = hireTargetRow.data || {};
      const targetBp = targetData.businessProfile || {};
      const providerName =
        targetBp.businessName || targetData.businessName || targetData.displayName || 'Business';
      const providerLogo = getBusinessLogo(targetData);
      const clientName = isBusiness
        ? businessProfile.businessName || user.displayName || user.email || 'Business'
        : onboardingProfile?.basicInfo.fullName || user.displayName || user.email || 'User';
      const clientLogo = isBusiness
        ? businessProfile.logoURL || ''
        : onboardingProfile?.photoURL || '';
      const nowIso = new Date().toISOString();
      setHireLoadingState('loading');
      await new Promise((res) => window.setTimeout(res, 900));
      await addDoc(collection(db, 'hireRequests'), {
        serviceProviderId: hireTargetRow.id,
        providerName,
        providerLogo,
        providerTrade: targetBp.category || targetData.trade || '',
        clientId: user.uid,
        clientName,
        clientLogo,
        clientEmail: isBusiness
          ? businessProfile.email || user.email || ''
          : onboardingProfile?.contactInfo.email || user.email || '',
        clientType: isBusiness ? 'business' : 'seeker',
        serviceTitle: hireServiceTitle.trim(),
        preferredDate: hireDate.trim(),
        location: hireLocation.trim(),
        budget: hireBudget.trim(),
        notes: hireNotes.trim(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setHireLoadingState('success');
      await new Promise((res) => window.setTimeout(res, 1200));
      setHireTargetRow(null);
      setHireLoadingState(null);
      setActiveTab('hire');
      setHireNotice(`Hire request sent to ${providerName}.`);
      window.setTimeout(() => setHireNotice(''), 3500);
    } catch (err: any) {
      setHireLoadingState(null);
      setHireError(err?.message || 'Could not send hire request.');
    } finally {
      setHireSubmitting(false);
    }
  };

  const getChatThreadId = (uidA: string, uidB: string): string =>
    [uidA, uidB].sort().join('__');

  const openChatWithUser = (
    targetId: string,
    targetName: string,
    targetSubtitle: string,
    targetAvatar: string,
    targetType: 'seeker' | 'business'
  ) => {
    if (!targetId || targetId === user.uid) return;
    setChatTarget({
      id: targetId,
      name: targetName || (targetType === 'business' ? 'Business' : 'Seeker'),
      subtitle: targetSubtitle || undefined,
      avatarUrl: targetAvatar || '',
      initials: getInitials(targetName || 'U'),
      type: targetType,
    });
  };

  const handleSendChatMessage = async (text: string) => {
    if (!chatTarget || !user) return;
    const nowIso = new Date().toISOString();
    const senderName = isBusiness
      ? businessProfile.businessName || user.displayName || user.email || 'Business'
      : onboardingProfile?.basicInfo.fullName || user.displayName || user.email || 'User';
    const senderLogo = isBusiness
      ? businessProfile.logoURL || ''
      : onboardingProfile?.photoURL || '';
    const threadId = getChatThreadId(user.uid, chatTarget.id);
    await addDoc(collection(db, 'hireRequests'), {
      kind: 'chat_message',
      threadId,
      serviceId: threadId,
      serviceProviderId: chatTarget.id,
      clientId: user.uid,
      senderId: user.uid,
      senderName,
      senderLogo,
      senderType: isBusiness ? 'business' : 'seeker',
      recipientId: chatTarget.id,
      recipientName: chatTarget.name,
      recipientLogo: chatTarget.avatarUrl || '',
      recipientType: chatTarget.type,
      text,
      serviceTitle: `Message from ${senderName}`,
      notes: text,
      status: 'pending',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  };

  const handleUpdateHireStatus = async (
    requestId: string,
    status: 'accepted' | 'declined' | 'cancelled'
  ) => {
    setUpdatingRequestId(requestId);
    try {
      await setDoc(
        doc(db, 'hireRequests', requestId),
        {
          status,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } finally {
      setUpdatingRequestId('');
    }
  };

  const dismissAppPopup = (requestId: string) => {
    setDismissedPopupIds((prev) => {
      if (prev.includes(requestId)) return prev;
      const next = [...prev, requestId];
      try {
        localStorage.setItem('casually_dismissed_app_popups', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleOpenApplyGig = (row: { id: string; data: Record<string, any> }) => {
    const d = row.data || {};
    const rawPrice = d.price ?? d.rate ?? d.pay ?? d.amount ?? '';
    setApplyError('');
    setApplyNotice('');
    setApplyMessage('');
    setApplyPhone(
      isBusiness
        ? businessProfile.phone || ''
        : onboardingProfile?.contactInfo.phone || ''
    );
    setApplyRate(
      rawPrice !== '' && rawPrice !== null && rawPrice !== undefined ? String(rawPrice) : ''
    );
    setApplyGigRow(row);
  };

  const handleSubmitGigApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyGigRow || !user) return;
    if (!applyMessage.trim()) {
      setApplyError('Please write a short message about why you are applying.');
      return;
    }
    setApplyError('');
    setApplySubmitting(true);
    try {
      const d = applyGigRow.data || {};
      const title = String(d.title || d.serviceName || 'Gig').trim();
      const loc = String(d.locationLabel || d.locationName || d.address || '').trim();
      const ownerRow = findServiceOwnerRow(d);
      const ownerId =
        ownerRow?.id ||
        String(d.ownerId || d.userId || d.posterId || d.businessId || d.authorId || d.uid || '').trim();
      if (!ownerId) {
        setApplyError('Could not identify the business that posted this gig.');
        return;
      }
      const od = ownerRow?.data || {};
      const obp = od.businessProfile || {};
      const providerName =
        obp.businessName ||
        od.businessName ||
        od.displayName ||
        d.posterName ||
        'Business';
      const providerLogo = resolveGigPosterLogo(d) || getBusinessLogo(od);
      const clientName = isBusiness
        ? businessProfile.businessName || user.displayName || user.email || 'Business'
        : onboardingProfile?.basicInfo.fullName || user.displayName || user.email || 'User';
      const clientLogo = isBusiness
        ? businessProfile.logoURL || ''
        : onboardingProfile?.photoURL || '';
      const clientEmail = isBusiness
        ? businessProfile.email || user.email || ''
        : onboardingProfile?.contactInfo.email || user.email || '';
      const nowIso = new Date().toISOString();
      setApplyLoadingState('loading');
      await new Promise((res) => window.setTimeout(res, 900));
      await addDoc(collection(db, 'hireRequests'), {
        kind: 'gig_application',
        serviceId: applyGigRow.id,
        serviceProviderId: ownerId,
        providerName,
        providerLogo,
        providerTrade: String(d.category || d.trade || obp.category || ''),
        clientId: user.uid,
        clientName,
        clientLogo,
        clientEmail,
        clientPhone: applyPhone.trim(),
        clientType: isBusiness ? 'business' : 'seeker',
        serviceTitle: title,
        preferredDate: '',
        location: loc,
        budget: applyRate.trim(),
        notes: applyMessage.trim(),
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      setApplyLoadingState('success');
      await new Promise((res) => window.setTimeout(res, 1200));
      setApplyGigRow(null);
      setApplyLoadingState(null);
    } catch (err: any) {
      setApplyLoadingState(null);
      setApplyError(err?.message || 'Could not submit application.');
    } finally {
      setApplySubmitting(false);
    }
  };

  const handleUnapplyGig = async (requestId: string) => {
    if (!user || !requestId) return;
    setUnapplyingRequestId(requestId);
    setApplyNotice('');
    try {
      await deleteDoc(doc(db, 'hireRequests', requestId));
      setApplyNotice('You have unapplied from this gig.');
    } catch (err: any) {
      setApplyNotice(err?.message || 'Could not unapply from this gig.');
    } finally {
      setUnapplyingRequestId('');
    }
  };

  if (onboardingLoading) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center bg-slate-100 text-xs font-medium text-slate-600">
        <ToolsWallpaper />
        <Loader2 className="relative z-10 h-5 w-5 animate-spin" />
      </div>
    );
  }

  const isBusiness = profileType === 'business';

  if (!isBusiness && (!onboardingProfile?.onboardingComplete || editingOnboarding)) {
    return (
      <div className="relative flex h-dvh flex-col overflow-hidden bg-slate-100 text-slate-900">
        <ToolsWallpaper />
        <SignupOnboardingFlow
          userEmail={user.email || ''}
          initialProfile={onboardingProfile}
          saving={savingProfile}
          onComplete={handleCompleteOnboarding}
        />
      </div>
    );
  }

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const matchingTrades = normalizedQuery
    ? ALL_WORK_TRADES.filter((trade) => trade.toLowerCase().includes(normalizedQuery))
    : [];

  const getInitials = (name: string) => {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const mergedUserRows = [...userRows];
  if (!mergedUserRows.some((r) => r.id === user.uid)) {
    if (isBusiness) {
      mergedUserRows.unshift({
        id: user.uid,
        data: {
          displayName: businessProfile.businessName || user.email || 'Business',
          email: businessProfile.email || user.email || '',
          photoURL: businessProfile.logoURL,
          trade: businessProfile.category,
          profileType: 'business',
          businessProfile,
        },
      });
    } else if (onboardingProfile) {
      mergedUserRows.unshift({
        id: user.uid,
        data: {
          displayName: onboardingProfile.basicInfo.fullName,
          email: onboardingProfile.contactInfo.email || user.email || '',
          photoURL: onboardingProfile.photoURL,
          trade: onboardingProfile.trade,
          profileType: 'seeker',
          basicInfo: onboardingProfile.basicInfo,
          contactInfo: onboardingProfile.contactInfo,
          workExperiences: onboardingProfile.workExperiences,
          references: onboardingProfile.references,
        },
      });
    }
  }

  const matchesLocationFilter = (
    fields: Array<string | undefined | null>
  ): boolean => {
    const country = locationFilter.country.trim().toLowerCase();
    const province = locationFilter.province.trim().toLowerCase();
    const place = locationFilter.place.trim().toLowerCase();
    if (!country && !province && !place) return true;

    const combined = fields
      .filter(Boolean)
      .map((s) => String(s).trim().toLowerCase())
      .join(' ');

    if (!combined) return false;

    if (country && !combined.includes(country)) return false;
    if (province && !combined.includes(province)) return false;
    if (place && !combined.includes(place)) return false;
    return true;
  };

  const matchesTradeFilter = (
    selectedTrade: string,
    fields: Array<string | undefined | null>
  ): boolean => {
    const target = selectedTrade.trim().toLowerCase();
    if (!target) return true;
    const branches = target
      .split(/[/&]/)
      .map((part) => part.trim())
      .filter((part) => part.length >= 3);
    const candidates = branches.length > 0 ? branches : [target];

    return fields.some((raw) => {
      if (!raw || typeof raw !== 'string') return false;
      const val = raw.trim().toLowerCase();
      if (!val) return false;
      if (val === target || val.includes(target) || target.includes(val)) return true;
      return candidates.some((cand) => {
        if (val === cand || val.includes(cand) || (val.length >= 4 && cand.includes(val))) {
          return true;
        }
        if (!cand.includes(' ')) {
          const stem = cand.replace(/(er|ist|ian|ing)$/i, '').slice(0, 5);
          if (stem.length >= 4 && val.includes(stem)) return true;
        }
        return false;
      });
    });
  };

  const seekersList = mergedUserRows.filter((row) => {
    const d = row.data || {};
    if (d.profileType === 'business') return false;
    const trade = String(d.trade || d.category || '').trim();
    const experienceFields: Array<string | undefined> = Array.isArray(d.workExperiences)
      ? d.workExperiences.flatMap((exp: any) => [
          typeof exp?.role === 'string' ? exp.role : undefined,
          typeof exp?.description === 'string' ? exp.description : undefined,
        ])
      : [];
    if (
      seekerTradeFilter &&
      !matchesTradeFilter(seekerTradeFilter, [
        trade,
        d.basicInfo?.bio,
        ...experienceFields,
      ])
    ) {
      return false;
    }
    const loc = String(d.basicInfo?.location || d.contactInfo?.address || '').trim();
    if (!matchesLocationFilter([loc, trade, d.basicInfo?.fullName, d.displayName])) {
      return false;
    }
    if (!normalizedQuery) return true;
    const hay = [
      d.basicInfo?.fullName,
      d.displayName,
      trade,
      d.basicInfo?.location,
      d.basicInfo?.bio,
      d.email,
      ...experienceFields,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(normalizedQuery);
  });

  const getSeekerPhoto = (d: Record<string, any>): string => {
    const candidates = [d.photoURL, d.avatarURL, d.avatar, d.profilePicture];
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) return c.trim();
    }
    return '';
  };

  const getBusinessLogo = (d: Record<string, any>): string => {
    const bp = d.businessProfile || {};
    const candidates = [bp.logoURL, d.photoURL, d.logoURL];
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) return c.trim();
    }
    return '';
  };

  const businessesList = mergedUserRows.filter((row) => {
    const d = row.data || {};
    const bp = d.businessProfile || {};
    const isRealBusiness = d.profileType === 'business';
    if (!isRealBusiness) return false;
    const hasName = Boolean(
      (typeof bp.businessName === 'string' && bp.businessName.trim()) ||
        (typeof d.displayName === 'string' && d.displayName.trim()) ||
        (typeof d.businessName === 'string' && d.businessName.trim())
    );
    if (!hasName) return false;
    const loc = String(bp.address || d.basicInfo?.location || '').trim();
    const trade = String(bp.category || d.trade || '').trim();
    if (!matchesLocationFilter([loc, trade, bp.businessName, bp.description])) {
      return false;
    }
    if (!normalizedQuery) return true;
    const hay = [
      bp.businessName,
      d.displayName,
      d.businessName,
      d.trade,
      bp.category,
      d.basicInfo?.location,
      bp.address,
      bp.description,
      d.email,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(normalizedQuery);
  });

  const gigsList = serviceRows.filter((row) => {
    const d = row.data || {};
    const category = String(d.category || d.trade || '').trim();
    const loc = String(d.locationLabel || d.locationName || d.address || '').trim();
    if (gigTradeFilter && !matchesTradeFilter(gigTradeFilter, [category, d.title])) {
      return false;
    }
    if (!matchesLocationFilter([loc, category, d.title, d.posterName])) {
      return false;
    }
    if (!normalizedQuery) return true;
    const hay = [
      d.title,
      d.serviceName,
      d.category,
      d.trade,
      d.locationLabel,
      d.locationName,
      d.address,
      d.posterName,
      d.description,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return hay.includes(normalizedQuery);
  });

  const resolveGigPosterLogo = (d: Record<string, any>): string => {
    const directCandidates = [
      d.posterLogo,
      d.posterPhotoURL,
      d.businessLogo,
      d.logoURL,
      d.photoURL,
    ];
    for (const c of directCandidates) {
      if (typeof c === 'string' && c.trim()) return c.trim();
    }
    const ownerCandidates = [
      d.ownerId,
      d.userId,
      d.posterId,
      d.businessId,
      d.authorId,
      d.uid,
    ]
      .filter(Boolean)
      .map(String);
    const posterEmail =
      typeof d.posterEmail === 'string' ? d.posterEmail.trim().toLowerCase() : '';
    const posterName =
      typeof d.posterName === 'string' ? d.posterName.trim().toLowerCase() : '';

    const match = mergedUserRows.find((u) => {
      if (ownerCandidates.includes(u.id)) return true;
      const ud = u.data || {};
      const ubp = ud.businessProfile || {};
      if (
        posterEmail &&
        ((typeof ud.email === 'string' && ud.email.trim().toLowerCase() === posterEmail) ||
          (typeof ubp.email === 'string' && ubp.email.trim().toLowerCase() === posterEmail))
      ) {
        return true;
      }
      if (
        posterName &&
        ((typeof ubp.businessName === 'string' &&
          ubp.businessName.trim().toLowerCase() === posterName) ||
          (typeof ud.displayName === 'string' &&
            ud.displayName.trim().toLowerCase() === posterName))
      ) {
        return true;
      }
      return false;
    });
    if (!match) return '';
    return getBusinessLogo(match.data) || getSeekerPhoto(match.data);
  };

  const findServiceOwnerRow = (d: Record<string, any>) => {
    const ownerCandidates = [
      d.ownerId,
      d.userId,
      d.posterId,
      d.businessId,
      d.authorId,
      d.uid,
    ]
      .filter(Boolean)
      .map(String);
    const posterEmail =
      typeof d.posterEmail === 'string' ? d.posterEmail.trim().toLowerCase() : '';
    const posterName =
      typeof d.posterName === 'string' ? d.posterName.trim().toLowerCase() : '';

    return mergedUserRows.find((u) => {
      if (ownerCandidates.includes(u.id)) return true;
      const ud = u.data || {};
      const ubp = ud.businessProfile || {};
      if (
        posterEmail &&
        ((typeof ud.email === 'string' && ud.email.trim().toLowerCase() === posterEmail) ||
          (typeof ubp.email === 'string' && ubp.email.trim().toLowerCase() === posterEmail))
      ) {
        return true;
      }
      if (
        posterName &&
        ((typeof ubp.businessName === 'string' &&
          ubp.businessName.trim().toLowerCase() === posterName) ||
          (typeof ud.displayName === 'string' &&
            ud.displayName.trim().toLowerCase() === posterName))
      ) {
        return true;
      }
      return false;
    });
  };

  const getBusinessGigs = (
    ownerId: string,
    businessName: string,
    email: string
  ): TimelineGigItem[] => {
    const nameLower = businessName.trim().toLowerCase();
    const emailLower = email.trim().toLowerCase();
    return serviceRows
      .filter((row) => {
        const d = row.data || {};
        const ownerCandidates = [
          d.ownerId,
          d.userId,
          d.posterId,
          d.businessId,
          d.authorId,
          d.uid,
        ];
        if (ownerId && ownerCandidates.some((id) => id && String(id) === ownerId)) {
          return true;
        }
        if (emailLower && typeof d.posterEmail === 'string' && d.posterEmail.toLowerCase() === emailLower) {
          return true;
        }
        if (nameLower && typeof d.posterName === 'string' && d.posterName.trim().toLowerCase() === nameLower) {
          return true;
        }
        return false;
      })
      .map((row) => {
        const d = row.data || {};
        const rawPrice = d.price ?? d.rate ?? d.pay ?? d.amount ?? '';
        return {
          id: row.id,
          title: d.title || d.serviceName || 'Gig / Vacancy',
          category: d.category || d.trade || '',
          location: d.locationLabel || d.locationName || d.address || '',
          price: rawPrice !== '' && rawPrice !== null && rawPrice !== undefined ? String(rawPrice) : '',
          description: d.description || d.details || '',
          posterName: d.posterName || '',
        };
      });
  };

  const settingsSlot = (
    <div aria-label="Settings" className="space-y-3">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Settings className="h-4 w-4 text-slate-700" />
        <h3 className="font-display text-sm font-bold text-slate-900">Settings</h3>
      </div>
      <div className="text-xs text-slate-600">
        <p>
          <span className="font-semibold text-slate-900">Account type:</span>{' '}
          <span>{isBusiness ? 'Business account' : 'Seeker account'}</span>
        </p>
        {user.email && (
          <p className="mt-1 break-all">
            <span className="font-semibold text-slate-900">Email:</span> {user.email}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleExit()}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-red-600 text-xs font-semibold text-white shadow-xs transition hover:bg-red-700 disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <LogOut className="h-4 w-4" />
        )}
        <span>Log out</span>
      </button>
    </div>
  );

  const searchPlaceholder =
    activeTab === 'seekers'
      ? 'Search seekers or trades...'
      : activeTab === 'businesses'
        ? 'Search businesses or trades...'
        : activeTab === 'hire'
          ? 'Search services to hire...'
          : 'Search gigs or trades...';

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-slate-100 text-slate-900">
      <ToolsWallpaper />

      {/* Floating Search Bar (Filter hidden) with integrated Notification Bell */}
      {activeTab !== 'profile' && (() => {
        const seenMs = notifSeenAt ? Date.parse(notifSeenAt) : 0;
        const clearedSet = new Set(clearedNotifIds);
        const markAllRead = () => {
          const now = new Date().toISOString();
          setNotifSeenAt(now);
          try {
            localStorage.setItem('casually_notif_seen_at', now);
          } catch {}
        };
        const persistClearedIds = (nextIds: string[]) => {
          const unique = Array.from(new Set(nextIds));
          setClearedNotifIds(unique);
          try {
            localStorage.setItem('casually_cleared_notif_ids', JSON.stringify(unique));
          } catch {}
        };
        const handleClearNotifIds = (ids: string[]) => {
          persistClearedIds([...clearedNotifIds, ...ids]);
        };

        const bellMessages: NotificationMessageItem[] = [];
        for (const req of hireRequests) {
          const r = req.data || {};
          const status = String(r.status || 'pending').toLowerCase() as
            | 'pending'
            | 'accepted'
            | 'declined'
            | 'cancelled';
          const ts = String(r.updatedAt || r.createdAt || '');
          const tsMs = ts ? Date.parse(ts) : 0;
          const isIncoming = String(r.serviceProviderId || '') === user.uid;
          const isClient = String(r.clientId || '') === user.uid;

          const isChatMsg = r.kind === 'chat_message';
          if (isChatMsg) {
            if (String(r.recipientId || r.serviceProviderId || '') !== user.uid) continue;
            const msgId = `chat_${req.id}`;
            if (clearedSet.has(msgId)) continue;
            const senderId = String(r.senderId || r.clientId || '');
            const senderName = String(r.senderName || r.clientName || 'User');
            const senderLogo = typeof r.senderLogo === 'string' ? r.senderLogo : '';
            const senderType = r.senderType === 'business' ? 'business' : 'seeker';
            bellMessages.push({
              id: msgId,
              kind: 'update',
              title: `New message from ${senderName}`,
              subtitle: String(r.text || r.notes || 'Sent a message'),
              avatarUrl: senderLogo,
              initials: getInitials(senderName),
              avatarClass: 'bg-black',
              status: 'message',
              timestamp: ts,
              unread: !seenMs || tsMs > seenMs,
              onSelect: () => {
                setNotifOpen(false);
                setSearchFocused(false);
                markAllRead();
                openChatWithUser(
                  senderId,
                  senderName,
                  senderType === 'business' ? 'Business' : 'Seeker',
                  senderLogo,
                  senderType
                );
              },
            });
            continue;
          }

          const isGigApp = r.kind === 'gig_application';

          if (isIncoming) {
            const msgId = `in_${req.id}_${status}`;
            if (clearedSet.has(msgId)) continue;
            const meta = [
              r.clientPhone ? `Phone: ${r.clientPhone}` : '',
              r.preferredDate ? `Date: ${r.preferredDate}` : '',
              r.location || '',
              r.budget ? `${isGigApp ? 'Rate' : 'Budget'}: ${r.budget}` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            bellMessages.push({
              id: msgId,
              kind: 'incoming',
              title: isGigApp
                ? `Gig application: ${r.serviceTitle || 'Gig'}`
                : r.serviceTitle || 'Service request',
              subtitle: `From ${r.clientName || r.clientEmail || 'User'}`,
              meta: meta || undefined,
              notes: r.notes || undefined,
              avatarUrl: typeof r.clientLogo === 'string' ? r.clientLogo : '',
              initials: getInitials(r.clientName || 'U'),
              avatarClass: 'bg-slate-900',
              status,
              timestamp: ts,
              unread: status === 'pending' && (!seenMs || tsMs > seenMs),
              busy: updatingRequestId === req.id,
              onAccept:
                status === 'pending'
                  ? () => {
                      dismissAppPopup(req.id);
                      void handleUpdateHireStatus(req.id, 'accepted');
                    }
                  : undefined,
              onDecline:
                status === 'pending'
                  ? () => {
                      dismissAppPopup(req.id);
                      void handleUpdateHireStatus(req.id, 'declined');
                    }
                  : undefined,
              onSelect: () => {
                setActiveTab(isGigApp ? 'gigs' : 'hire');
                setSearchFocused(false);
                markAllRead();
              },
            });
          } else if (isClient && (status === 'accepted' || status === 'declined')) {
            const msgId = `out_${req.id}_${status}`;
            if (clearedSet.has(msgId)) continue;
            bellMessages.push({
              id: msgId,
              kind: 'update',
              title: isGigApp
                ? `${r.providerName || 'Business'} ${status} your application`
                : `${r.providerName || 'Provider'} ${status} your request`,
              subtitle: r.serviceTitle || (isGigApp ? 'Gig application' : 'Service request'),
              avatarUrl: typeof r.providerLogo === 'string' ? r.providerLogo : '',
              initials: getInitials(r.providerName || 'B'),
              avatarClass: 'bg-emerald-700',
              status,
              timestamp: ts,
              unread: !seenMs || tsMs > seenMs,
              onSelect: () => {
                setActiveTab(isGigApp ? 'gigs' : 'hire');
                setSearchFocused(false);
                markAllRead();
              },
            });
          }
        }
        bellMessages.sort(
          (a, b) => (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0)
        );
        const unreadCount = bellMessages.filter((m) => m.unread).length;
        const handleClearAllNotifs = () => {
          persistClearedIds([...clearedNotifIds, ...bellMessages.map((m) => m.id)]);
          markAllRead();
        };

        return (
          <div className="pointer-events-none fixed inset-x-0 top-4 z-30 flex justify-center px-3 sm:px-5">
            <div className="pointer-events-auto relative w-full max-w-xl">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => {
                    setSearchFocused(true);
                    setNotifOpen(false);
                  }}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                    setNotifOpen(false);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-12 w-full rounded-full border border-slate-200/90 bg-white/95 pr-28 pl-11 text-sm text-slate-900 placeholder:text-slate-400 shadow-lg backdrop-blur-md outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-20 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                <SearchLocationFilter
                  location={locationFilter}
                  onChange={setLocationFilter}
                />
                <SearchApplicationsListModal
                  open={applicationsModalOpen}
                  onToggle={() => {
                    setSearchFocused(false);
                    setNotifOpen(false);
                    setApplicationsModalOpen((prev) => !prev);
                  }}
                  onClose={() => setApplicationsModalOpen(false)}
                  hireRequests={hireRequests}
                  currentUserId={user.uid}
                  isBusiness={isBusiness}
                  onAccept={(id) => void handleUpdateHireStatus(id, 'accepted')}
                  onDecline={(id) => void handleUpdateHireStatus(id, 'declined')}
                />
                <SearchNotificationBell
                  open={notifOpen}
                  onToggle={() => {
                    setSearchFocused(false);
                    setApplicationsModalOpen(false);
                    setNotifOpen((prev) => !prev);
                  }}
                  onClose={() => setNotifOpen(false)}
                  messages={bellMessages}
                  unreadCount={unreadCount}
                  onMarkAllRead={markAllRead}
                  onClearIds={handleClearNotifIds}
                  onClearAll={handleClearAllNotifs}
                />
              </div>

            {!notifOpen && searchFocused && normalizedQuery && matchingTrades.length > 0 && (
              <div className="pointer-events-auto mt-2 max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white/98 p-2 shadow-xl backdrop-blur-md">
                <ul className="divide-y divide-slate-100">
                  {matchingTrades.map((trade) => (
                    <li key={trade}>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery(trade);
                          setSearchFocused(false);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span>{trade}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            </div>
          </div>
        );
      })()}

      {/* Main Content Area */}
      <main
        onClick={() => {
          if (searchFocused) setSearchFocused(false);
          if (notifOpen) setNotifOpen(false);
        }}
        className={`relative z-10 min-h-0 flex-1 overflow-y-auto ${
          activeTab === 'profile' ? 'bg-slate-100 p-0' : 'px-4 pt-20 pb-6'
        }`}
      >
        {activeTab === 'profile' ? (
          isBusiness ? (
            <BusinessProfileView
              userEmail={user.email || ''}
              profile={businessProfile}
              onSave={handleSaveBusinessProfile}
              gigs={getBusinessGigs(
                user.uid,
                businessProfile.businessName,
                businessProfile.email || user.email || ''
              )}
              settingsSlot={settingsSlot}
            />
          ) : (
            <SeekerOwnProfileTimeline
              userEmail={user.email || ''}
              profile={onboardingProfile}
              onEditProfile={() => setEditingOnboarding(true)}
              onDeleteProfile={handleDeleteSeekerProfile}
              settingsSlot={settingsSlot}
            />
          )
        ) : (
        <div className="mx-auto w-full max-w-3xl">
          {activeTab === 'seekers' && (
            <section aria-label="Seekers">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="font-display text-base font-bold text-slate-900">Seekers</h2>
                <TradeFilterSelect
                  value={seekerTradeFilter}
                  onChange={setSeekerTradeFilter}
                  ariaLabel="Filter seekers by work trade"
                />
              </div>

              {loadingDirectory ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                </div>
              ) : seekersList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                  {seekerTradeFilter || locationFilter.country || locationFilter.province || locationFilter.place
                    ? 'No seekers found matching the selected trade and location filters.'
                    : 'No seekers found.'}
                </div>
              ) : (
                <div className="space-y-6">
                  {groupByTrade(seekersList, (row) => String(row.data?.trade || row.data?.category || '')).map(
                    ({ trade: groupTrade, items: groupItems }) => (
                      <div key={groupTrade}>
                        <div className="mb-1.5 flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            {groupTrade}
                          </h3>
                          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                            {groupItems.length}
                          </span>
                        </div>
                        <CircleSlideshow
                          ariaLabel={`${groupTrade} seekers`}
                          columns={4}
                          items={groupItems.map((row) => {
                            const d = row.data || {};
                            const name =
                              d.basicInfo?.fullName || d.displayName || d.email || 'Seeker';
                            const photo = getSeekerPhoto(d);
                            const trade = String(d.trade || d.category || '').trim();
                            return {
                              id: row.id,
                              name,
                              subtitle: trade || 'Other',
                              imageUrl: photo,
                              initials: getInitials(name),
                              accentClass: 'bg-emerald-700',
                              onSelect: () => setSelectedSeekerRow(row),
                              actionLabel: row.id !== user.uid ? 'Chat' : undefined,
                              onAction:
                                row.id !== user.uid
                                  ? () =>
                                      openChatWithUser(
                                        row.id,
                                        name,
                                        trade || 'Seeker',
                                        photo,
                                        'seeker'
                                      )
                                  : undefined,
                            };
                          })}
                        />
                      </div>
                    )
                  )}
                </div>
              )}
            </section>
          )}

          {activeTab === 'gigs' && (
            <section aria-label="GiGs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                <h2 className="font-display text-base font-bold text-slate-900">GiGs</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <TradeFilterSelect
                    value={gigTradeFilter}
                    onChange={setGigTradeFilter}
                    ariaLabel="Filter gigs by work trade"
                  />
                  {isBusiness && (
                    <button
                      type="button"
                      onClick={handleOpenPostGig}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-black px-3.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-slate-800"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Post gig</span>
                    </button>
                  )}
                </div>
              </div>

              {applyNotice && (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                  <span>{applyNotice}</span>
                  <button
                    type="button"
                    onClick={() => setApplyNotice('')}
                    aria-label="Dismiss notice"
                    className="shrink-0 opacity-70 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {loadingDirectory ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                </div>
              ) : gigsList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                  {gigTradeFilter || locationFilter.country || locationFilter.province || locationFilter.place
                    ? 'No gigs found matching the selected trade and location filters.'
                    : 'No gigs found.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {gigsList.map((row) => {
                    const d = row.data || {};
                    const title = d.title || d.serviceName || 'Gig';
                    const category = d.category || d.trade || '';
                    const loc = d.locationLabel || d.locationName || d.address || '';
                    const price = d.price ?? d.rate ?? d.pay ?? d.amount ?? '';
                    const poster = d.posterName || '';
                    const posterLogo = resolveGigPosterLogo(d);
                    const logoKey = `gig_logo_${row.id}`;
                    const showPosterLogo = Boolean(posterLogo && !failedImgIds[logoKey]);
                    const description = d.description || d.details || '';
                    const ownerRow = findServiceOwnerRow(d);
                    const ownerId =
                      ownerRow?.id ||
                      String(
                        d.ownerId ||
                          d.userId ||
                          d.posterId ||
                          d.businessId ||
                          d.authorId ||
                          d.uid ||
                          ''
                      );
                    const isOwnGig = Boolean(ownerId && ownerId === user.uid);
                    const canApply = Boolean(ownerId && !isOwnGig);
                    const myApplication = hireRequests.find(
                      (req) =>
                        req.data?.kind === 'gig_application' &&
                        String(req.data?.serviceId || '') === row.id &&
                        String(req.data?.clientId || '') === user.uid
                    );
                    const alreadyApplied = Boolean(myApplication);
                    const applicationStatus = String(
                      myApplication?.data?.status || 'pending'
                    ).toLowerCase();
                    const isUnapplying = Boolean(
                      myApplication && unapplyingRequestId === myApplication.id
                    );
                    return (
                      <article
                        key={row.id}
                        className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs"
                      >
                        <div className="flex items-start gap-3">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white shadow-xs">
                            {showPosterLogo ? (
                              <img
                                src={posterLogo}
                                alt={`${poster || title} logo`}
                                referrerPolicy="no-referrer"
                                onError={() => markImgFailed(logoKey)}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              getInitials(poster || title)
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <h3 className="font-display text-sm font-bold text-slate-900">
                                  {title}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {[poster, category, loc].filter(Boolean).join(' · ')}
                                </p>
                              </div>
                              {price !== '' && price !== null && price !== undefined && (
                                <span className="shrink-0 font-display text-sm font-bold text-emerald-700 tabular-nums">
                                  {String(price)}
                                </span>
                              )}
                            </div>
                            {description && (
                              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                                {description}
                              </p>
                            )}
                            {canApply && (
                              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                                {alreadyApplied && myApplication ? (
                                  <>
                                    <span
                                      className={`inline-flex h-10 items-center rounded-xl border px-3.5 text-xs font-semibold ${
                                        applicationStatus === 'accepted'
                                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                          : applicationStatus === 'declined'
                                            ? 'border-red-200 bg-red-50 text-red-700'
                                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                      }`}
                                    >
                                      {applicationStatus === 'accepted'
                                        ? 'Accepted'
                                        : applicationStatus === 'declined'
                                          ? 'Declined'
                                          : 'Applied'}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={isUnapplying}
                                      onClick={() => void handleUnapplyGig(myApplication.id)}
                                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                                    >
                                      {isUnapplying && (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      )}
                                      <span>Unapply</span>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenApplyGig(row)}
                                    className="inline-flex h-10 items-center justify-center rounded-xl bg-black px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800"
                                  >
                                    Apply
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'businesses' && (() => {
            const filteredBusinesses = businessesList.filter((row) => {
              if (!businessTradeFilter) return true;
              const d = row.data || {};
              const bp = d.businessProfile || {};
              return matchesTradeFilter(businessTradeFilter, [
                bp.category,
                d.trade,
                bp.isPrivate ? '' : bp.description,
              ]);
            });
            return (
              <section aria-label="Businesses">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                  <h2 className="font-display text-base font-bold text-slate-900">Businesses</h2>
                  <TradeFilterSelect
                    value={businessTradeFilter}
                    onChange={setBusinessTradeFilter}
                    ariaLabel="Filter businesses by work trade"
                  />
                </div>

                {hireNotice && (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    <span>{hireNotice}</span>
                    <button
                      type="button"
                      onClick={() => setHireNotice('')}
                      aria-label="Dismiss notice"
                      className="shrink-0 opacity-70 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {loadingDirectory ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                  </div>
                ) : filteredBusinesses.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                    {businessTradeFilter || locationFilter.country || locationFilter.province || locationFilter.place
                      ? 'No businesses found matching the selected trade and location filters.'
                      : 'No businesses found.'}
                  </div>
                ) : (
                  <div className="space-y-6">
                    {groupByTrade(filteredBusinesses, (row) => {
                      const d = row.data || {};
                      const bp = d.businessProfile || {};
                      return String(bp.category || d.trade || '');
                    }).map(({ trade: groupTrade, items: groupItems }) => (
                      <div key={groupTrade}>
                        <div className="mb-1.5 flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                          <h3 className="font-display text-sm font-bold text-slate-900">
                            {groupTrade}
                          </h3>
                          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                            {groupItems.length}
                          </span>
                        </div>
                        <CircleSlideshow
                          ariaLabel={`${groupTrade} businesses`}
                          columns={4}
                          items={groupItems.map((row) => {
                            const d = row.data || {};
                            const bp = d.businessProfile || {};
                            const isBizPrivate = Boolean(bp.isPrivate);
                            const canHire = !isBizPrivate && row.id !== user.uid;
                            const name =
                              bp.businessName || d.businessName || d.displayName || 'Business';
                            const photo = getBusinessLogo(d);
                            const trade = String(bp.category || d.trade || '').trim();
                            return {
                              id: row.id,
                              name,
                              subtitle: trade || 'Other',
                              imageUrl: photo,
                              initials: getInitials(name),
                              accentClass: 'bg-emerald-700',
                              isPrivate: isBizPrivate,
                              onSelect: () => setSelectedBusinessRow(row),
                              actionLabel: canHire ? 'Hire service' : undefined,
                              onAction: canHire ? () => handleOpenHireModal(row) : undefined,
                            };
                          })}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })()}

          {activeTab === 'hire' && (() => {
            const seenOwnerIds = new Set<string>();
            const postedHireableServices = serviceRows
              .map((svc) => {
                const d = svc.data || {};
                const serviceTitle = String(d.title || d.serviceName || '').trim();
                if (!serviceTitle) return null;
                const ownerRow = findServiceOwnerRow(d);
                if (!ownerRow || ownerRow.id === user.uid) return null;
                const od = ownerRow.data || {};
                const obp = od.businessProfile || {};
                if (Boolean(obp.isPrivate)) return null;
                const providerName =
                  obp.businessName ||
                  od.businessName ||
                  od.basicInfo?.fullName ||
                  od.displayName ||
                  d.posterName ||
                  'Provider';
                const loc =
                  d.locationLabel ||
                  d.locationName ||
                  d.address ||
                  obp.address ||
                  od.basicInfo?.location ||
                  '';
                const rawPrice = d.price ?? d.rate ?? d.pay ?? d.amount ?? '';
                const price =
                  rawPrice !== '' && rawPrice !== null && rawPrice !== undefined
                    ? String(rawPrice)
                    : '';
                const category = String(d.category || d.trade || obp.category || od.trade || '');
                if (
                  hireTradeFilter &&
                  !matchesTradeFilter(hireTradeFilter, [category, serviceTitle])
                ) {
                  return null;
                }
                if (normalizedQuery) {
                  const hay = [
                    serviceTitle,
                    providerName,
                    category,
                    loc,
                    price,
                    d.description,
                  ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                  if (!hay.includes(normalizedQuery)) return null;
                }
                seenOwnerIds.add(ownerRow.id);
                return {
                  id: `svc_${svc.id}`,
                  name: serviceTitle,
                  trade: category.trim() || 'Other',
                  subtitle: category.trim() || 'Other',
                  imageUrl:
                    resolveGigPosterLogo(d) ||
                    getBusinessLogo(od) ||
                    getSeekerPhoto(od),
                  initials: getInitials(providerName || serviceTitle),
                  accentClass: 'bg-emerald-700',
                  onSelect: () => {
                    if (od.profileType === 'business') {
                      setSelectedBusinessRow(ownerRow);
                    } else {
                      setSelectedSeekerRow(ownerRow);
                    }
                  },
                  actionLabel: 'Hire service',
                  onAction: () =>
                    handleOpenHireModal(ownerRow, {
                      title: serviceTitle,
                      location: loc,
                      budget: price,
                    }),
                  secondaryActionLabel: 'Chat',
                  onSecondaryAction: () =>
                    openChatWithUser(
                      ownerRow.id,
                      providerName,
                      category.trim() || serviceTitle,
                      resolveGigPosterLogo(d) ||
                        getBusinessLogo(od) ||
                        getSeekerPhoto(od),
                      od.profileType === 'business' ? 'business' : 'seeker'
                    ),
                };
              })
              .filter(Boolean) as Array<{
              id: string;
              name: string;
              trade: string;
              subtitle: string;
              imageUrl: string;
              initials: string;
              accentClass: string;
              onSelect: () => void;
              actionLabel: string;
              onAction: () => void;
              secondaryActionLabel: string;
              onSecondaryAction: () => void;
            }>;

            const businessOfferServices = businessesList
              .filter((row) => {
                if (row.id === user.uid || seenOwnerIds.has(row.id)) return false;
                const bp = row.data?.businessProfile || {};
                if (Boolean(bp.isPrivate)) return false;
                const serviceLabel = String(bp.category || row.data?.trade || '').trim();
                if (!serviceLabel) return false;
                if (
                  hireTradeFilter &&
                  !matchesTradeFilter(hireTradeFilter, [serviceLabel, bp.description])
                ) {
                  return false;
                }
                return true;
              })
              .map((row) => {
                const d = row.data || {};
                const bp = d.businessProfile || {};
                const serviceName = String(bp.category || d.trade || '').trim();
                const businessName =
                  bp.businessName || d.businessName || d.displayName || 'Business';
                const loc = bp.address || d.basicInfo?.location || '';
                return {
                  id: `bizsvc_${row.id}`,
                  name: businessName,
                  trade: serviceName || 'Other',
                  subtitle: serviceName || 'Other',
                  imageUrl: getBusinessLogo(d),
                  initials: getInitials(businessName),
                  accentClass: 'bg-emerald-700',
                  onSelect: () => setSelectedBusinessRow(row),
                  actionLabel: 'Hire service',
                  onAction: () =>
                    handleOpenHireModal(row, {
                      title: serviceName,
                      location: loc,
                    }),
                  secondaryActionLabel: 'Chat',
                  onSecondaryAction: () =>
                    openChatWithUser(
                      row.id,
                      businessName,
                      serviceName || 'Business',
                      getBusinessLogo(d),
                      'business'
                    ),
                };
              });

            const hireableServiceItems = [
              ...postedHireableServices,
              ...businessOfferServices,
            ];

            return (
              <section aria-label="Hire Services">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
                  <h2 className="font-display text-base font-bold text-slate-900">Hire Services</h2>
                  <TradeFilterSelect
                    value={hireTradeFilter}
                    onChange={setHireTradeFilter}
                    ariaLabel="Filter hire services by work trade"
                  />
                </div>

                {hireNotice && (
                  <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
                    <span>{hireNotice}</span>
                    <button
                      type="button"
                      onClick={() => setHireNotice('')}
                      aria-label="Dismiss notice"
                      className="shrink-0 opacity-70 hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {loadingDirectory ? (
                  <div className="flex justify-center py-12">
                    <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                  </div>
                ) : hireableServiceItems.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                    {hireTradeFilter || locationFilter.country || locationFilter.province || locationFilter.place
                      ? 'No services available matching the selected trade and location filters right now.'
                      : 'No services available to hire right now.'}
                  </div>
                ) : (
                  <div className="space-y-6">
                    {groupByTrade(hireableServiceItems, (item) => item.trade).map(
                      ({ trade: groupTrade, items: groupItems }) => (
                        <div key={groupTrade}>
                          <div className="mb-1.5 flex items-center justify-between border-b border-slate-200/80 pb-1.5">
                            <h3 className="font-display text-sm font-bold text-slate-900">
                              {groupTrade}
                            </h3>
                            <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                              {groupItems.length}
                            </span>
                          </div>
                          <CircleSlideshow
                            ariaLabel={`${groupTrade} hire services`}
                            columns={4}
                            items={groupItems}
                          />
                        </div>
                      )
                    )}
                  </div>
                )}
              </section>
            );
          })()}

        </div>
        )}
      </main>

      {/* Bottom Menu Bar: Seekers, Businesses, GiGs (bigger, centered), Hire Services, Profile — all icons black */}
      <nav
        aria-label="Bottom navigation"
        className="relative z-40 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-1">
          {[
            { id: 'seekers' as const, label: 'Seekers', icon: Users },
            { id: 'businesses' as const, label: 'Businesses', icon: Building2 },
            { id: 'gigs' as const, label: 'GiGs', icon: Wrench },
            { id: 'hire' as const, label: 'Hire Services', icon: Briefcase },
            { id: 'profile' as const, label: 'Profile', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isGigs = item.id === 'gigs';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSearchFocused(false);
                  setNotifOpen(false);
                }}
                aria-pressed={active}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-black transition ${
                  active ? 'bg-slate-100' : 'hover:bg-slate-50'
                }`}
              >
                <Icon
                  className={isGigs ? 'h-8 w-8 text-black' : 'h-5 w-5 text-black'}
                  strokeWidth={isGigs ? 2.2 : 2}
                />
                <span
                  className={`max-w-full truncate text-[10px] leading-none text-black ${
                    active ? 'font-bold' : 'font-semibold'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Full-Screen Seeker Profile Timeline */}
      {selectedSeekerRow && (() => {
        const d = selectedSeekerRow.data || {};
        const name = d.basicInfo?.fullName || d.displayName || d.email || 'Seeker';
        const cover =
          typeof d.backcoverURL === 'string'
            ? d.backcoverURL
            : typeof d.coverURL === 'string'
              ? d.coverURL
              : '';
        return (
          <FullScreenSeekerTimeline
            name={name}
            photo={getSeekerPhoto(d)}
            cover={cover}
            trade={d.trade || ''}
            location={d.basicInfo?.location || ''}
            bio={d.basicInfo?.bio || ''}
            phone={d.contactInfo?.phone || ''}
            email={d.contactInfo?.email || d.email || ''}
            experiences={Array.isArray(d.workExperiences) ? d.workExperiences : []}
            references={Array.isArray(d.references) ? d.references : []}
            onClose={() => setSelectedSeekerRow(null)}
            onChat={
              selectedSeekerRow.id !== user.uid
                ? () => {
                    const target = selectedSeekerRow;
                    const td = target.data || {};
                    const tName =
                      td.basicInfo?.fullName || td.displayName || td.email || 'Seeker';
                    setSelectedSeekerRow(null);
                    openChatWithUser(
                      target.id,
                      tName,
                      String(td.trade || 'Seeker'),
                      getSeekerPhoto(td),
                      'seeker'
                    );
                  }
                : undefined
            }
          />
        );
      })()}

      {/* Full-Screen Read-Only Business Profile Timeline */}
      {selectedBusinessRow && (() => {
        const d = selectedBusinessRow.data || {};
        const bp = d.businessProfile || {};
        const name = bp.businessName || d.businessName || d.displayName || 'Business';
        const emailVal = bp.email || d.email || '';
        return (
          <FullScreenBusinessTimeline
            name={name}
            logo={getBusinessLogo(d)}
            backcover={typeof bp.backcoverURL === 'string' ? bp.backcoverURL : ''}
            trade={bp.category || d.trade || ''}
            description={bp.description || d.basicInfo?.bio || ''}
            address={bp.address || d.basicInfo?.location || ''}
            phone={bp.phone || d.contactInfo?.phone || ''}
            email={emailVal}
            website={bp.website || ''}
            isPrivate={Boolean(bp.isPrivate) && selectedBusinessRow.id !== user.uid}
            gigs={getBusinessGigs(selectedBusinessRow.id, name, emailVal)}
            onClose={() => setSelectedBusinessRow(null)}
            onHireService={
              !bp.isPrivate && selectedBusinessRow.id !== user.uid
                ? () => {
                    const target = selectedBusinessRow;
                    setSelectedBusinessRow(null);
                    handleOpenHireModal(target);
                  }
                : undefined
            }
            onChat={
              !bp.isPrivate && selectedBusinessRow.id !== user.uid
                ? () => {
                    const target = selectedBusinessRow;
                    const td = target.data || {};
                    const tbp = td.businessProfile || {};
                    setSelectedBusinessRow(null);
                    openChatWithUser(
                      target.id,
                      tbp.businessName || td.businessName || td.displayName || 'Business',
                      String(tbp.category || td.trade || 'Business'),
                      getBusinessLogo(td),
                      'business'
                    );
                  }
                : undefined
            }
          />
        );
      })()}
      {/* Post Gig Modal (shows business profile picture logo) */}
      {postGigOpen && (() => {
        const posterName =
          businessProfile.businessName || user.displayName || user.email || 'Business';
        const posterLogo = businessProfile.logoURL || '';
        const modalLogoKey = `post_gig_logo_${user.uid}`;
        const showModalLogo = Boolean(posterLogo && !failedImgIds[modalLogoKey]);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Post a gig"
            onClick={() => {
              if (!postingGig) setPostGigOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white shadow-xs">
                    {showModalLogo ? (
                      <img
                        src={posterLogo}
                        alt={`${posterName} logo`}
                        referrerPolicy="no-referrer"
                        onError={() => markImgFailed(modalLogoKey)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(posterName)
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-sm font-bold text-slate-900">
                      Post a gig
                    </h3>
                    <p className="truncate text-xs text-slate-500">
                      Posting as {posterName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={postingGig}
                  onClick={() => setPostGigOpen(false)}
                  aria-label="Close post gig form"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handlePostGig(e)} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Gig title *
                  </label>
                  <input
                    type="text"
                    required
                    value={gigTitle}
                    onChange={(e) => setGigTitle(e.target.value)}
                    placeholder="e.g. Weekend Plumbing Repair"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Trade</label>
                  <select
                    value={gigCategory}
                    onChange={(e) => setGigCategory(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  >
                    <option value="">Select trade</option>
                    {ALL_WORK_TRADES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Location
                    </label>
                    <input
                      type="text"
                      value={gigLocation}
                      onChange={(e) => setGigLocation(e.target.value)}
                      placeholder="Suburb or city"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Pay / Rate
                    </label>
                    <input
                      type="text"
                      value={gigPrice}
                      onChange={(e) => setGigPrice(e.target.value)}
                      placeholder="e.g. R650"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={gigDescription}
                    onChange={(e) => setGigDescription(e.target.value)}
                    placeholder="Describe the work, timing, and requirements"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>

                {gigError && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {gigError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={postingGig}
                    onClick={() => setPostGigOpen(false)}
                    className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={postingGig}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-black px-5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {postingGig && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Post gig</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
      {/* Hire Service Request Modal */}
      {hireTargetRow && (() => {
        const d = hireTargetRow.data || {};
        const bp = d.businessProfile || {};
        const targetName = bp.businessName || d.businessName || d.displayName || 'Business';
        const targetTrade = bp.category || d.trade || '';
        const targetLogo = getBusinessLogo(d);
        const modalKey = `hire_modal_${hireTargetRow.id}`;
        const showModalLogo = Boolean(targetLogo && !failedImgIds[modalKey]);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Hire ${targetName}`}
            onClick={() => {
              if (!hireSubmitting) setHireTargetRow(null);
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white shadow-xs">
                    {showModalLogo ? (
                      <img
                        src={targetLogo}
                        alt={`${targetName} logo`}
                        referrerPolicy="no-referrer"
                        onError={() => markImgFailed(modalKey)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(targetName)
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-sm font-bold text-slate-900">
                      Hire {targetName}
                    </h3>
                    {targetTrade && (
                      <p className="truncate text-xs text-slate-500">{targetTrade}</p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={hireSubmitting}
                  onClick={() => setHireTargetRow(null)}
                  aria-label="Close hire request form"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitHireRequest(e)} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Service needed *
                  </label>
                  <input
                    type="text"
                    required
                    value={hireServiceTitle}
                    onChange={(e) => setHireServiceTitle(e.target.value)}
                    placeholder="e.g. Electrical wiring repair"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Preferred date
                    </label>
                    <input
                      type="date"
                      value={hireDate}
                      onChange={(e) => setHireDate(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Budget / rate
                    </label>
                    <input
                      type="text"
                      value={hireBudget}
                      onChange={(e) => setHireBudget(e.target.value)}
                      placeholder="e.g. R800"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Location / address
                  </label>
                  <input
                    type="text"
                    value={hireLocation}
                    onChange={(e) => setHireLocation(e.target.value)}
                    placeholder="Where is the service needed?"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Details / notes
                  </label>
                  <textarea
                    rows={3}
                    value={hireNotes}
                    onChange={(e) => setHireNotes(e.target.value)}
                    placeholder="Describe the job, timing, or any requirements"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>

                {hireError && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {hireError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={hireSubmitting}
                    onClick={() => setHireTargetRow(null)}
                    className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={hireSubmitting}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-black px-5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {hireSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Send hire request</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Apply to Gig Modal */}
      {applyGigRow && (() => {
        const d = applyGigRow.data || {};
        const title = d.title || d.serviceName || 'Gig';
        const poster = d.posterName || 'Business';
        const category = d.category || d.trade || '';
        const loc = d.locationLabel || d.locationName || d.address || '';
        const posterLogo = resolveGigPosterLogo(d);
        const modalKey = `apply_gig_${applyGigRow.id}`;
        const showLogo = Boolean(posterLogo && !failedImgIds[modalKey]);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Apply to ${title}`}
            onClick={() => {
              if (!applySubmitting) setApplyGigRow(null);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white">
                    {showLogo ? (
                      <img
                        src={posterLogo}
                        alt={`${poster} logo`}
                        referrerPolicy="no-referrer"
                        onError={() => markImgFailed(modalKey)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(poster || title)
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-sm font-bold text-slate-900">
                      Apply to {title}
                    </h3>
                    <p className="truncate text-xs text-slate-500">
                      {[poster, category, loc].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={applySubmitting}
                  onClick={() => setApplyGigRow(null)}
                  aria-label="Close application form"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-60"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmitGigApplication(e)} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Message to business *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={applyMessage}
                    onChange={(e) => setApplyMessage(e.target.value)}
                    placeholder="Introduce yourself and share your relevant experience"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Phone number
                    </label>
                    <input
                      type="tel"
                      value={applyPhone}
                      onChange={(e) => setApplyPhone(e.target.value)}
                      placeholder="Your contact number"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Proposed rate
                    </label>
                    <input
                      type="text"
                      value={applyRate}
                      onChange={(e) => setApplyRate(e.target.value)}
                      placeholder="e.g. R800"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-emerald-600 focus:bg-white tabular-nums"
                    />
                  </div>
                </div>

                {applyError && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {applyError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={applySubmitting}
                    onClick={() => setApplyGigRow(null)}
                    className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={applySubmitting}
                    className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-black px-5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {applySubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Submit application</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Apply to Gig Loading & Success Overlay */}
      {applyLoadingState && (
        <GigApplyLoadingOverlay
          mode="apply"
          status={applyLoadingState}
          title={applyGigRow ? String(applyGigRow.data?.title || 'Gig') : undefined}
        />
      )}

      {/* Hire Service Loading & Success Overlay */}
      {hireLoadingState && (
        <GigApplyLoadingOverlay
          mode="hire"
          status={hireLoadingState}
          title={hireServiceTitle || undefined}
        />
      )}

      {/* Real-Time Chat Modal */}
      {chatTarget && (() => {
        const activeThreadId = getChatThreadId(user.uid, chatTarget.id);
        const threadMessages: ChatMessageItem[] = hireRequests
          .filter((req) => {
            const r = req.data || {};
            if (r.kind !== 'chat_message') return false;
            const tid =
              String(r.threadId || r.serviceId || '') ||
              getChatThreadId(
                String(r.senderId || r.clientId || ''),
                String(r.recipientId || r.serviceProviderId || '')
              );
            return tid === activeThreadId;
          })
          .map((req) => {
            const r = req.data || {};
            return {
              id: req.id,
              senderId: String(r.senderId || r.clientId || ''),
              senderName: String(r.senderName || r.clientName || 'User'),
              text: String(r.text || r.notes || ''),
              createdAt: String(r.createdAt || ''),
            };
          })
          .sort(
            (a, b) =>
              (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
          );
        return (
          <ChatModal
            target={chatTarget}
            currentUserId={user.uid}
            messages={threadMessages}
            onSend={handleSendChatMessage}
            onClose={() => setChatTarget(null)}
          />
        );
      })()}

      {/* Incoming Gig Application Pop-up Alert for Business */}
      {!notifOpen && (() => {
        const popupReq = hireRequests.find((req) => {
          const r = req.data || {};
          return (
            r.kind === 'gig_application' &&
            String(r.serviceProviderId || '') === user.uid &&
            String(r.status || 'pending').toLowerCase() === 'pending' &&
            !dismissedPopupIds.includes(req.id)
          );
        });
        if (!popupReq) return null;
        const r = popupReq.data || {};
        const busyRow = updatingRequestId === popupReq.id;
        const applicantPhoto = typeof r.clientLogo === 'string' ? r.clientLogo : '';
        const popupImgKey = `popup_app_${popupReq.id}`;
        const showPhoto = Boolean(applicantPhoto && !failedImgIds[popupImgKey]);
        const meta = [
          r.clientPhone ? `Phone: ${r.clientPhone}` : '',
          r.location || '',
          r.budget ? `Rate: ${r.budget}` : '',
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="New gig application"
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-900">
                  New gig application
                </h3>
                <button
                  type="button"
                  onClick={() => dismissAppPopup(popupReq.id)}
                  aria-label="Dismiss popup"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3 flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-xs font-bold text-white">
                  {showPhoto ? (
                    <img
                      src={applicantPhoto}
                      alt={r.clientName || 'Applicant'}
                      referrerPolicy="no-referrer"
                      onError={() => markImgFailed(popupImgKey)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(r.clientName || 'U')
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-bold text-slate-900">
                    {r.clientName || r.clientEmail || 'Applicant'}
                  </p>
                  <p className="truncate text-xs text-slate-600">
                    Applied to {r.serviceTitle || 'your gig'}
                  </p>
                </div>
              </div>

              {meta && (
                <p className="mt-3 text-xs text-slate-600 tabular-nums">{meta}</p>
              )}

              {r.notes && (
                <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">
                  {r.notes}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={busyRow}
                  onClick={() => dismissAppPopup(popupReq.id)}
                  className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Later
                </button>
                <button
                  type="button"
                  disabled={busyRow}
                  onClick={() => {
                    dismissAppPopup(popupReq.id);
                    void handleUpdateHireStatus(popupReq.id, 'declined');
                  }}
                  className="inline-flex h-10 items-center rounded-xl border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  Decline
                </button>
                <button
                  type="button"
                  disabled={busyRow}
                  onClick={() => {
                    dismissAppPopup(popupReq.id);
                    void handleUpdateHireStatus(popupReq.id, 'accepted');
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {busyRow && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Accept</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
