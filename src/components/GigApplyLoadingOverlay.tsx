import React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';

interface GigApplyLoadingOverlayProps {
  status: 'loading' | 'success';
  title?: string;
}

export function GigApplyLoadingOverlay({ status, title }: GigApplyLoadingOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={status === 'loading' ? 'Applying to gig' : 'Successfully applied'}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-xs rounded-3xl border border-white/20 bg-white/95 p-6 text-center shadow-2xl backdrop-blur-xl">
        {status === 'loading' ? (
          <div className="flex flex-col items-center py-4">
            <div className="relative flex h-16 w-16 items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-slate-200" />
              <div className="absolute inset-0 animate-spin rounded-full border-4 border-black border-t-transparent" />
              <Loader2 className="h-6 w-6 animate-pulse text-black" />
            </div>
            <h3 className="mt-5 font-display text-base font-bold text-slate-900">
              Applying to gig...
            </h3>
            {title && (
              <p className="mt-1 truncate text-xs text-slate-500">{title}</p>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center py-3">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 shadow-inner">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
              Successfully applied
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Your application was sent to the business.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
