import React, { useEffect, useState } from 'react';
import { Flag, Loader2, ShieldAlert, X } from 'lucide-react';
import { reportAndHideListing } from '../lib/privacyAndSafety';

interface SafetyReportModalProps {
  target: {
    listingId: string;
    listingType: 'gig' | 'vacancy' | 'service' | 'business' | 'seeker';
    listingTitle: string;
  } | null;
  reporterId?: string;
  onClose: () => void;
  onReported?: (listingId: string) => void;
}

const REPORT_REASONS = [
  'Scam or asks for upfront money / fees',
  'Explicit, adult, or harmful content',
  'Privacy violation (exposes personal/private info)',
  'Fake or misleading profile',
];

export function SafetyReportModal({
  target,
  reporterId,
  onClose,
  onReported,
}: SafetyReportModalProps) {
  const [selectedReason, setSelectedReason] = useState(REPORT_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target) return;
    setSelectedReason(REPORT_REASONS[0]);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [target, submitting, onClose]);

  if (!target) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await reportAndHideListing({
        reporterId,
        listingId: target.listingId,
        listingType: target.listingType,
        listingTitle: target.listingTitle,
        reason: selectedReason,
      });
      onReported?.(target.listingId);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-report-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
      >
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950 px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/15 text-rose-300">
                <ShieldAlert className="h-4.5 w-4.5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <h3 id="safety-report-title" className="font-display text-sm font-bold text-white">
                  Report &amp; Hide Listing
                </h3>
                <p className="mt-0.5 break-words text-[11px] text-slate-300">
                  {target.listingTitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              aria-label="Close report dialog"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2 p-5">
          <p className="text-xs font-medium text-slate-700">
            Select why this listing should be removed from your view:
          </p>
          <div className="space-y-1.5 pt-1">
            {REPORT_REASONS.map((reason) => {
              const active = selectedReason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setSelectedReason(reason)}
                  className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition ${
                    active
                      ? 'border-rose-500 bg-rose-50 text-rose-900'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Flag
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? 'text-rose-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{reason}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleConfirm()}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Report &amp; Remove</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
