import React from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { ProtectedImage } from './ProtectedImage';

interface FullScreenImageModalProps {
  src: string;
  alt: string;
  ariaLabel: string;
  closeAriaLabel: string;
  onClose: () => void;
}

export function FullScreenImageModal({
  src,
  alt,
  ariaLabel,
  closeAriaLabel,
  onClose,
}: FullScreenImageModalProps) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={onClose}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black p-4 select-none"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={closeAriaLabel}
        className="absolute top-4 right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
      >
        <X className="h-5 w-5" />
      </button>
      <ProtectedImage
        src={src}
        alt={alt}
        onClick={(e) => e.stopPropagation()}
        containerClassName="relative flex max-h-[88dvh] max-w-[94vw] items-center justify-center overflow-hidden rounded-2xl select-none"
        className="max-h-[88dvh] max-w-[94vw] rounded-2xl object-contain"
      />
    </div>,
    document.body
  );
}
