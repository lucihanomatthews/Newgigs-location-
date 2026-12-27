import React, { useState } from 'react';
import { Camera, Check, Loader2, User, X } from 'lucide-react';

export const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80',
];

interface AvatarPickerModalProps {
  currentPhotoURL?: string;
  onSave: (photoURL: string) => Promise<void>;
  onClose: () => void;
}

export function AvatarPickerModal({
  currentPhotoURL = '',
  onSave,
  onClose,
}: AvatarPickerModalProps) {
  const [selected, setSelected] = useState(currentPhotoURL || PRESET_AVATARS[0]);
  const [customUrl, setCustomUrl] = useState(currentPhotoURL || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (urlToSave: string) => {
    const clean = urlToSave.trim();
    if (!clean) {
      setError('Please select or enter a valid image URL.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(clean);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not update profile picture.');
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose profile picture logo"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black text-white">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Choose profile picture
              </h2>
              <p className="text-[11px] text-slate-500">Pick an avatar or enter photo URL</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div>
            <p className="mb-2 text-[11px] font-semibold text-slate-700">Preset avatars</p>
            <div className="grid grid-cols-4 gap-2.5">
              {PRESET_AVATARS.map((url, idx) => {
                const active = selected === url;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setSelected(url);
                      setCustomUrl(url);
                    }}
                    className={`relative aspect-square overflow-hidden rounded-2xl border-2 transition ${
                      active ? 'border-black ring-2 ring-black/20 scale-105' : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <img src={url} alt="Preset avatar" className="h-full w-full object-cover" />
                    {active && (
                      <span className="absolute right-1 bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-black text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="custom-avatar-url" className="mb-1 block text-[11px] font-semibold text-slate-700">
              Or custom image URL
            </label>
            <div className="flex gap-2">
              <input
                id="custom-avatar-url"
                type="url"
                value={customUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setSelected(e.target.value);
                }}
                placeholder="https://example.com/photo.jpg"
                className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(customUrl || selected)}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Save profile picture
          </button>
        </div>
      </div>
    </div>
  );
}
