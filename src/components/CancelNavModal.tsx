import React, { useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import type { GigRequest } from '../lib/chatTypes';

interface CancelNavModalProps {
  request: GigRequest;
  otherPartyName: string;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}

const QUICK_REASONS = [
  'Emergency came up',
  'Running too late',
  'Wrong location',
  'Change of plans',
  'Unable to reach',
];

export function CancelNavModal({
  request,
  otherPartyName,
  onConfirm,
  onClose,
}: CancelNavModalProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reason.trim();
    if (!cleaned) {
      setError(`Please tell ${otherPartyName} why you are cancelling.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onConfirm(cleaned);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not cancel navigation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cancel navigation"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-100 text-red-600">
              <AlertCircle className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-bold text-[#1c1e21]">Cancel navigation</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e4e6eb] text-black hover:bg-[#d8dadf]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 p-4">
          <p className="text-xs leading-relaxed text-[#4b4f56]">
            Tell <span className="font-semibold text-[#1c1e21]">{otherPartyName}</span> your reason
            for cancelling <span className="font-semibold text-[#1c1e21]">{request.gigTitle}</span>.
          </p>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_REASONS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setReason(preset);
                  setError('');
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  reason === preset
                    ? 'bg-black text-white'
                    : 'bg-[#f0f2f5] text-[#4b4f56] hover:bg-[#e4e6eb]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            required
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (error) setError('');
            }}
            placeholder="Write your reason (required)..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-red-500 focus:ring-2 focus:ring-red-500/15"
          />

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 flex-1 rounded-xl bg-[#e4e6eb] text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf]"
            >
              Keep going
            </button>
            <button
              type="submit"
              disabled={busy || !reason.trim()}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Cancel &amp; send
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
