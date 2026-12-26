import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Inbox,
  LayoutGrid,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Send,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { checkSupabaseConnection, supabaseHost } from './lib/supabase';
import { AuthScreen } from './components/AuthScreen';
import {
  GIG_CATEGORIES,
  GigModal,
  formatGigPay,
  getGigCategoryIcon,
  normalizeApplicationRecord,
  normalizeGigRecord,
  type CasualGig,
  type GigApplication,
} from './components/GigModal';
import { GigDetailModal } from './components/GigDetailModal';
import {
  addDoc,
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  onAuthStateChanged,
  onSnapshot,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  updateDoc,
  type AppAuthUser,
} from './lib/supabaseData';

type AppView = 'browse' | 'my_gigs' | 'my_applications' | 'account';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('browse');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [openOnly, setOpenOnly] = useState(false);

  // Supabase connection state
  const [connStatus, setConnStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [connError, setConnError] = useState('');
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);
  const [activeHost, setActiveHost] = useState(supabaseHost || '');

  // Auth state
  const [user, setUser] = useState<AppAuthUser | null>(auth.currentUser);
  const [skippedAuth, setSkippedAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Live Supabase data
  const [gigs, setGigs] = useState<CasualGig[]>([]);
  const [loadingGigs, setLoadingGigs] = useState(true);
  const [applications, setApplications] = useState<GigApplication[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Modals
  const [gigModalOpen, setGigModalOpen] = useState(false);
  const [editingGig, setEditingGig] = useState<CasualGig | null>(null);
  const [selectedGigId, setSelectedGigId] = useState<string | null>(null);

  const verifyConnection = useCallback(async () => {
    setConnStatus('checking');
    setConnError('');
    setMissingEnvVars([]);
    const result = await checkSupabaseConnection();
    setActiveHost(supabaseHost || '');
    if (result.connected) {
      setConnStatus('connected');
    } else {
      setConnStatus('error');
      setMissingEnvVars(result.missingEnvVars || []);
      setConnError(result.error || 'Could not connect to Supabase.');
    }
  }, []);

  useEffect(() => {
    void verifyConnection();
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    return () => unsub();
  }, [verifyConnection]);

  // Live subscribe to casual gigs in `services` table
  useEffect(() => {
    setLoadingGigs(true);
    const unsub = onSnapshot(
      collection(db, 'services'),
      (snap) => {
        const list = snap.docs
          .map((d) => normalizeGigRecord(d.id, d.data()))
          .filter((item): item is CasualGig => Boolean(item))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setGigs(list);
        setLoadingGigs(false);
      },
      (err) => {
        setLoadingGigs(false);
        setBannerMsg({ type: 'err', text: err?.message || 'Could not load gigs.' });
      }
    );
    return () => unsub();
  }, []);

  // Live subscribe to gig applications in `hire_requests` table
  useEffect(() => {
    setLoadingApps(true);
    const unsub = onSnapshot(
      collection(db, 'hireRequests'),
      (snap) => {
        const list = snap.docs
          .map((d) => normalizeApplicationRecord(d.id, d.data()))
          .filter((item): item is GigApplication => Boolean(item))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setApplications(list);
        setLoadingApps(false);
      },
      () => {
        setLoadingApps(false);
      }
    );
    return () => unsub();
  }, []);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setBannerMsg({ type, text });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        await signInWithEmailPassword(auth, email, password);
        setPassword('');
        setActiveView('browse');
        setAuthMessage({ type: 'ok', text: 'Signed in successfully.' });
      } else {
        const res = await signUpWithEmailPassword(auth, email, password);
        if (res.alreadyRegistered) {
          setAuthMessage({
            type: 'err',
            text: 'An account with this email already exists. Switch to Sign in.',
          });
        } else if (res.needsEmailConfirmation) {
          setPassword('');
          setAuthMessage({
            type: 'ok',
            text: 'Account created. Check your email to confirm your address.',
          });
        } else {
          setPassword('');
          setActiveView('browse');
          setAuthMessage({ type: 'ok', text: 'Account created and signed in.' });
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
    setAuthMessage(null);
    try {
      await signOutUser(auth);
      setEmail('');
      setPassword('');
      setSearchQuery('');
      setSelectedGigId(null);
      setSkippedAuth(false);
      setAuthMode('signup');
      setAuthMessage({ type: 'ok', text: 'Signed out.' });
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const promptSignIn = (reason: string) => {
    setSelectedGigId(null);
    setGigModalOpen(false);
    setSkippedAuth(false);
    setAuthMode('signup');
    setAuthMessage({ type: 'err', text: reason });
  };

  const handleOpenPostGig = () => {
    if (!user) {
      promptSignIn('Sign in or create an account to post a local gig.');
      return;
    }
    setEditingGig(null);
    setGigModalOpen(true);
  };

  const handleSaveGig = async (payload: Omit<CasualGig, 'id'>, existingId?: string) => {
    if (existingId) {
      await updateDoc(doc(db, 'services', existingId), payload);
      showNotice('ok', 'Gig updated.');
    } else {
      await addDoc(collection(db, 'services'), payload);
      setActiveView('browse');
      setSelectedCategory('all');
      showNotice('ok', 'Your gig is live for local users to apply.');
    }
    setEditingGig(null);
    setGigModalOpen(false);
  };

  const handleToggleGigStatus = async (gig: CasualGig) => {
    const nextStatus = gig.status === 'open' ? 'filled' : 'open';
    try {
      await updateDoc(doc(db, 'services', gig.id), {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
      showNotice('ok', nextStatus === 'filled' ? 'Gig marked as filled.' : 'Gig reopened.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Could not update gig status.');
    }
  };

  const handleDeleteGig = async (gigId: string) => {
    try {
      await deleteDoc(doc(db, 'services', gigId));
      setSelectedGigId(null);
      showNotice('ok', 'Gig deleted.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Could not delete gig.');
    }
  };

  const handleApplyToGig = async (
    gig: CasualGig,
    payload: { applicantName: string; applicantContact: string; message: string }
  ) => {
    if (!user) {
      promptSignIn('Sign in or create an account to apply for gigs.');
      return;
    }
    await addDoc(collection(db, 'hireRequests'), {
      recordType: 'gig_application',
      serviceId: gig.id,
      serviceProviderId: gig.userId,
      clientId: user.uid,
      gigTitle: gig.title,
      gigPayLabel: formatGigPay(gig),
      gigLocation: gig.location,
      applicantName: payload.applicantName,
      applicantContact: payload.applicantContact,
      message: payload.message,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    showNotice('ok', `Application sent for "${gig.title}".`);
  };

  const handleUpdateApplicationStatus = async (
    applicationId: string,
    status: 'accepted' | 'declined'
  ) => {
    try {
      await updateDoc(doc(db, 'hireRequests', applicationId), {
        status,
        updatedAt: new Date().toISOString(),
      });
      showNotice('ok', status === 'accepted' ? 'Applicant accepted.' : 'Applicant declined.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Could not update application.');
    }
  };

  const handleWithdrawApplication = async (applicationId: string) => {
    try {
      await deleteDoc(doc(db, 'hireRequests', applicationId));
      showNotice('ok', 'Application withdrawn.');
    } catch (err: any) {
      showNotice('err', err?.message || 'Could not withdraw application.');
    }
  };

  const applicationsByGig = useMemo(() => {
    const map = new Map<string, GigApplication[]>();
    for (const app of applications) {
      const list = map.get(app.serviceId) || [];
      list.push(app);
      map.set(app.serviceId, list);
    }
    return map;
  }, [applications]);

  const myPostedGigs = useMemo(
    () => (user ? gigs.filter((g) => g.userId === user.uid) : []),
    [gigs, user]
  );

  const myApplications = useMemo(
    () => (user ? applications.filter((a) => a.clientId === user.uid) : []),
    [applications, user]
  );

  const appliedGigIds = useMemo(() => new Set(myApplications.map((a) => a.serviceId)), [myApplications]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const visibleGigs = useMemo(() => {
    const source = activeView === 'my_gigs' ? myPostedGigs : gigs;
    return source.filter((gig) => {
      if (activeView === 'browse' && openOnly && gig.status !== 'open') return false;
      if (selectedCategory !== 'all' && gig.category !== selectedCategory) return false;
      if (!normalizedQuery) return true;
      return (
        gig.title.toLowerCase().includes(normalizedQuery) ||
        gig.category.toLowerCase().includes(normalizedQuery) ||
        gig.location.toLowerCase().includes(normalizedQuery) ||
        gig.description.toLowerCase().includes(normalizedQuery) ||
        gig.posterName.toLowerCase().includes(normalizedQuery) ||
        gig.whenText.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [activeView, gigs, myPostedGigs, openOnly, selectedCategory, normalizedQuery]);

  const selectedGig = useMemo(
    () => (selectedGigId ? gigs.find((g) => g.id === selectedGigId) || null : null),
    [gigs, selectedGigId]
  );

  const userDisplayName = user?.displayName || user?.email?.split('@')[0] || '';

  if (!user && !skippedAuth) {
    return (
      <AuthScreen
        authMode={authMode}
        email={email}
        password={password}
        authBusy={authBusy}
        authMessage={authMessage}
        connStatus={connStatus}
        connError={connError}
        missingEnvVars={missingEnvVars}
        onModeChange={(nextMode) => {
          setAuthMode(nextMode);
          setAuthMessage(null);
        }}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onSubmit={handleAuthSubmit}
        onGoogleSignIn={() => void handleGoogleSignIn()}
        onSkip={() => {
          setSkippedAuth(true);
          setActiveView('browse');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-[#1c1e21]">
      {/* Sticky top bar: NewGiGs stacked on top of the search bar */}
      <header className="sticky top-0 z-30 flex flex-col items-center justify-center gap-2 border-b border-[#ced0d4] bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <button
          type="button"
          onClick={() => {
            setActiveView('browse');
            setSelectedCategory('all');
            setSearchQuery('');
          }}
          className="cursor-pointer text-xl font-extrabold leading-none tracking-tight text-[#3f0b0e]"
        >
          NewGiGs
        </button>
        <label className="relative w-full max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              const next = e.target.value;
              setSearchQuery(next);
              if (next.trim() && activeView !== 'browse' && activeView !== 'my_gigs') {
                setActiveView('browse');
              }
            }}
            placeholder="Search local gigs, tasks, or neighborhoods..."
            aria-label="Search local gigs"
            className="h-10 w-full rounded-full bg-[#f0f2f5] pr-10 pl-11 text-[15px] text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:bg-[#e9ebef] focus:ring-2 focus:ring-[#1877f2]/25"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#d8dadf] text-[#1c1e21] transition hover:bg-[#c9ccd1]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px]">
        {/* Persistent Facebook Marketplace-style Left Rail (Desktop) */}
        <aside className="sticky top-[89px] hidden h-[calc(100vh-89px)] w-[300px] shrink-0 flex-col border-r border-[#ced0d4] bg-white lg:flex">
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <h1 className="px-2 text-2xl font-bold tracking-tight text-[#1c1e21]">Local Gigs</h1>

            <div className="mt-4">
              <button
                type="button"
                onClick={handleOpenPostGig}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-3 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
              >
                <Plus className="h-4 w-4" />
                <span>Post a gig</span>
              </button>
            </div>

            <nav className="mt-4 space-y-0.5" aria-label="Gigs navigation">
              {[
                { id: 'browse' as const, label: 'Browse gigs', icon: Briefcase, count: gigs.length },
                { id: 'my_gigs' as const, label: 'My posted gigs', icon: ClipboardList, count: myPostedGigs.length },
                { id: 'my_applications' as const, label: 'My applications', icon: Inbox, count: myApplications.length },
                { id: 'account' as const, label: user ? userDisplayName || 'Account' : 'Sign in', icon: User, count: undefined },
              ].map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-[15px] font-medium transition ${
                      active ? 'bg-[#e7f3ff] text-[#1877f2]' : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        active ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-[#1c1e21]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="rounded-full bg-[#f0f2f5] px-2 py-0.5 text-xs font-semibold text-[#65676b] tabular-nums">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}

              {user && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-[15px] font-medium text-[#1c1e21] transition hover:bg-[#f0f2f5] disabled:opacity-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21]">
                    <LogOut className="h-[18px] w-[18px]" />
                  </span>
                  <span>Sign out</span>
                </button>
              )}
            </nav>

            <div className="my-4 border-t border-[#e4e6eb]" />

            <div className="mb-2 flex items-center justify-between px-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#65676b]">
                Categories
              </p>
              <button
                type="button"
                onClick={() => setOpenOnly((prev) => !prev)}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  openOnly ? 'bg-[#e7f3ff] text-[#1877f2]' : 'bg-[#f0f2f5] text-[#65676b] hover:bg-[#e4e6eb]'
                }`}
              >
                {openOnly ? 'Open only' : 'All statuses'}
              </button>
            </div>

            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  if (activeView !== 'browse' && activeView !== 'my_gigs') {
                    setActiveView('browse');
                  }
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm font-medium transition ${
                  selectedCategory === 'all' && (activeView === 'browse' || activeView === 'my_gigs')
                    ? 'bg-[#e7f3ff] text-[#1877f2]'
                    : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                    selectedCategory === 'all' ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-[#1c1e21]'
                  }`}
                >
                  <LayoutGrid className="h-4 w-4" />
                </span>
                <span className="truncate">All categories</span>
              </button>
              {GIG_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const active =
                  selectedCategory === cat.id && (activeView === 'browse' || activeView === 'my_gigs');
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      if (activeView !== 'browse' && activeView !== 'my_gigs') {
                        setActiveView('browse');
                      }
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm font-medium transition ${
                      active ? 'bg-[#e7f3ff] text-[#1877f2]' : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        active ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-[#1c1e21]'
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

          <div className="flex items-center justify-between gap-2 border-t border-[#e4e6eb] px-4 py-3 text-xs text-[#65676b]">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
              {connStatus === 'connected' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : connStatus === 'error' ? (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              )}
              <span className="truncate font-mono">
                {activeHost || (connStatus === 'connected' ? 'Connected' : 'Supabase')}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void verifyConnection()}
              aria-label="Recheck connection"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#65676b] hover:bg-[#f0f2f5]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${connStatus === 'checking' ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
          {/* Mobile Navigation & Category Pills */}
          <div className="mb-4 space-y-2 lg:hidden">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={handleOpenPostGig}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1877f2] px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Post gig
              </button>
              {[
                { id: 'browse' as const, label: 'Browse' },
                { id: 'my_gigs' as const, label: `Posted (${myPostedGigs.length})` },
                { id: 'my_applications' as const, label: `Applied (${myApplications.length})` },
                { id: 'account' as const, label: user ? 'Account' : 'Sign in' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    activeView === item.id
                      ? 'bg-[#e7f3ff] text-[#1877f2]'
                      : 'bg-white text-[#1c1e21] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {(activeView === 'browse' || activeView === 'my_gigs') && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                    selectedCategory === 'all'
                      ? 'bg-[#1c1e21] text-white'
                      : 'bg-white text-[#4b4f56] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                  }`}
                >
                  All
                </button>
                {GIG_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition ${
                      selectedCategory === cat.id
                        ? 'bg-[#1c1e21] text-white'
                        : 'bg-white text-[#4b4f56] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {connStatus === 'error' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              <span>
                {connError}
                {missingEnvVars.length > 0 && (
                  <span className="ml-1 font-mono">({missingEnvVars.join(', ')})</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => void verifyConnection()}
                className="font-semibold underline hover:text-red-900"
              >
                Retry
              </button>
            </div>
          )}

          {bannerMsg && (
            <div
              className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
                bannerMsg.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <span>{bannerMsg.text}</span>
              <button
                type="button"
                onClick={() => setBannerMsg(null)}
                aria-label="Dismiss notice"
                className="ml-3 rounded-full p-0.5 hover:bg-black/5"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* BROWSE GIGS & MY POSTED GIGS */}
          {(activeView === 'browse' || activeView === 'my_gigs') && (
            <section>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[#1c1e21]">
                    {activeView === 'my_gigs'
                      ? 'My posted gigs'
                      : normalizedQuery
                        ? `Results for "${searchQuery.trim()}"`
                        : selectedCategory === 'all'
                          ? 'Local casual gigs'
                          : selectedCategory}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#65676b] tabular-nums">
                    {visibleGigs.length} {visibleGigs.length === 1 ? 'gig' : 'gigs'}
                    {activeView === 'browse' && openOnly ? ' · Open only' : ''}
                  </p>
                </div>
                {loadingGigs && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#65676b]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading
                  </span>
                )}
              </div>

              {activeView === 'my_gigs' && !user ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-[#e4e6eb] bg-white px-6 py-14 text-center">
                  <ClipboardList className="mb-3 h-10 w-10 text-[#65676b] stroke-[1.5]" />
                  <p className="text-base font-semibold text-[#1c1e21]">Sign in to see your gigs</p>
                  <p className="mt-1 text-sm text-[#65676b]">
                    Post casual tasks and review local applicants here.
                  </p>
                  <button
                    type="button"
                    onClick={() => promptSignIn('Sign in or create an account to post gigs.')}
                    className="mt-5 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166fe5]"
                  >
                    Sign in
                  </button>
                </div>
              ) : visibleGigs.length === 0 && !loadingGigs ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-[#e4e6eb] bg-white px-6 py-16 text-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#f0f2f5] text-[#65676b]">
                    <Briefcase className="h-7 w-7 stroke-[1.5]" />
                  </div>
                  <p className="text-base font-semibold text-[#1c1e21]">
                    {normalizedQuery
                      ? 'No gigs match your search'
                      : activeView === 'my_gigs'
                        ? "You haven't posted any gigs yet"
                        : 'No gigs posted yet'}
                  </p>
                  <p className="mt-1 max-w-sm text-sm text-[#65676b]">
                    {normalizedQuery
                      ? 'Try searching a different task, category, or neighborhood.'
                      : 'Post a quick local task so people nearby can apply.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => (normalizedQuery ? setSearchQuery('') : handleOpenPostGig())}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#1877f2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166fe5]"
                  >
                    {normalizedQuery ? (
                      'Clear search'
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Post a gig
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
                  {visibleGigs.map((gig) => {
                    const Icon = getGigCategoryIcon(gig.category);
                    const gigApps = applicationsByGig.get(gig.id) || [];
                    const isOwner = Boolean(user && gig.userId === user.uid);
                    const hasApplied = appliedGigIds.has(gig.id);

                    return (
                      <button
                        key={gig.id}
                        type="button"
                        onClick={() => setSelectedGigId(gig.id)}
                        className="group flex flex-col overflow-hidden rounded-lg bg-white text-left shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                      >
                        <div className="relative aspect-square w-full overflow-hidden bg-[#e4e6eb]">
                          {gig.images[0] ? (
                            <img
                              src={gig.images[0]}
                              alt={gig.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#e7f3ff] to-[#f0f2f5] text-[#1877f2]">
                              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs">
                                <Icon className="h-6 w-6 stroke-[1.7]" />
                              </div>
                              <span className="max-w-[85%] truncate text-[11px] font-semibold text-[#4b4f56]">
                                {gig.category}
                              </span>
                            </div>
                          )}

                          {gig.status !== 'open' && (
                            <span className="absolute top-2 left-2 rounded-full bg-[#1c1e21]/80 px-2.5 py-0.5 text-[10px] font-semibold text-white">
                              {gig.status === 'filled' ? 'Filled' : 'Closed'}
                            </span>
                          )}
                          {isOwner && gigApps.length > 0 && (
                            <span className="absolute top-2 right-2 rounded-full bg-[#1877f2] px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                              {gigApps.length} {gigApps.length === 1 ? 'applicant' : 'applicants'}
                            </span>
                          )}
                          {!isOwner && hasApplied && (
                            <span className="absolute top-2 right-2 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              Applied
                            </span>
                          )}
                        </div>

                        <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                          <p className="truncate text-[16px] font-bold leading-snug text-[#1c1e21]">
                            {formatGigPay(gig)}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[14px] font-medium leading-snug text-[#1c1e21]">
                            {gig.title}
                          </p>
                          <div className="mt-auto pt-1.5 space-y-0.5 text-[12px] text-[#65676b]">
                            <p className="flex items-center gap-1 truncate">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{gig.location}</span>
                            </p>
                            {gig.whenText && (
                              <p className="flex items-center gap-1 truncate">
                                <Calendar className="h-3 w-3 shrink-0" />
                                <span className="truncate">{gig.whenText}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* MY APPLICATIONS */}
          {activeView === 'my_applications' && (
            <section className="max-w-3xl space-y-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#1c1e21]">My applications</h2>
                <p className="mt-0.5 text-xs text-[#65676b]">
                  Track the casual gigs you have applied to.
                </p>
              </div>

              {!user ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-[#e4e6eb] bg-white px-6 py-14 text-center">
                  <Send className="mb-3 h-10 w-10 text-[#65676b] stroke-[1.5]" />
                  <p className="text-base font-semibold text-[#1c1e21]">
                    Sign in to track applications
                  </p>
                  <button
                    type="button"
                    onClick={() => promptSignIn('Sign in or create an account to apply for gigs.')}
                    className="mt-4 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166fe5]"
                  >
                    Sign in
                  </button>
                </div>
              ) : loadingApps ? (
                <div className="flex items-center justify-center rounded-xl bg-white py-12 text-sm text-[#65676b]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Loading applications...
                </div>
              ) : myApplications.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-[#e4e6eb] bg-white px-6 py-14 text-center">
                  <Inbox className="mb-3 h-10 w-10 text-[#65676b] stroke-[1.5]" />
                  <p className="text-base font-semibold text-[#1c1e21]">No applications yet</p>
                  <p className="mt-1 text-sm text-[#65676b]">
                    Browse open local gigs and apply with a quick note.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveView('browse')}
                    className="mt-4 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166fe5]"
                  >
                    Browse gigs
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {myApplications.map((app) => {
                    const gigExists = gigs.some((g) => g.id === app.serviceId);
                    const statusStyle =
                      app.status === 'accepted'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : app.status === 'declined'
                          ? 'bg-red-50 text-red-600 border-red-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200';
                    const statusLabel =
                      app.status === 'accepted'
                        ? 'Accepted'
                        : app.status === 'declined'
                          ? 'Declined'
                          : 'Pending';

                    return (
                      <div
                        key={app.id}
                        className="rounded-xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-[#1c1e21]">{app.gigTitle}</h3>
                            <p className="mt-0.5 text-xs text-[#65676b]">
                              <span className="font-semibold text-[#1877f2]">
                                {app.gigPayLabel}
                              </span>
                              {app.gigLocation ? ` · ${app.gigLocation}` : ''}
                            </p>
                          </div>
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusStyle}`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                        {app.message && (
                          <p className="mt-2.5 rounded-lg bg-[#f0f2f5] px-3 py-2 text-xs leading-relaxed text-[#4b4f56]">
                            “{app.message}”
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          {gigExists && (
                            <button
                              type="button"
                              onClick={() => setSelectedGigId(app.serviceId)}
                              className="text-xs font-semibold text-[#1877f2] hover:underline"
                            >
                              View gig
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleWithdrawApplication(app.id)}
                            className="text-xs font-semibold text-red-600 hover:underline"
                          >
                            Withdraw
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ACCOUNT */}
          {activeView === 'account' && (
            <section className="max-w-md space-y-4 rounded-xl bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
              <h2 className="text-xl font-bold tracking-tight text-[#1c1e21]">Account</h2>
              {user ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-lg bg-[#f0f2f5] p-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1877f2] text-base font-bold text-white">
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
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-[#65676b]">
                    Sign in or create an account to post local gigs and apply to tasks nearby.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSkippedAuth(false);
                      setAuthMode('signup');
                    }}
                    className="inline-flex w-full items-center justify-center rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166fe5]"
                  >
                    Open sign-up screen
                  </button>
                </div>
              )}
              {authMessage && (
                <p
                  className={`text-xs font-medium ${
                    authMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {authMessage.text}
                </p>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Post / Edit Gig Modal */}
      {gigModalOpen && user && (
        <GigModal
          userId={user.uid}
          defaultPosterName={userDisplayName || 'Member'}
          defaultContact={user.email || ''}
          initialGig={editingGig}
          onSave={handleSaveGig}
          onClose={() => {
            setGigModalOpen(false);
            setEditingGig(null);
          }}
        />
      )}

      {/* Gig Detail & Apply / Applicants Modal */}
      {selectedGig && (
        <GigDetailModal
          gig={selectedGig}
          currentUserId={user?.uid || null}
          defaultApplicantName={userDisplayName}
          defaultApplicantContact={user?.email || ''}
          applications={applicationsByGig.get(selectedGig.id) || []}
          onClose={() => setSelectedGigId(null)}
          onEdit={(gig) => {
            setEditingGig(gig);
            setSelectedGigId(null);
            setGigModalOpen(true);
          }}
          onToggleStatus={handleToggleGigStatus}
          onDelete={handleDeleteGig}
          onApply={(payload) => handleApplyToGig(selectedGig, payload)}
          onRequireSignIn={() => promptSignIn('Sign in or create an account to apply for this gig.')}
          onUpdateApplicationStatus={handleUpdateApplicationStatus}
          onWithdrawApplication={handleWithdrawApplication}
        />
      )}
    </div>
  );
}
