import React, { useEffect, useState } from 'react';
import { Database, Eye, EyeOff, Loader2, LogOut, User, Zap } from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  type AppAuthUser,
} from './lib/supabaseData';
import { supabaseHost } from './lib/supabase';

type Tab = 'supabase' | 'gigs' | 'profile';

export default function App() {
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('gigs');

  useEffect(() => {
    const unsub = onAuthStateChanged(null, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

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
          setActiveTab('gigs');
        }
      } else {
        await signInWithEmailPassword(null, email, password);
        setPassword('');
        setActiveTab('gigs');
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

  const handleSignOut = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await signOutUser(null);
      setEmail('');
      setPassword('');
      setMode('signup');
      setActiveTab('gigs');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100 text-xs font-medium text-slate-600">
        <Loader2 className="h-4 w-4 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100 p-4">
        <div className="w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <h1 className="font-display text-center text-base font-bold tracking-tight text-slate-900">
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
              <p
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                  notice.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {notice.text}
              </p>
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

            <p className="pt-1 text-center text-[11px] text-slate-500">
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
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-slate-100 text-slate-900">
      <main className="flex flex-1 items-center justify-center overflow-y-auto p-4">
        {activeTab === 'gigs' ? (
          <div className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-black">
              <Zap className="h-6 w-6" />
            </span>
            <h1 className="font-display text-lg font-bold text-slate-900">GiGs</h1>
            <p className="mt-1 text-xs text-slate-500">Signed in and ready.</p>
          </div>
        ) : activeTab === 'supabase' ? (
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-black">
              <Database className="h-6 w-6" />
            </span>
            <h1 className="font-display text-lg font-bold text-slate-900">Supabase</h1>
            <p className="mt-1 truncate text-xs text-slate-500">
              {supabaseHost || 'Connected'}
            </p>
          </div>
        ) : (
          <div className="w-full max-w-[300px] space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-black">
              <User className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-base font-bold text-slate-900">Profile</h1>
              <p className="mt-0.5 truncate text-xs text-slate-600">{user.email}</p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSignOut()}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        )}
      </main>

      {/* Bottom Menu Bar with GiGs strictly in the middle */}
      <nav
        aria-label="Bottom navigation"
        className="shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="mx-auto grid h-16 max-w-md grid-cols-3 items-center px-2">
          <button
            type="button"
            onClick={() => setActiveTab('supabase')}
            aria-current={activeTab === 'supabase' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl text-black transition ${
              activeTab === 'supabase' ? 'bg-slate-100' : 'hover:bg-slate-50'
            }`}
          >
            <Database
              className={`h-5 w-5 text-black ${
                activeTab === 'supabase' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span
              className={`text-[11px] leading-none text-black ${
                activeTab === 'supabase' ? 'font-bold' : 'font-medium'
              }`}
            >
              Supabase
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('gigs')}
            aria-current={activeTab === 'gigs' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl text-black transition ${
              activeTab === 'gigs' ? 'bg-slate-100' : 'hover:bg-slate-50'
            }`}
          >
            <Zap
              className={`h-5 w-5 text-black ${
                activeTab === 'gigs' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span
              className={`text-[11px] leading-none text-black ${
                activeTab === 'gigs' ? 'font-bold' : 'font-medium'
              }`}
            >
              GiGs
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            aria-current={activeTab === 'profile' ? 'page' : undefined}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl text-black transition ${
              activeTab === 'profile' ? 'bg-slate-100' : 'hover:bg-slate-50'
            }`}
          >
            <User
              className={`h-5 w-5 text-black ${
                activeTab === 'profile' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span
              className={`text-[11px] leading-none text-black ${
                activeTab === 'profile' ? 'font-bold' : 'font-medium'
              }`}
            >
              Profile
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
