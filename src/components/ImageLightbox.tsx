import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface LightboxImage {
  src: string;
  alt: string;
  shape?: 'circle' | 'rect';
}

interface ImageLightboxProps {
  image: LightboxImage | null;
  onClose: () => void;
}

export function ImageLightbox({ image, onClose }: ImageLightboxProps) {
  useEffect(() => {
    if (!image) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [image, onClose]);

  if (!image) return null;

  const isCircle = image.shape === 'circle';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.alt}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/92 p-4 backdrop-blur-xs"
    >
      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p className="truncate font-display text-sm font-semibold text-white/90">
          {image.alt}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close image preview"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[82dvh] max-w-[92vw] items-center justify-center"
      >
        <img
          src={image.src}
          alt={image.alt}
          referrerPolicy="no-referrer"
          className={
            isCircle
              ? 'h-72 w-72 rounded-full border-4 border-white/20 object-cover shadow-2xl sm:h-96 sm:w-96'
              : 'max-h-[82dvh] max-w-[92vw] rounded-xl object-contain shadow-2xl'
          }
        />
      </div>
    </div>
  );
}
