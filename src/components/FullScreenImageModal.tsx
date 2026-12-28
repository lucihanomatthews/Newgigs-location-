import React, { useEffect, useState } from 'react';
import { Building2, Image as ImageIcon, X } from 'lucide-react';
import { ToolsWallpaper } from './ToolsWallpaper';

export interface FullScreenMediaItem {
  label: string;
  imageUrl?: string;
  fallbackText?: string;
  fallbackKind?: 'backcover' | 'logo';
}

interface FullScreenImageModalProps {
  title: string;
  subtitle?: string;
  primary: FullScreenMediaItem;
  secondary?: FullScreenMediaItem;
  initialActive?: 'primary' | 'secondary';
  onClose: () => void;
  onPlaySound?: () => void;
}

export function FullScreenImageModal({
  title,
  subtitle,
  primary,
  secondary,
  initialActive = 'primary',
  onClose,
  onPlaySound,
}: FullScreenImageModalProps) {
  const [activeKey, setActiveKey] = useState<'primary' | 'secondary'>(initialActive);

  useEffect(() => {
    setActiveKey(initialActive);
  }, [initialActive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const currentItem = activeKey === 'secondary' && secondary ? secondary : primary;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} — ${currentItem.label}`}
      onClick={() => {
        onPlaySound?.();
        onClose();
      }}
      className="fixed inset-0 z-[110] flex flex-col bg-black/95 text-white backdrop-blur-md"
    >
      {/* Top Bar */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-black/60 px-4 py-3"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-bold text-white">{title}</p>
          <p className="truncate text-[11px] text-slate-300">
            {currentItem.label}
            {subtitle ? ` · ${subtitle}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onPlaySound?.();
            onClose();
          }}
          aria-label="Close full screen view"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </header>

      {/* Optional Switcher between Backcover & Profile Picture Logo */}
      {secondary && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex shrink-0 items-center justify-center gap-2 bg-black/40 px-4 py-2.5"
        >
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              setActiveKey('primary');
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeKey === 'primary'
                ? 'bg-white text-black shadow-sm'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {primary.label}
          </button>
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              setActiveKey('secondary');
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeKey === 'secondary'
                ? 'bg-white text-black shadow-sm'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {secondary.label}
          </button>
        </div>
      )}

      {/* Main Full-Screen Image Stage */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4 sm:p-8">
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex max-h-full max-w-full items-center justify-center"
        >
          {currentItem.imageUrl ? (
            <img
              src={currentItem.imageUrl}
              alt={`${title} ${currentItem.label}`}
              referrerPolicy="no-referrer"
              className={
                currentItem.fallbackKind === 'logo'
                  ? 'max-h-[75dvh] max-w-[88vw] rounded-3xl border-4 border-white/20 bg-slate-900 object-contain shadow-2xl'
                  : 'max-h-[78dvh] max-w-[94vw] rounded-2xl border border-white/15 bg-slate-900 object-contain shadow-2xl'
              }
            />
          ) : currentItem.fallbackKind === 'backcover' ? (
            <div className="relative h-[50dvh] w-[90vw] max-w-2xl overflow-hidden rounded-2xl border border-white/20 bg-slate-900 shadow-2xl">
              <ToolsWallpaper />
              <div className="absolute inset-0 flex items-center justify-center bg-black/35 p-4 text-center">
                <p className="rounded-xl bg-black/60 px-4 py-2 text-xs font-semibold text-white">
                  Default Business Backcover
                </p>
              </div>
            </div>
          ) : (
            <div className="flex h-56 w-56 flex-col items-center justify-center rounded-full border-4 border-white/20 bg-slate-900 text-white shadow-2xl">
              <span className="text-5xl font-bold">{currentItem.fallbackText || 'B'}</span>
              <span className="mt-2 text-[11px] text-slate-300">No logo uploaded yet</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
