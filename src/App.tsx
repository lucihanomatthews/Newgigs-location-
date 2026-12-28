import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  type AppAuthUser,
} from './lib/supabaseData';
import { ToolsWallpaper } from './components/ToolsWallpaper';
import { WORK_TRADE_GROUPS } from './data/workTrades';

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

const SELECTED_TRADE_PREFIX = 'casually_selected_trade_';
function loadSelectedTrade(uid: string): string {
  try {
    return localStorage.getItem(`${SELECTED_TRADE_PREFIX}${uid}`) || '';
  } catch {
    return '';
  }
}
function saveSelectedTrade(uid: string, trade: string) {
  try {
    if (trade) {
      localStorage.setItem(`${SELECTED_TRADE_PREFIX}${uid}`, trade);
    } else {
      localStorage.removeItem(`${SELECTED_TRADE_PREFIX}${uid}`);
    }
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
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(null, (nextUser) => {
      setUser(nextUser);
      setSelectedTrade(nextUser ? loadSelectedTrade(nextUser.uid) : '');
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const handleSelectProfileType = (chosen: ProfileType) => {
    setProfileType(chosen);
    saveProfileType(chosen);
    setProfileTypePromptOpen(false);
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
      setFilterOpen(false);
      setSelectedTrade('');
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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredGroups = WORK_TRADE_GROUPS.map((group) => ({
    category: group.category,
    trades: normalizedQuery
      ? group.trades.filter(
          (trade) =>
            trade.toLowerCase().includes(normalizedQuery) ||
            group.category.toLowerCase().includes(normalizedQuery)
        )
      : group.trades,
  })).filter((group) => group.trades.length > 0);

  const handleChooseTrade = (trade: string) => {
    setSelectedTrade(trade);
    saveSelectedTrade(user.uid, trade);
    setFilterOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-slate-100 text-slate-900">
      <ToolsWallpaper />

      {/* Top Search Bar + Work Trades Filter */}
      <header className="relative z-30 shrink-0 border-b border-slate-200 bg-white/95 px-3 py-3 shadow-xs backdrop-blur-md sm:px-5">
        <div className="mx-auto flex w-full max-w-4xl items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setFilterOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!filterOpen) setFilterOpen(true);
              }}
              placeholder={selectedTrade ? `Selected: ${selectedTrade}` : 'Search work trades...'}
              aria-label="Search work trades"
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFilterOpen((prev) => !prev)}
            aria-expanded={filterOpen}
            aria-controls="work-trades-filter-panel"
            className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border px-4 text-xs font-semibold whitespace-nowrap transition active:scale-[0.98] ${
              filterOpen || selectedTrade
                ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 shrink-0" />
            <span>Filter</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExit()}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 active:scale-[0.98] disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Filter panel displaying all work trades */}
        {filterOpen && (
          <div
            id="work-trades-filter-panel"
            role="region"
            aria-label="All work trades"
            className="mx-auto mt-3 max-h-[calc(100dvh-6rem)] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-sm font-bold text-slate-900">Work trades</h2>
                {selectedTrade && (
                  <button
                    type="button"
                    onClick={() => handleChooseTrade('')}
                    className="text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Clear selection
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label="Close trades filter"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {filteredGroups.length === 0 ? (
              <div className="py-8 text-center">
                <p className="text-sm text-slate-600">
                  No work trades match &ldquo;{searchQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="mt-2 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  Show all trades
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {filteredGroups.map((group) => (
                  <section key={group.category}>
                    <h3 className="mb-2 text-xs font-semibold text-slate-500">
                      {group.category}
                    </h3>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                      {group.trades.map((trade) => {
                        const active = selectedTrade === trade;
                        return (
                          <button
                            key={trade}
                            type="button"
                            onClick={() => handleChooseTrade(trade)}
                            aria-pressed={active}
                            className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition active:scale-[0.98] ${
                              active
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-emerald-500 hover:bg-white'
                            }`}
                          >
                            <span className="leading-snug">{trade}</span>
                            {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main area */}
      <main
        onClick={() => {
          if (filterOpen) setFilterOpen(false);
        }}
        className="relative z-10 flex min-h-0 flex-1 items-center justify-center p-4"
      >
        {selectedTrade && (
          <div className="rounded-2xl border border-slate-200 bg-white/95 px-6 py-4 text-center shadow-sm backdrop-blur-[2px]">
            <p className="text-xs font-medium text-slate-500">Selected trade</p>
            <p className="mt-1 font-display text-lg font-bold text-slate-900">{selectedTrade}</p>
          </div>
        )}
      </main>
    </div>
  );
}
