import React from 'react';
import { LogOut, Share2, Sparkles, X } from 'lucide-react';

interface LogoutShareReminderModalProps {
  open: boolean;
  onClose: () => void;
  onShare: () => void;
  onConfirmLogout: () => void;
}

export function LogoutShareReminderModal({
  open,
  onClose,
  onShare,
  onConfirmLogout,
}: LogoutShareReminderModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-reminder-title"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
      >
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <Sparkles className="h-5 w-5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-emerald-300/90 uppercase">
                  More Opportunities Await
                </p>
                <h2
                  id="logout-reminder-title"
                  className="font-display mt-0.5 text-base font-bold leading-snug text-white"
                >
                  Share Casually Before You Go
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Help friends, skilled workers, and local businesses discover more gigs and hires.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 bg-slate-50/70 p-5 text-xs text-slate-700">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-emerald-900 shadow-2xs">
            <p className="font-medium leading-relaxed">
              When you share Casually with your network, you unlock more job opportunities, active local gigs, and valuable business connections when you return!
            </p>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onShare();
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
            >
              <Share2 className="h-4 w-4" strokeWidth={2.2} />
              <span>Share App &amp; Invite Network</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onConfirmLogout();
              }}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 transition hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" />
              <span>Log Out Anyway</span>
            </button>
          </div>
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-3 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Cancel / Stay Logged In
          </button>
        </div>
      </div>
    </div>
  );
}
