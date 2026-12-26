import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  HardDriveUpload,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';

interface AuthScreenProps {
  authMode: 'signin' | 'signup';
  email: string;
  password: string;
  authBusy: boolean;
  authMessage: { type: 'ok' | 'err'; text: string } | null;
  connStatus: 'checking' | 'connected' | 'error';
  connError: string;
  missingEnvVars: string[];
  onModeChange: (mode: 'signin' | 'signup') => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onGoogleSignIn: () => void;
  onSkip: () => void;
}

function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

const FEATURES = [
  {
    icon: Database,
    title: 'Post simple local gigs',
    description: 'Share quick tasks like yard work, moving, errands, or cleaning.',
  },
  {
    icon: ShieldCheck,
    title: 'Apply in seconds',
    description: 'Send a quick message with your availability and contact info.',
  },
  {
    icon: HardDriveUpload,
    title: 'Manage applicants live',
    description: 'Accept or decline helpers right from your posted gig.',
  },
] as const;

export function AuthScreen({
  authMode,
  email,
  password,
  authBusy,
  authMessage,
  connStatus,
  connError,
  missingEnvVars,
  onModeChange,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  onGoogleSignIn,
  onSkip,
}: AuthScreenProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isSignup = authMode === 'signup';

  return (
    <div className="min-h-screen bg-[#f4f5f7] lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Left architectural brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-[#0c1d17] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-16">
        {/* Subtle hairline geometric grid background */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07]"
          aria-hidden="true"
        >
          <defs>
            <pattern id="supabase-grid" width="44" height="44" patternUnits="userSpaceOnUse">
              <path d="M 44 0 L 0 0 0 44" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#supabase-grid)" />
        </svg>

        {/* Soft top-right emerald light */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-28 h-80 w-80 rounded-full bg-emerald-500/20 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-400/30">
            <Database className="h-5 w-5 text-emerald-400" />
          </div>
          <span className="text-xl font-extrabold tracking-tight text-white">NewGiGs</span>
        </div>

        <div className="relative z-10 max-w-md space-y-8">
          <div className="space-y-4">
            <h1 className="text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-[42px]">
              Post simple local gigs or apply to earn nearby.
            </h1>
            <p className="text-[15px] leading-relaxed text-emerald-100/75">
              Connect with neighbors for casual tasks, errands, and everyday help in minutes.
            </p>
          </div>

          <ul className="space-y-5 border-t border-white/10 pt-8">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] ring-1 ring-white/10">
                    <Icon className="h-4 w-4 text-emerald-400" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-sm text-emerald-100/65">{item.description}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="relative z-10 text-xs text-emerald-100/45">
          Secured with Supabase Auth
        </div>
      </aside>

      {/* Right authentication panel */}
      <main className="flex min-h-screen flex-col items-center justify-center px-5 py-10 sm:px-8 lg:bg-white">
        <div className="w-full max-w-[420px] rounded-2xl border border-gray-200 bg-white p-7 shadow-sm sm:p-9 lg:rounded-none lg:border-0 lg:p-0 lg:shadow-none">
          {/* Mobile brand mark */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="text-2xl font-extrabold tracking-tight text-[#3f0b0e]">NewGiGs</span>
          </div>

          <div className="mb-7">
            <h2 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-[28px]">
              {isSignup ? 'Create your account' : 'Welcome back'}
            </h2>
            <p className="mt-1.5 text-sm text-gray-500">
              {isSignup
                ? 'Enter your email and choose a password to get started.'
                : 'Sign in with your account to continue.'}
            </p>
          </div>

          {connStatus === 'error' && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Unable to reach Supabase</p>
                <p className="mt-0.5">
                  {connError}
                  {missingEnvVars.length > 0 && (
                    <span className="ml-1 font-mono">({missingEnvVars.join(', ')})</span>
                  )}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={authBusy}
            onClick={onGoogleSignIn}
            className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-800 shadow-xs transition hover:border-gray-400 hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <GoogleMark />
            <span>Continue with Google</span>
          </button>

          <div className="my-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-gray-200" />
            <span className="text-xs font-medium uppercase tracking-wider text-gray-400">or</span>
            <span className="h-px flex-1 bg-gray-200" />
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-gray-700"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-xl border border-gray-300 bg-white pr-3.5 pl-10 text-sm text-gray-900 placeholder-gray-400 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-gray-700"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  placeholder={isSignup ? 'Create a password' : 'Enter your password'}
                  className="h-11 w-full rounded-xl border border-gray-300 bg-white pr-11 pl-10 text-sm text-gray-900 placeholder-gray-400 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {isSignup && (
                <p className="text-xs text-gray-500">Must be at least 6 characters.</p>
              )}
            </div>

            {authMessage && (
              <div
                role="status"
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-medium leading-relaxed ${
                  authMessage.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {authMessage.type === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <span>{authMessage.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-600/20 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {authBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  <span>{isSignup ? 'Create account' : 'Sign in'}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-600">
            {isSignup ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button
              type="button"
              onClick={() => onModeChange(isSignup ? 'signin' : 'signup')}
              className="font-semibold text-emerald-700 underline-offset-4 transition hover:text-emerald-800 hover:underline"
            >
              {isSignup ? 'Sign in' : 'Create account'}
            </button>
          </p>

          <div className="mt-5 border-t border-gray-200 pt-4 text-center">
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-medium text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"
            >
              Skip for now
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
