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
    'seekers' | 'businesses' | 'gigs' | 'profile' | 'settings'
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
  const [businessViewMode, setBusinessViewMode] = useState<'directory' | 'hire'>('directory');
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
  const [hireError, setHireError] = useState('');
  const [hireNotice, setHireNotice] = useState('');
  const [updatingRequestId, setUpdatingRequestId] = useState('');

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

  const handleOpenHireModal = (row: { id: string; data: Record<string, any> }) => {
    const d = row.data || {};
    const bp = d.businessProfile || {};
    setHireError('');
    setHireNotice('');
    setHireServiceTitle(bp.category || d.trade || '');
    setHireDate('');
    setHireLocation(
      isBusiness
        ? businessProfile.address || ''
        : onboardingProfile?.basicInfo.location || ''
    );
    setHireBudget('');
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
      setHireTargetRow(null);
      setBusinessViewMode('hire');
      setHireNotice(`Hire request sent to ${providerName}.`);
      window.setTimeout(() => setHireNotice(''), 3500);
    } catch (err: any) {
      setHireError(err?.message || 'Could not send hire request.');
    } finally {
      setHireSubmitting(false);
    }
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

  const gigsList = serviceRows.filter((row) => {
    const d = row.data || {};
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
        : 'Search gigs or trades...';

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-slate-100 text-slate-900">
      <ToolsWallpaper />

      {/* Floating Search Bar (Filter hidden) */}
      {activeTab !== 'profile' && activeTab !== 'settings' && (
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
          activeTab === 'profile'
            ? 'bg-slate-100 p-0'
            : activeTab === 'settings'
              ? 'px-4 pt-5 pb-6'
              : 'px-4 pt-20 pb-6'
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
            />
          ) : (
            <SeekerOwnProfileTimeline
              userEmail={user.email || ''}
              profile={onboardingProfile}
              onEditProfile={() => setEditingOnboarding(true)}
              onDeleteProfile={handleDeleteSeekerProfile}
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
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-bold text-slate-900">GiGs</h2>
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
                    const posterLogo = resolveGigPosterLogo(d);
                    const logoKey = `gig_logo_${row.id}`;
                    const showPosterLogo = Boolean(posterLogo && !failedImgIds[logoKey]);
                    const description = d.description || d.details || '';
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
            const hireableBusinesses = businessesList.filter((row) => {
              const bp = row.data?.businessProfile || {};
              return !bp.isPrivate && row.id !== user.uid;
            });
            const sentHireRequests = hireRequests.filter(
              (r) => String(r.data?.clientId || '') === user.uid
            );
            const incomingHireRequests = hireRequests.filter(
              (r) => String(r.data?.serviceProviderId || '') === user.uid
            );
            const pendingIncomingCount = incomingHireRequests.filter(
              (r) => (r.data?.status || 'pending') === 'pending'
            ).length;

            const renderStatusLabel = (status: string) => {
              const normalized = (status || 'pending').toLowerCase();
              if (normalized === 'accepted') {
                return <span className="text-xs font-semibold text-emerald-700">Accepted</span>;
              }
              if (normalized === 'declined') {
                return <span className="text-xs font-semibold text-red-700">Declined</span>;
              }
              if (normalized === 'cancelled') {
                return <span className="text-xs font-semibold text-slate-500">Cancelled</span>;
              }
              return <span className="text-xs font-semibold text-amber-700">Pending</span>;
            };

            return (
              <section aria-label="Businesses">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-base font-bold text-slate-900">Businesses</h2>
                  <div className="flex items-center gap-1 rounded-xl bg-white/90 p-1 shadow-xs ring-1 ring-slate-200">
                    <button
                      type="button"
                      onClick={() => setBusinessViewMode('directory')}
                      className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition ${
                        businessViewMode === 'directory'
                          ? 'bg-black text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      Directory
                    </button>
                    <button
                      type="button"
                      onClick={() => setBusinessViewMode('hire')}
                      className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition ${
                        businessViewMode === 'hire'
                          ? 'bg-black text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {pendingIncomingCount > 0
                        ? `Hire services (${pendingIncomingCount})`
                        : 'Hire services'}
                    </button>
                  </div>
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

                {businessViewMode === 'directory' ? (
                  loadingDirectory ? (
                    <div className="flex justify-center py-12">
                      <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                    </div>
                  ) : businessesList.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white/95 p-8 text-center text-xs text-slate-500">
                      No businesses found.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {businessesList.map((row) => {
                        const d = row.data || {};
                        const bp = d.businessProfile || {};
                        const isBizPrivate = Boolean(bp.isPrivate);
                        const canHire = !isBizPrivate && row.id !== user.uid;
                        const name =
                          bp.businessName || d.businessName || d.displayName || 'Business';
                        const photo = getBusinessLogo(d);
                        const backcover =
                          typeof bp.backcoverURL === 'string' ? bp.backcoverURL : '';
                        const imgKey = `biz_${row.id}`;
                        const coverKey = `biz_card_cover_${row.id}`;
                        const showPhoto = Boolean(photo && !failedImgIds[imgKey]);
                        const showCover = Boolean(backcover && !failedImgIds[coverKey]);
                        const trade = bp.category || d.trade || '';
                        const loc = isBizPrivate ? '' : bp.address || d.basicInfo?.location || '';
                        const desc = isBizPrivate ? '' : bp.description || d.basicInfo?.bio || '';
                        return (
                          <div
                            key={row.id}
                            className="flex w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-sm"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedBusinessRow(row)}
                              className="flex w-full flex-1 flex-col text-left"
                            >
                              {/* Backcover preview (separated from logo below) */}
                              <div className="relative h-24 w-full bg-gradient-to-br from-emerald-800 via-slate-800 to-slate-900">
                                {showCover ? (
                                  <img
                                    src={backcover}
                                    alt={`${name} backcover`}
                                    referrerPolicy="no-referrer"
                                    onError={() => markImgFailed(coverKey)}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-white/35">
                                    <Building2 className="h-6 w-6" />
                                  </div>
                                )}
                              </div>

                              <div className="flex items-start gap-3.5 p-4">
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white shadow-xs">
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
                                  {isBizPrivate ? (
                                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                                      <Lock className="h-3 w-3 shrink-0" />
                                      <span>Private profile</span>
                                    </p>
                                  ) : (
                                    desc && (
                                      <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                                        {desc}
                                      </p>
                                    )
                                  )}
                                </div>
                              </div>
                            </button>

                            {canHire && (
                              <div className="border-t border-slate-100 px-4 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenHireModal(row)}
                                  className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800"
                                >
                                  Hire service
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <div className="space-y-5">
                    {/* Available businesses to hire */}
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Available businesses to hire
                      </h3>
                      {loadingDirectory ? (
                        <div className="flex justify-center py-8">
                          <Loader2 className="h-5 w-5 animate-spin text-slate-500" />
                        </div>
                      ) : hireableBusinesses.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-white/95 p-6 text-center text-xs text-slate-500">
                          No businesses available to hire right now.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {hireableBusinesses.map((row) => {
                            const d = row.data || {};
                            const bp = d.businessProfile || {};
                            const name =
                              bp.businessName || d.businessName || d.displayName || 'Business';
                            const photo = getBusinessLogo(d);
                            const imgKey = `hire_biz_${row.id}`;
                            const showPhoto = Boolean(photo && !failedImgIds[imgKey]);
                            const trade = bp.category || d.trade || '';
                            const loc = bp.address || d.basicInfo?.location || '';
                            return (
                              <div
                                key={row.id}
                                className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => setSelectedBusinessRow(row)}
                                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                >
                                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white">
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
                                    <p className="truncate font-display text-sm font-bold text-slate-900">
                                      {name}
                                    </p>
                                    {(trade || loc) && (
                                      <p className="truncate text-xs text-slate-500">
                                        {[trade, loc].filter(Boolean).join(' · ')}
                                      </p>
                                    )}
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenHireModal(row)}
                                  className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-black px-4 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-slate-800"
                                >
                                  Hire service
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Incoming requests (for businesses) */}
                    {incomingHireRequests.length > 0 && (
                      <div className="space-y-3">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          Incoming hire requests
                        </h3>
                        <div className="space-y-2.5">
                          {incomingHireRequests.map((req) => {
                            const r = req.data || {};
                            const status = String(r.status || 'pending').toLowerCase();
                            const busyRow = updatingRequestId === req.id;
                            const clientPhoto =
                              typeof r.clientLogo === 'string' ? r.clientLogo : '';
                            const clientKey = `hire_in_${req.id}`;
                            const showClientPhoto = Boolean(
                              clientPhoto && !failedImgIds[clientKey]
                            );
                            const meta = [
                              r.preferredDate ? `Date: ${r.preferredDate}` : '',
                              r.location || '',
                              r.budget ? `Budget: ${r.budget}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ');
                            return (
                              <article
                                key={req.id}
                                className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs"
                              >
                                <div className="flex items-start gap-3">
                                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-xs font-bold text-white">
                                    {showClientPhoto ? (
                                      <img
                                        src={clientPhoto}
                                        alt={r.clientName || 'Requester'}
                                        referrerPolicy="no-referrer"
                                        onError={() => markImgFailed(clientKey)}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      getInitials(r.clientName || 'U')
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="truncate font-display text-sm font-bold text-slate-900">
                                          {r.serviceTitle || 'Service request'}
                                        </p>
                                        <p className="truncate text-xs text-slate-500">
                                          From {r.clientName || r.clientEmail || 'User'}
                                        </p>
                                      </div>
                                      {renderStatusLabel(status)}
                                    </div>
                                    {meta && (
                                      <p className="mt-1 text-xs text-slate-600 tabular-nums">
                                        {meta}
                                      </p>
                                    )}
                                    {r.notes && (
                                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                                        {r.notes}
                                      </p>
                                    )}
                                    {status === 'pending' && (
                                      <div className="mt-3 flex items-center gap-2">
                                        <button
                                          type="button"
                                          disabled={busyRow}
                                          onClick={() =>
                                            void handleUpdateHireStatus(req.id, 'accepted')
                                          }
                                          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                        >
                                          {busyRow && (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                          )}
                                          <span>Accept</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busyRow}
                                          onClick={() =>
                                            void handleUpdateHireStatus(req.id, 'declined')
                                          }
                                          className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                                        >
                                          Decline
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Sent hire requests */}
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        My sent hire requests
                      </h3>
                      {sentHireRequests.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 bg-white/95 p-6 text-center text-xs text-slate-500">
                          You have not sent any hire requests yet.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {sentHireRequests.map((req) => {
                            const r = req.data || {};
                            const status = String(r.status || 'pending').toLowerCase();
                            const busyRow = updatingRequestId === req.id;
                            const providerPhoto =
                              typeof r.providerLogo === 'string' ? r.providerLogo : '';
                            const providerKey = `hire_out_${req.id}`;
                            const showProviderPhoto = Boolean(
                              providerPhoto && !failedImgIds[providerKey]
                            );
                            const meta = [
                              r.preferredDate ? `Date: ${r.preferredDate}` : '',
                              r.location || '',
                              r.budget ? `Budget: ${r.budget}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ');
                            return (
                              <article
                                key={req.id}
                                className="rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xs"
                              >
                                <div className="flex items-start gap-3">
                                  <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white">
                                    {showProviderPhoto ? (
                                      <img
                                        src={providerPhoto}
                                        alt={r.providerName || 'Business'}
                                        referrerPolicy="no-referrer"
                                        onError={() => markImgFailed(providerKey)}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      getInitials(r.providerName || 'B')
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="truncate font-display text-sm font-bold text-slate-900">
                                          {r.serviceTitle || 'Service request'}
                                        </p>
                                        <p className="truncate text-xs text-slate-500">
                                          {r.providerName || 'Business'}
                                        </p>
                                      </div>
                                      {renderStatusLabel(status)}
                                    </div>
                                    {meta && (
                                      <p className="mt-1 text-xs text-slate-600 tabular-nums">
                                        {meta}
                                      </p>
                                    )}
                                    {r.notes && (
                                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                                        {r.notes}
                                      </p>
                                    )}
                                    {status === 'pending' && (
                                      <div className="mt-3">
                                        <button
                                          type="button"
                                          disabled={busyRow}
                                          onClick={() =>
                                            void handleUpdateHireStatus(req.id, 'cancelled')
                                          }
                                          className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                                        >
                                          Cancel request
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })()}

          {activeTab === 'settings' && (
            <section aria-label="Settings" className="mx-auto max-w-xl">
              <div className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-sm">
                {settingsSlot}
              </div>
            </section>
          )}

        </div>
        )}
      </main>

      {/* Bottom Menu Bar: Seekers, Businesses, GiGs (bigger, centered), Profile, Settings — all icons black */}
      <nav
        aria-label="Bottom navigation"
        className="relative z-40 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-1">
          {[
            { id: 'seekers' as const, label: 'Seekers', icon: Users },
            { id: 'businesses' as const, label: 'Businesses', icon: Building2 },
            { id: 'gigs' as const, label: 'GiGs', icon: Wrench },
            { id: 'profile' as const, label: 'Profile', icon: User },
            { id: 'settings' as const, label: 'Settings', icon: Settings },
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
    </div>
  );
}
