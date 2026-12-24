import React, { useEffect } from 'react';
import { Check, PartyPopper } from 'lucide-react';

const CONFETTI_PIECES = [
  { left: '12%', delay: '0ms', color: '#1877f2', dx: '-34px', dy: '-58px', rot: '-28deg' },
  { left: '24%', delay: '60ms', color: '#10b981', dx: '-18px', dy: '-70px', rot: '22deg' },
  { left: '38%', delay: '30ms', color: '#f59e0b', dx: '-8px', dy: '-64px', rot: '-18deg' },
  { left: '52%', delay: '90ms', color: '#ec4899', dx: '10px', dy: '-74px', rot: '30deg' },
  { left: '66%', delay: '40ms', color: '#1877f2', dx: '22px', dy: '-60px', rot: '-24deg' },
  { left: '78%', delay: '75ms', color: '#10b981', dx: '34px', dy: '-66px', rot: '26deg' },
  { left: '86%', delay: '110ms', color: '#f59e0b', dx: '42px', dy: '-48px', rot: '-35deg' },
  { left: '18%', delay: '130ms', color: '#8b5cf6', dx: '-42px', dy: '-44px', rot: '38deg' },
];

export function SuccessPopup({
  title,
  heading = 'Congratulations!',
  subtitle,
  actionLabel = 'View listing',
  onAction,
  onClose,
}: {
  title: string;
  heading?: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={heading}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="success-popup-card relative w-full max-w-sm overflow-hidden rounded-2xl bg-white p-7 text-center shadow-2xl"
      >
        {/* Subtle burst confetti */}
        <div className="pointer-events-none absolute inset-x-0 top-14 flex justify-center" aria-hidden="true">
          {CONFETTI_PIECES.map((piece, idx) => (
            <span
              key={idx}
              className="success-confetti absolute h-2.5 w-2.5 rounded-sm"
              style={
                {
                  backgroundColor: piece.color,
                  animationDelay: piece.delay,
                  '--confetti-x': piece.dx,
                  '--confetti-y': piece.dy,
                  '--confetti-rot': piece.rot,
                } as React.CSSProperties
              }
            />
          ))}
        </div>

        {/* Animated check emblem */}
        <div className="success-badge mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm">
            <Check className="h-7 w-7 stroke-[2.8]" />
          </div>
        </div>

        <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1877f2]">
          <PartyPopper className="h-3.5 w-3.5" />
          Published live
        </div>

        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#1c1e21]">
          {heading}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#65676b]">
          {subtitle}{' '}
          <span className="font-semibold text-[#1c1e21]">&ldquo;{title}&rdquo;</span>
        </p>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {onAction && (
            <button
              type="button"
              onClick={onAction}
              className="flex-1 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
            >
              {actionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] ${
              onAction ? '' : 'flex-1'
            }`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
