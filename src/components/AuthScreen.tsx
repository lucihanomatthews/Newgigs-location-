import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, MessageSquare } from 'lucide-react';

interface AuthScreenProps {
  authMode: 'signin' | 'signup';
  displayName: string;
  email: string;
  password: string;
  authBusy: boolean;
  authMessage: { type: 'ok' | 'err'; text: string } | null;
  connStatus: 'checking' | 'connected' | 'error';
  connError: string;
  missingEnvVars: string[];
  onModeChange: (mode: 'signin' | 'signup') => void;
  onDisplayNameChange: (val: string) => void;
  onEmailChange: (val: string) => void;
  onPasswordChange: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onGoogleSignIn: () => void;
  onSkip: () => void;
}

export function AuthScreen({
  authMode,
  displayName,
  email,
  password,
  authBusy,
  authMessage,
  connStatus,
  connError,
  missingEnvVars,
  onModeChange,
  onDisplayNameChange,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  onGoogleSignIn,
  onSkip,
}: AuthScreenProps) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="relative z-10 grid min-h-dvh w-full bg-transparent lg:grid-cols-2 lg:items-stretch">
      {/* Left Brand Panel (Desktop) */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0f2928] p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white">
            <MessageSquare className="h-5 w-5" />
          </span>
          <span className="font-display text-2xl font-bold tracking-tight">NewGiGs</span>
        </div>

        <div className="my-auto max-w-md space-y-6 py-12">
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight [text-wrap:balance]">
            Simple, real-time messaging with your contacts.
          </h1>
          <p className="text-[15px] leading-relaxed text-teal-100/80">
            Sign up in seconds to find people in your contacts, exchange live messages synced across
            devices, and personalize your profile.
          </p>

          {/* Subtle clean message preview illustration (pure CSS, zero fake telemetry) */}
          <div className="space-y-3 pt-4" aria-hidden="true">
            <div className="max-w-[260px] rounded-2xl rounded-bl-sm bg-white/10 px-4 py-3 text-sm text-teal-50">
              Hey, are we still meeting at noon?
            </div>
            <div className="ml-auto max-w-[260px] rounded-2xl rounded-br-sm bg-teal-600 px-4 py-3 text-sm text-white">
              Yes — I am heading over right now.
            </div>
          </div>
        </div>

        <p className="text-xs text-teal-100/60">Private messaging synced in real time.</p>
      </div>

      {/* Right Auth Form */}
      <div className="flex flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          {/* Mobile Brand Mark */}
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white">
              <MessageSquare className="h-5 w-5" />
            </span>
            <span className="font-display text-2xl font-bold tracking-tight text-slate-900">
              NewGiGs
            </span>
          </div>

          <div className="rounded-3xl border border-white/70 bg-white/90 p-6 shadow-[0_8px_30px_rgba(15,23,42,0.08)] backdrop-blur-md sm:p-8">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
                {authMode === 'signup' ? 'Create your account' : 'Welcome back'}
              </h2>
              <p className="text-sm text-slate-500">
                {authMode === 'signup'
                  ? 'Start chatting with friends and contacts in real time.'
                  : 'Sign in to pick up your conversations.'}
              </p>
            </div>

            {connStatus === 'error' && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                {connError}
                {missingEnvVars.length > 0 && (
                  <span className="ml-1 font-mono">({missingEnvVars.join(', ')})</span>
                )}
              </div>
            )}

            {/* Mode Switcher */}
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onModeChange('signup')}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  authMode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign up
              </button>
              <button
                type="button"
                onClick={() => onModeChange('signin')}
                className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  authMode === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign in
              </button>
            </div>

            <form onSubmit={onSubmit} className="mt-5 space-y-4">
              {authMode === 'signup' && (
                <div className="space-y-1.5">
                  <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => onDisplayNameChange(e.target.value)}
                    placeholder="Alex Rivera"
                    autoComplete="name"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => onEmailChange(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => onPasswordChange(e.target.value)}
                    placeholder={authMode === 'signup' ? 'At least 6 characters' : 'Your password'}
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-11 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute top-1/2 right-1 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition hover:bg-teal-800 active:scale-[0.99] disabled:opacity-60"
              >
                {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                {authMode === 'signup' ? 'Create account' : 'Sign in'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              disabled={authBusy}
              onClick={onGoogleSignIn}
              className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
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
              Continue with Google
            </button>

            <button
              type="button"
              disabled={authBusy}
              onClick={onSkip}
              className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
            >
              Skip for now
            </button>

            {authMessage && (
              <p
                role="status"
                className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  authMessage.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {authMessage.text}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
