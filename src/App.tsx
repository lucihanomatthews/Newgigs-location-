import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Search,
  Settings,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  collection,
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
    'seekers' | 'gigs' | 'vacancies' | 'businesses' | 'profile'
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

  useEffect(() => {
    if (!user) {
      setUserRows([]);
      setServiceRows([]);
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
    return () => {
      unsubUsers();
      unsubServices();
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

  const seekersList = mergedUserRows.filter((row) => {
    const d = row.data || {};
    if (d.profileType === 'business') return false;
    if (!normalizedQuery) return true;
    const hay = [
      d.basicInfo?.fullName,
      d.displayName,
      d.trade,
      d.basicInfo?.location,
      d.basicInfo?.bio,
      d.email,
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

  const isVacancyRow = (d: Record<string, any>): boolean => {
    const typeRaw = [
      d.listingType,
      d.type,
      d.kind,
      d.postType,
      d.categoryType,
      d.jobType,
    ]
      .filter((v) => typeof v === 'string' && v.trim())
      .join(' ')
      .toLowerCase();
    if (typeRaw) {
      if (/(vacanc|job|full[\s-]?time|permanent|contract|career|hiring)/.test(typeRaw)) {
        return true;
      }
      if (/(gig|casual|part[\s-]?time|task|service|odd)/.test(typeRaw)) {
        return false;
      }
    }
    const textHay = [d.title, d.serviceName, d.category, d.description]
      .filter((v) => typeof v === 'string' && v.trim())
      .join(' ')
      .toLowerCase();
    return /\b(vacancy|vacancies|job opening|full[\s-]?time|permanent position)\b/.test(textHay);
  };

  const matchesListingQuery = (d: Record<string, any>): boolean => {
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
  };

  const gigsList = serviceRows.filter((row) => {
    const d = row.data || {};
    return !isVacancyRow(d) && matchesListingQuery(d);
  });

  const vacanciesList = serviceRows.filter((row) => {
    const d = row.data || {};
    return isVacancyRow(d) && matchesListingQuery(d);
  });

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
      : activeTab === 'vacancies'
        ? 'Search vacancies or trades...'
        : activeTab === 'businesses'
          ? 'Search businesses or trades...'
          : 'Search gigs or trades...';

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-slate-100 text-slate-900">
      <ToolsWallpaper />

      {/* Floating Search Bar (Filter hidden) */}
      {activeTab !== 'profile' && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-30 flex justify-center px-3 sm:px-5">
          <div className="pointer-events-auto relative w-full max-w-xl">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchFocused(true);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-12 w-full rounded-full border border-slate-200/90 bg-white/95 pr-10 pl-11 text-sm text-slate-900 placeholder:text-slate-400 shadow-lg backdrop-blur-md outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-3 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {searchFocused && normalizedQuery && matchingTrades.length > 0 && (
              <div className="mt-2 max-h-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white/98 p-2 shadow-xl backdrop-blur-md">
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
      )}

      {/* Main Content Area */}
      <main
        onClick={() => {
          if (searchFocused) setSearchFocused(false);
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
              settingsSlot={settingsSlot}
            />
          )
        ) : (
        <div className="mx-auto w-full max-w-3xl">
          {activeTab === 'seekers' && (
            <section aria-label="Seekers">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900">Seekers</h2>
              {loadingDirectory ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                </div>
              ) : seekersList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                  No seekers found.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {seekersList.map((row) => {
                    const d = row.data || {};
                    const name = d.basicInfo?.fullName || d.displayName || d.email || 'Seeker';
                    const photo = getSeekerPhoto(d);
                    const imgKey = `seeker_${row.id}`;
                    const showPhoto = Boolean(photo && !failedImgIds[imgKey]);
                    const trade = d.trade || '';
                    const loc = d.basicInfo?.location || '';
                    const bio = d.basicInfo?.bio || '';
                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => setSelectedSeekerRow(row)}
                        className="flex w-full items-start gap-3.5 rounded-2xl border border-slate-200 bg-white/95 p-4 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-sm"
                      >
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-900 text-xs font-bold text-white shadow-sm ring-1 ring-slate-200">
                          {showPhoto ? (
                            <img
                              src={photo}
                              alt={`${name} profile picture`}
                              referrerPolicy="no-referrer"
                              onError={() => markImgFailed(imgKey)}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            getInitials(name)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-sm font-bold text-slate-900">
                            {name}
                          </p>
                          {(trade || loc) && (
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {[trade, loc].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {bio && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-600">{bio}</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'gigs' && (
            <section aria-label="GiGs">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900">GiGs</h2>
              {loadingDirectory ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                </div>
              ) : gigsList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                  No gigs found.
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
                    const description = d.description || d.details || '';
                    return (
                      <article
                        key={row.id}
                        className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-sm font-bold text-slate-900">
                              {title}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {[category, poster, loc].filter(Boolean).join(' · ')}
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
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'vacancies' && (
            <section aria-label="Vacancies">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900">Vacancies</h2>
              {loadingDirectory ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                </div>
              ) : vacanciesList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                  No vacancies found.
                </div>
              ) : (
                <div className="space-y-3">
                  {vacanciesList.map((row) => {
                    const d = row.data || {};
                    const title = d.title || d.serviceName || 'Vacancy';
                    const category = d.category || d.trade || '';
                    const loc = d.locationLabel || d.locationName || d.address || '';
                    const price = d.price ?? d.rate ?? d.pay ?? d.amount ?? '';
                    const poster = d.posterName || '';
                    const description = d.description || d.details || '';
                    return (
                      <article
                        key={row.id}
                        className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-sm font-bold text-slate-900">
                              {title}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {[category, poster, loc].filter(Boolean).join(' · ')}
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
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'businesses' && (
            <section aria-label="Businesses">
              <h2 className="mb-3 font-display text-base font-bold text-slate-900">Businesses</h2>
              {loadingDirectory ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                </div>
              ) : businessesList.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                  No businesses found.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {businessesList.map((row) => {
                    const d = row.data || {};
                    const bp = d.businessProfile || {};
                    const name =
                      bp.businessName || d.businessName || d.displayName || 'Business';
                    const photo = getBusinessLogo(d);
                    const imgKey = `biz_${row.id}`;
                    const showPhoto = Boolean(photo && !failedImgIds[imgKey]);
                    const trade = bp.category || d.trade || '';
                    const loc = bp.address || d.basicInfo?.location || '';
                    const desc = bp.description || d.basicInfo?.bio || '';
                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => setSelectedBusinessRow(row)}
                        className="flex w-full items-start gap-3.5 rounded-2xl border border-slate-200 bg-white/95 p-4 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-sm"
                      >
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-white bg-emerald-700 text-xs font-bold text-white shadow-sm ring-1 ring-slate-200">
                          {showPhoto ? (
                            <img
                              src={photo}
                              alt={`${name} logo`}
                              referrerPolicy="no-referrer"
                              onError={() => markImgFailed(imgKey)}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            getInitials(name)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-display text-sm font-bold text-slate-900">
                            {name}
                          </h3>
                          {(trade || loc) && (
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {[trade, loc].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {desc && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-600">{desc}</p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

        </div>
        )}
      </main>

      {/* Bottom Menu Bar: Seekers, GiGs, Vacancies, Businesses, Profile */}
      <nav
        aria-label="Bottom navigation"
        className="relative z-40 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-1">
          {[
            { id: 'seekers' as const, label: 'Seekers', icon: Users },
            { id: 'gigs' as const, label: 'GiGs', icon: Wrench },
            { id: 'vacancies' as const, label: 'Vacancies', icon: Briefcase },
            { id: 'businesses' as const, label: 'Businesses', icon: Building2 },
            { id: 'profile' as const, label: 'Profile', icon: User },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setSearchFocused(false);
                }}
                aria-pressed={active}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 transition ${
                  active ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="max-w-full truncate text-[10px] leading-none font-semibold">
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
            gigs={getBusinessGigs(selectedBusinessRow.id, name, emailVal)}
            onClose={() => setSelectedBusinessRow(null)}
          />
        );
      })()}
    </div>
  );
}
