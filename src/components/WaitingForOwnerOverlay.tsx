import React from 'react';
import { Loader2, Minimize2, X, Zap } from 'lucide-react';

interface WaitingForOwnerOverlayProps {
  ownerName: string;
  ownerPhotoURL?: string;
  gigTitle: string;
  canceling?: boolean;
  onMinimize: () => void;
  onCancel: () => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'G').slice(0, 2).toUpperCase();
}

export function WaitingForOwnerOverlay({
  ownerName,
  ownerPhotoURL,
  gigTitle,
  canceling = false,
  onMinimize,
  onCancel,
}: WaitingForOwnerOverlayProps) {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [ownerPhotoURL]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Waiting for ${ownerName} to accept`}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-slate-100/95 p-6 backdrop-blur-sm"
    >
      {/* Top-right minimize button */}
      <button
        type="button"
        onClick={onMinimize}
        aria-label="Minimize waiting screen"
        title="Minimize"
        className="absolute top-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-black shadow-sm transition hover:bg-slate-50"
      >
        <Minimize2 className="h-4 w-4" />
      </button>

      {/* Same circle loading design as the GiGs loader */}
      <div className="relative flex h-[280px] w-[280px] items-center justify-center">
        {/* Outer subtle dashed ring */}
        <div className="pointer-events-none absolute inset-[28px] rounded-full border border-dashed border-slate-300" />

        {/* Smooth circular loading arc */}
        <div className="pointer-events-none absolute inset-[50px] rounded-full border-[3px] border-slate-200 border-t-black animate-spin" />

        {/* Orbiting pulsing zap indicator */}
        <div className="orbit-ring pointer-events-none absolute inset-0">
          <div
            style={{ left: '50%', top: '28px' }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            <div className="orbit-item flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-black text-white shadow-md">
              <Zap className="h-4 w-4 fill-white" />
            </div>
          </div>
        </div>

        {/* Center Gig Owner profile picture logo */}
        <div className="relative z-10 h-28 w-28 overflow-hidden rounded-full border-4 border-white bg-slate-900 shadow-lg ring-1 ring-slate-200">
          {ownerPhotoURL && !imgFailed ? (
            <img
              src={ownerPhotoURL}
              alt={ownerName}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-white">
              {getInitials(ownerName)}
            </span>
          )}
        </div>
      </div>

      <h2 className="mt-4 max-w-xs text-center font-display text-base font-bold text-slate-900">
        Waiting for {ownerName} to accept
      </h2>
      <p className="mt-1 max-w-xs truncate text-center text-xs font-medium text-slate-600">
        {gigTitle}
      </p>
      <p className="mt-1 max-w-xs text-center text-[11px] text-slate-500">
        Navigation will start automatically once accepted.
      </p>

      <div className="mt-6 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onMinimize}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          Minimize
        </button>
        <button
          type="button"
          disabled={canceling}
          onClick={onCancel}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-black px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-60"
        >
          {canceling ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <X className="h-3.5 w-3.5" />
          )}
          Cancel request
        </button>
      </div>
    </div>
  );
}
