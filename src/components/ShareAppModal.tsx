import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Send,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';

interface ShareAppModalProps {
  open: boolean;
  onClose: () => void;
}

export function getCasuallyJoinUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' &&
    typeof (import.meta as any).env?.VITE_APP_URL === 'string'
      ? (import.meta as any).env.VITE_APP_URL.trim()
      : '';
  const origin =
    configured ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '');
  const cleanBase = origin.replace(/\/+$/, '');
  return cleanBase ? `${cleanBase}/?join=1` : '/?join=1';
}

export function ShareAppModal({ open, onClose }: ShareAppModalProps) {
  const [copiedMode, setCopiedMode] = useState<'link' | 'caption' | null>(null);
  const [nativeShareError, setNativeShareError] = useState<string | null>(null);

  const joinUrl = getCasuallyJoinUrl();
  const shareTitle = 'Join me on Casually';
  const shareDescription =
    'Find local GiGs, permanent vacancies, job seekers, skilled services, and businesses near you. Join Casually using this exact link:';
  const shareFullText = `${shareDescription} ${joinUrl}`;

  const encodedUrl = encodeURIComponent(joinUrl);
  const encodedTitle = encodeURIComponent(shareTitle);
  const encodedDescription = encodeURIComponent(shareDescription);
  const encodedFullText = encodeURIComponent(shareFullText);

  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    if (!open) return;
    setCopiedMode(null);
    setNativeShareError(null);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const copyToClipboard = async (text: string, mode: 'link' | 'caption') => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', 'true');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedMode(mode);
      window.setTimeout(() => {
        setCopiedMode((prev) => (prev === mode ? null : prev));
      }, 2500);
    } catch {
      setNativeShareError('Could not copy automatically. Select the link above to copy.');
    }
  };

  const handleNativeShare = async () => {
    if (!supportsNativeShare) return;
    setNativeShareError(null);
    try {
      await navigator.share({
        title: shareTitle,
        text: shareDescription,
        url: joinUrl,
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setNativeShareError('Choose a social platform below or copy the join link.');
      }
    }
  };

  if (!open) return null;

  const socialPlatforms: Array<{
    id: string;
    name: string;
    href: string;
    bgClass: string;
    badgeText: string;
    isExternal: boolean;
  }> = [
    {
      id: 'whatsapp',
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodedFullText}`,
      bgClass: 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100',
      badgeText: 'WA',
      isExternal: true,
    },
    {
      id: 'facebook',
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedDescription}`,
      bgClass: 'border-blue-200 bg-blue-50 text-blue-900 hover:bg-blue-100',
      badgeText: 'FB',
      isExternal: true,
    },
    {
      id: 'x',
      name: 'X (Twitter)',
      href: `https://twitter.com/intent/tweet?text=${encodedDescription}&url=${encodedUrl}`,
      bgClass: 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200',
      badgeText: 'X',
      isExternal: true,
    },
    {
      id: 'linkedin',
      name: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      bgClass: 'border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100',
      badgeText: 'in',
      isExternal: true,
    },
    {
      id: 'telegram',
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedDescription}`,
      bgClass: 'border-cyan-200 bg-cyan-50 text-cyan-900 hover:bg-cyan-100',
      badgeText: 'TG',
      isExternal: true,
    },
    {
      id: 'reddit',
      name: 'Reddit',
      href: `https://www.reddit.com/submit?url=${encodedUrl}&title=${encodedTitle}`,
      bgClass: 'border-orange-200 bg-orange-50 text-orange-900 hover:bg-orange-100',
      badgeText: 'RD',
      isExternal: true,
    },
    {
      id: 'pinterest',
      name: 'Pinterest',
      href: `https://pinterest.com/pin/create/button/?url=${encodedUrl}&description=${encodedDescription}`,
      bgClass: 'border-rose-200 bg-rose-50 text-rose-900 hover:bg-rose-100',
      badgeText: 'PI',
      isExternal: true,
    },
    {
      id: 'sms',
      name: 'SMS / Text',
      href: `sms:?&body=${encodedFullText}`,
      bgClass: 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100',
      badgeText: 'SMS',
      isExternal: false,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
      >
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <Share2 className="h-5 w-5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-[0.14em] text-emerald-300/90 uppercase">
                  Invite Friends, Workers &amp; Businesses
                </p>
                <h2
                  id="share-modal-title"
                  className="font-display mt-0.5 text-base font-bold leading-snug text-white"
                >
                  Share Casually
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-300">
                  Anyone opening this exact link goes straight to join Casually.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share dialog"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 text-xs text-slate-700">
          {/* Exact join link box */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              Exact Join Link
            </p>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={joinUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Exact join link"
                className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-800 outline-none select-all"
              />
              <button
                type="button"
                onClick={() => void copyToClipboard(joinUrl, 'link')}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold transition ${
                  copiedMode === 'link'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {copiedMode === 'link' ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy link</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Native device share sheet (covers all installed social apps) */}
          {supportsNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
            >
              <Smartphone className="h-4 w-4" strokeWidth={2.2} />
              <span>Share to all apps on this device</span>
            </button>
          )}

          {nativeShareError && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
              {nativeShareError}
            </p>
          )}

          {/* Direct social media platform links */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              Share to Social Media Platforms
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {socialPlatforms.map((platform) => (
                <a
                  key={platform.id}
                  href={platform.href}
                  target={platform.isExternal ? '_blank' : undefined}
                  rel={platform.isExternal ? 'noopener noreferrer' : undefined}
                  className={`flex min-h-[40px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${platform.bgClass}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/90 text-[10px] font-extrabold shadow-2xs">
                      {platform.badgeText}
                    </span>
                    <span className="truncate">{platform.name}</span>
                  </span>
                  {platform.id === 'sms' ? (
                    <MessageCircle className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-70" />
                  )}
                </a>
              ))}
              <a
                href={`mailto:?subject=${encodedTitle}&body=${encodedFullText}`}
                className="flex min-h-[40px] items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-900 transition hover:bg-indigo-100"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/90 text-indigo-700 shadow-2xs">
                    <Mail className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">Email</span>
                </span>
                <Send className="h-3.5 w-3.5 shrink-0 opacity-70" />
              </a>
              <button
                type="button"
                onClick={() => void copyToClipboard(shareFullText, 'caption')}
                className={`flex min-h-[40px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                  copiedMode === 'caption'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-900 hover:bg-fuchsia-100'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/90 text-[10px] font-extrabold text-fuchsia-700 shadow-2xs">
                    IG
                  </span>
                  <span className="truncate">
                    {copiedMode === 'caption' ? 'Copied post!' : 'Instagram / TikTok'}
                  </span>
                </span>
                {copiedMode === 'caption' ? (
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0 opacity-70" />
                )}
              </button>
            </div>
            <p className="mt-2.5 text-[10px] leading-snug text-slate-500">
              Tap Instagram / TikTok to copy the full invite post and exact join link for stories,
              bios, or reels.
            </p>
          </div>
        </div>

        <div className="border-t border-slate-200 bg-white px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[40px] w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
