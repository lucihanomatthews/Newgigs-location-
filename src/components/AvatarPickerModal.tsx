import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, ImageUp, Loader2, RefreshCw, User, X } from 'lucide-react';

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

export type AvatarPickerMode = 'avatars' | 'upload' | 'camera';

interface AvatarPickerModalProps {
  currentPhotoURL?: string;
  initialMode?: AvatarPickerMode;
  onSave: (photoURL: string) => Promise<void> | void;
  onClose: () => void;
}

function resizeImageToDataUrl(img: HTMLImageElement | HTMLVideoElement, sourceWidth: number, sourceHeight: number): string {
  const maxSize = 360;
  const scale = Math.min(1, maxSize / Math.max(sourceWidth, sourceHeight, 1));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

export function AvatarPickerModal({
  currentPhotoURL = '',
  initialMode = 'avatars',
  onSave,
  onClose,
}: AvatarPickerModalProps) {
  const [mode, setMode] = useState<AvatarPickerMode>(initialMode);
  const [selected, setSelected] = useState(currentPhotoURL || PRESET_AVATARS[0]);
  const [customUrl, setCustomUrl] = useState(
    currentPhotoURL && !currentPhotoURL.startsWith('data:image/') ? currentPhotoURL : ''
  );
  const [capturedPreview, setCapturedPreview] = useState<string>(
    currentPhotoURL && currentPhotoURL.startsWith('data:image/') ? currentPhotoURL : ''
  );
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (mode !== 'camera' || capturedPreview) {
      stopCamera();
      return;
    }

    const startCamera = async () => {
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera capture is not supported in this browser. Try uploading a photo instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCameraActive(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) {
          setCameraError('Could not access camera. Please allow camera permission or upload a selfie photo.');
        }
      }
    };

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [mode, capturedPreview]);

  const handleCaptureSelfie = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is still warming up. Please try again.');
      return;
    }
    const dataUrl = resizeImageToDataUrl(video, video.videoWidth, video.videoHeight);
    if (!dataUrl) {
      setCameraError('Could not capture photo.');
      return;
    }
    setCapturedPreview(dataUrl);
    setSelected(dataUrl);
    stopCamera();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      const img = new Image();
      img.onload = () => {
        const compressed = resizeImageToDataUrl(img, img.naturalWidth, img.naturalHeight) || result;
        setCapturedPreview(compressed);
        setSelected(compressed);
      };
      img.onerror = () => {
        setError('Could not read the selected image file.');
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    const urlToSave =
      mode === 'avatars' ? (customUrl.trim() || selected) : (capturedPreview || selected);
    const clean = urlToSave.trim();
    if (!clean) {
      setError('Please capture a selfie, upload a photo, or choose an avatar.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      stopCamera();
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
      aria-label="Profile photo and avatar"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black text-white">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Profile photo &amp; avatar
              </h2>
              <p className="text-[11px] text-slate-500">
                Capture face selfie, upload photo, or choose avatar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Mode selector */}
        <div className="grid grid-cols-3 gap-1.5 border-b border-slate-100 bg-slate-50 p-2">
          <button
            type="button"
            onClick={() => {
              setError('');
              setMode('camera');
            }}
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition ${
              mode === 'camera'
                ? 'bg-black text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Selfie
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setMode('upload');
            }}
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition ${
              mode === 'upload'
                ? 'bg-black text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ImageUp className="h-3.5 w-3.5" />
            Upload
          </button>
          <button
            type="button"
            onClick={() => {
              setError('');
              setMode('avatars');
            }}
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition ${
              mode === 'avatars'
                ? 'bg-black text-white shadow-xs'
                : 'bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Avatars
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {mode === 'camera' && (
            <div className="space-y-3">
              {capturedPreview ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="h-44 w-44 overflow-hidden rounded-full border-4 border-slate-100 shadow-md">
                    <img
                      src={capturedPreview}
                      alt="Captured face selfie"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setCapturedPreview('')}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retake selfie
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="relative flex h-52 w-52 items-center justify-center overflow-hidden rounded-full border-4 border-slate-200 bg-slate-950 shadow-inner">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full -scale-x-100 object-cover"
                    />
                    {!cameraActive && !cameraError && (
                      <Loader2 className="absolute h-6 w-6 animate-spin text-white" />
                    )}
                  </div>
                  {cameraError ? (
                    <p className="rounded-xl bg-red-50 px-3 py-2 text-center text-[11px] font-medium text-red-700">
                      {cameraError}
                    </p>
                  ) : (
                    <button
                      type="button"
                      disabled={!cameraActive}
                      onClick={handleCaptureSelfie}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-black px-5 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Capture face selfie
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {mode === 'upload' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              {capturedPreview ? (
                <div className="flex flex-col items-center gap-3">
                  <div className="h-36 w-36 overflow-hidden rounded-full border-4 border-slate-100 shadow-md">
                    <img
                      src={capturedPreview}
                      alt="Uploaded selfie preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <ImageUp className="h-3.5 w-3.5" />
                    Choose another photo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center transition hover:border-black hover:bg-slate-100/70"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black text-white">
                    <ImageUp className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    Upload face selfie or photo
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Tap to choose an image from your device
                  </span>
                </button>
              )}
            </div>
          )}

          {mode === 'avatars' && (
            <>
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
                          setCapturedPreview('');
                        }}
                        className={`relative aspect-square overflow-hidden rounded-2xl border-2 transition ${
                          active ? 'scale-105 border-black ring-2 ring-black/20' : 'border-slate-200 hover:border-slate-400'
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
                      setCapturedPreview('');
                    }}
                    placeholder="https://example.com/photo.jpg"
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            Use this photo
          </button>
        </div>
      </div>
    </div>
  );
}
