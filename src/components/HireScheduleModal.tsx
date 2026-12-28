import React, { useState } from 'react';
import { Calendar, CheckCircle2, Clock, Loader2, MapPin, X } from 'lucide-react';

interface HireScheduleModalProps {
  candidateName: string;
  gigTitle: string;
  businessAddress?: string;
  initialStartDate?: string;
  initialStartTime?: string;
  isAlreadyHired?: boolean;
  isSubmitting?: boolean;
  onConfirm: (schedule: { startDate: string; startTime: string }) => Promise<void> | void;
  onClose: () => void;
}

function getDefaultDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatStartSchedule(startDate?: string, startTime?: string): string {
  if (!startDate && !startTime) return '';
  let dateLabel = startDate || '';
  if (startDate) {
    try {
      const [y, m, d] = startDate.split('-').map(Number);
      if (y && m && d) {
        const dt = new Date(y, m - 1, d);
        dateLabel = dt.toLocaleDateString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });
      }
    } catch {}
  }
  if (dateLabel && startTime) return `${dateLabel} at ${startTime}`;
  return dateLabel || startTime || '';
}

export function HireScheduleModal({
  candidateName,
  gigTitle,
  businessAddress,
  initialStartDate,
  initialStartTime,
  isAlreadyHired = false,
  isSubmitting = false,
  onConfirm,
  onClose,
}: HireScheduleModalProps) {
  const [startDate, setStartDate] = useState(initialStartDate || getDefaultDateString());
  const [startTime, setStartTime] = useState(initialStartTime || '09:00');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDate.trim() || !startTime.trim()) {
      setErrorMsg('Please select both a starting date and starting time.');
      return;
    }
    setErrorMsg(null);
    await onConfirm({ startDate: startDate.trim(), startTime: startTime.trim() });
  };

  const previewText = formatStartSchedule(startDate, startTime);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isAlreadyHired ? 'Update start date and time' : 'Hire candidate and set start time'}
      className="fixed inset-0 z-[98] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              {isAlreadyHired ? 'Update Starting Date & Time' : 'Hire & Set Starting Time'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {candidateName} · {gigTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close schedule modal"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-5">
          {businessAddress && (
            <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <div className="min-w-0">
                <p className="font-semibold text-slate-900">Work Location</p>
                <p className="truncate text-[11px] text-slate-600">{businessAddress}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="hire-start-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                Start Date
              </label>
              <input
                id="hire-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="hire-start-time"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                Start Time
              </label>
              <input
                id="hire-start-time"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          </div>

          {previewText && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
              <span className="font-semibold">Scheduled Start: </span>
              <span className="tabular-nums">{previewText}</span>
              <p className="mt-0.5 text-[11px] text-emerald-700">
                {candidateName} will receive this start schedule and can start road navigation to your location.
              </p>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-10 flex-[1.5] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {isAlreadyHired ? 'Save Start Time' : 'Hire & Send Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
