import React, { useState } from 'react';
import {
  Briefcase,
  Building2,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Maximize2,
  Phone,
  X,
} from 'lucide-react';
import type { BusinessProfileData } from './BusinessProfileCard';
import { FullScreenImageModal } from './FullScreenImageModal';
import { ToolsWallpaper } from './ToolsWallpaper';

interface BusinessProfileViewModalProps {
  ownerName: string;
  ownerPhotoURL?: string;
  businessProfile?: Partial<BusinessProfileData> | null;
  fallbackEmail?: string;
  onClose: () => void;
  onPlaySound?: () => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'B').slice(0, 2).toUpperCase();
}

function sanitizeHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

export function BusinessProfileViewModal({
  ownerName,
  ownerPhotoURL,
  businessProfile,
  fallbackEmail,
  onClose,
  onPlaySound,
}: BusinessProfileViewModalProps) {
  const [fullScreenTarget, setFullScreenTarget] = useState<'backcover' | 'logo' | null>(null);

  const businessName =
    (typeof businessProfile?.businessName === 'string' && businessProfile.businessName.trim()) ||
    ownerName ||
    'Business Profile';
  const backcoverURL =
    typeof businessProfile?.backcoverURL === 'string' && businessProfile.backcoverURL.trim()
      ? businessProfile.backcoverURL.trim()
      : '';
  const logoURL =
    (typeof businessProfile?.logoURL === 'string' && businessProfile.logoURL.trim()) ||
    (typeof ownerPhotoURL === 'string' && ownerPhotoURL.trim()) ||
    '';
  const workTrade =
    typeof businessProfile?.workTrade === 'string' ? businessProfile.workTrade.trim() : '';
  const phone =
    typeof businessProfile?.phone === 'string' ? businessProfile.phone.trim() : '';
  const email =
    (typeof businessProfile?.email === 'string' && businessProfile.email.trim()) ||
    (typeof fallbackEmail === 'string' && fallbackEmail.trim()) ||
    '';
  const website =
    typeof businessProfile?.website === 'string' ? businessProfile.website.trim() : '';
  const address =
    typeof businessProfile?.address === 'string' ? businessProfile.address.trim() : '';
  const socialLinks = Array.isArray(businessProfile?.socialLinks)
    ? businessProfile!.socialLinks.filter((l) => l && typeof l.url === 'string' && l.url.trim())
    : [];

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Business profile: ${businessName}`}
        onClick={() => {
          onPlaySound?.();
          onClose();
        }}
        className="fixed inset-0 z-[88] flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
        >
          {/* Read-only Header (NO edit buttons for users) */}
          <header className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-slate-900" />
              <h2 className="font-display text-sm font-bold text-slate-900">Business Profile</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                onClose();
              }}
              aria-label="Close business profile"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-800 transition hover:bg-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          {/* Scrollable Business Profile Information, Backcover, and Profile Picture Logo */}
          <div className="flex-1 overflow-y-auto pb-6">
            {/* Clickable Backcover (opens full screen) */}
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setFullScreenTarget('backcover');
              }}
              title="Tap to view backcover in full screen"
              aria-label="View business backcover in full screen"
              className="group relative block h-44 w-full overflow-hidden bg-slate-900 text-left cursor-pointer"
            >
              {backcoverURL ? (
                <img
                  src={backcoverURL}
                  alt={`${businessName} backcover`}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                />
              ) : (
                <ToolsWallpaper />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
              <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md transition group-hover:bg-black/80">
                <Maximize2 className="h-3 w-3" />
                Full screen
              </span>
            </button>

            <div className="relative mx-auto w-full space-y-4 px-5">
              {/* Overlapping Clickable Business Profile Picture Logo (opens full screen) */}
              <div className="-mt-10 flex items-end gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    onPlaySound?.();
                    setFullScreenTarget('logo');
                  }}
                  title="Tap to view business logo in full screen"
                  aria-label="View business logo in full screen"
                  className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-4 border-white bg-slate-900 text-white shadow-lg transition hover:ring-2 hover:ring-black"
                >
                  {logoURL ? (
                    <img
                      src={logoURL}
                      alt={businessName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xl font-bold">{getInitials(businessName)}</span>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                    <Maximize2 className="h-4 w-4 text-white" />
                  </span>
                </button>
                <div className="min-w-0 flex-1 pt-10">
                  <h3 className="truncate font-display text-base font-bold text-slate-900">
                    {businessName}
                  </h3>
                  {workTrade && (
                    <p className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800">
                      <Briefcase className="h-3 w-3 text-black" />
                      {workTrade}
                    </p>
                  )}
                </div>
              </div>

              {/* Business Contact Information */}
              <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Business Information
                </p>
                {phone || email || website || address ? (
                  <>
                    {phone && (
                      <p className="flex items-center gap-2 text-xs text-slate-800">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-black" />
                        <span>{phone}</span>
                      </p>
                    )}
                    {email && (
                      <p className="flex items-center gap-2 text-xs text-slate-800">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-black" />
                        <span className="truncate">{email}</span>
                      </p>
                    )}
                    {website && (
                      <div className="flex items-center gap-2 text-xs text-slate-800">
                        <Globe className="h-3.5 w-3.5 shrink-0 text-black" />
                        {sanitizeHref(website) ? (
                          <a
                            href={sanitizeHref(website)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-w-0 items-center gap-1 truncate font-medium text-emerald-700 hover:underline"
                          >
                            <span className="truncate">{website}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="truncate">{website}</span>
                        )}
                      </div>
                    )}
                    {address && (
                      <p className="flex items-center gap-2 text-xs text-slate-800">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                        <span>{address}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-xs italic text-slate-400">
                    No additional business contact details provided yet.
                  </p>
                )}
              </div>

              {/* Business Social Media Links */}
              {socialLinks.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                    Social Media Links
                  </p>
                  <div className="space-y-1">
                    {socialLinks.map((link, idx) => {
                      const safeUrl = sanitizeHref(link.url);
                      return (
                        <div
                          key={link.id || `${link.platform}_${idx}`}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-semibold text-slate-700">
                            {link.platform || 'Link'}
                          </span>
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex max-w-[220px] items-center gap-1 truncate text-emerald-700 hover:underline"
                            >
                              <span className="truncate">{link.url}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="truncate text-slate-600">{link.url}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {fullScreenTarget && (
        <FullScreenImageModal
          title={businessName}
          subtitle={workTrade || 'Business Profile'}
          primary={{
            label: 'Backcover',
            imageUrl: backcoverURL || undefined,
            fallbackKind: 'backcover',
          }}
          secondary={{
            label: 'Profile Logo',
            imageUrl: logoURL || undefined,
            fallbackText: getInitials(businessName),
            fallbackKind: 'logo',
          }}
          initialActive={fullScreenTarget === 'logo' ? 'secondary' : 'primary'}
          onClose={() => setFullScreenTarget(null)}
          onPlaySound={onPlaySound}
        />
      )}
    </>
  );
}
