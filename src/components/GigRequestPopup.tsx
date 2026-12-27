import React, { useState } from 'react';
import { Check, Loader2, MapPin, X, Zap } from 'lucide-react';
import { Avatar } from './Avatar';
import { formatConversationTimestamp, type GigRequest } from '../lib/chatTypes';

interface GigRequestPopupProps {
  request: GigRequest;
  pendingCount: number;
  onAccept: (request: GigRequest) => Promise<void>;
  onDecline: (request: GigRequest) => Promise<void>;
  onDismiss: () => void;
}

export function GigRequestPopup({
  request,
  pendingCount,
  onAccept,
  onDecline,
  onDismiss,
}: GigRequestPopupProps) {
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="New gig request"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onDismiss}
    >
      <div
        className="w-full max-w-[340px] overflow-hidden rounded-2xl border border-white/80 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black text-white">
              <Zap className="h-3.5 w-3.5" />
            </span>
            <p className="text-xs font-bold tracking-tight text-[#1c1e21]">
              Gig request
              {pendingCount > 1 ? ` · 1 of ${pendingCount}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss popup"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#e4e6eb] text-black hover:bg-[#d8dadf]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-3">
            <Avatar
              name={request.requesterName}
              src={request.requesterPhotoURL}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-[#1c1e21]">
                {request.requesterName}
              </p>
              <p className="text-xs text-[#65676b]">
                Wants to do your gig · {formatConversationTimestamp(request.createdAt)}
              </p>
            </div>
          </div>

          <div className="mt-3.5 rounded-xl bg-[#f0f2f5] p-3">
            <p className="text-sm font-bold leading-snug text-[#1c1e21]">
              {request.gigTitle}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#4b4f56]">
              {request.gigPay && (
                <span className="font-bold text-[#1c1e21] tabular-nums">{request.gigPay}</span>
              )}
              {request.gigLocation && (
                <span className="inline-flex min-w-0 items-center gap-1">
                  <MapPin className="h-3 w-3 shrink-0 text-[#65676b]" />
                  <span className="truncate">{request.gigLocation}</span>
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={async () => {
                setBusy('accept');
                try {
                  await onAccept(request);
                } finally {
                  setBusy(null);
                }
              }}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy === 'accept' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Accept
            </button>

            <button
              type="button"
              disabled={busy !== null}
              onClick={async () => {
                setBusy('decline');
                try {
                  await onDecline(request);
                } finally {
                  setBusy(null);
                }
              }}
              className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-[#e4e6eb] px-3 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] disabled:opacity-60"
            >
              {busy === 'decline' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Decline'}
            </button>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="mt-2 h-8 w-full rounded-lg text-xs font-medium text-[#65676b] hover:bg-slate-100 hover:text-black"
          >
            Decide later
          </button>
        </div>
      </div>
    </div>
  );
}
