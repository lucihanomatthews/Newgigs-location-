import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Maximize2,
  Pencil,
  Phone,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { NearbyGigItem } from './NearbyGigsSheet';
import { ToolsWallpaper } from './ToolsWallpaper';
import { FullScreenImageModal } from './FullScreenImageModal';

interface GigDetailFullScreenProps {
  gig: NearbyGigItem;
  ownerData?: Record<string, any>;
  isApplied: boolean;
  isRejected?: boolean;
  canManage: boolean;
  onClose: () => void;
  onViewOnMap: (gig: NearbyGigItem) => Promise<void> | void;
  onViewBusinessProfile?: () => void;
  onApply: (gig: NearbyGigItem, note: string) => Promise<void>;
  onUnapply?: (gig: NearbyGigItem) => Promise<void>;
  onEdit?: (gig: NearbyGigItem) => void;
  onDelete?: (gigId: string) => Promise<void> | void;
  onPlaySound?: () => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'G').slice(0, 2).toUpperCase();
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

function formatPostedDate(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function GigDetailFullScreen({
  gig,
  ownerData,
  isApplied,
  isRejected = false,
  canManage,
  onClose,
  onViewOnMap,
  onViewBusinessProfile,
  onApply,
  onUnapply,
  onEdit,
  onDelete,
  onPlaySound,
}: GigDetailFullScreenProps) {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [locatingMap, setLocatingMap] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [fullScreenMedia, setFullScreenMedia] = useState<'backcover' | 'logo' | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
    setNote('');
    setConfirmDelete(false);
    setFullScreenMedia(null);
    setFeedback(null);
  }, [gig.id, gig.ownerPhotoURL]);

  const biz = ownerData?.businessProfile && typeof ownerData.businessProfile === 'object'
    ? ownerData.businessProfile
    : null;
  const seeker = ownerData?.seekerProfile && typeof ownerData.seekerProfile === 'object'
    ? ownerData.seekerProfile
    : null;

  const backcoverURL =
    typeof biz?.backcoverURL === 'string' && biz.backcoverURL.trim()
      ? biz.backcoverURL.trim()
      : '';
  const contactPhone =
    (typeof biz?.phone === 'string' && biz.phone.trim()) ||
    (typeof seeker?.phone === 'string' && seeker.phone.trim()) ||
    '';
  const contactEmail =
    (typeof biz?.email === 'string' && biz.email.trim()) ||
    (typeof seeker?.email === 'string' && seeker.email.trim()) ||
    (typeof ownerData?.email === 'string' && ownerData.email.trim()) ||
    '';
  const contactWebsite =
    typeof biz?.website === 'string' && biz.website.trim() ? biz.website.trim() : '';
  const contactAddress =
    (typeof biz?.address === 'string' && biz.address.trim()) ||
    (typeof seeker?.city === 'string' && seeker.city.trim()) ||
    '';
  const socialLinks: Array<{ id?: string; platform?: string; url: string }> = Array.isArray(
    biz?.socialLinks
  )
    ? biz.socialLinks.filter((l: any) => l?.url && String(l.url).trim())
    : Array.isArray(seeker?.socialLinks)
      ? seeker.socialLinks.filter((l: any) => l?.url && String(l.url).trim())
      : [];

  const postedLabel = formatPostedDate(gig.createdAt);
  const hasCoords =
    typeof gig.lat === 'number' &&
    typeof gig.lng === 'number' &&
    Number.isFinite(gig.lat) &&
    Number.isFinite(gig.lng) &&
    (gig.lat !== 0 || gig.lng !== 0);

  const handleApply = async () => {
    onPlaySound?.();
    setSubmitting(true);
    setFeedback(null);
    try {
      await onApply(gig, note.trim());
      setNote('');
      setFeedback({ type: 'ok', text: 'Application sent to the gig owner.' });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Could not submit application right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnapply = async () => {
    if (!onUnapply) return;
    onPlaySound?.();
    setSubmitting(true);
    setFeedback(null);
    try {
      await onUnapply(gig);
      setFeedback({ type: 'ok', text: 'Unapplied from this gig.' });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Could not unapply right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleMapClick = async () => {
    onPlaySound?.();
    setLocatingMap(true);
    try {
      await onViewOnMap(gig);
    } finally {
      setLocatingMap(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Gig details: ${gig.title}`}
      className="fixed inset-0 z-[65] flex flex-col bg-white text-slate-900"
    >
      {/* Top Bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white px-4 py-3">
        <button
          type="button"
          onClick={() => {
            onPlaySound?.();
            onClose();
          }}
          aria-label="Back"
          className="inline-flex h-8 items-center gap-1 rounded-full bg-slate-100 pr-3 pl-2 text-xs font-semibold text-slate-900 transition hover:bg-slate-200"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </button>

        <span className="truncate font-display text-xs font-bold tracking-tight text-slate-700">
          Gig Post Details
        </span>

        <button
          type="button"
          onClick={() => {
            onPlaySound?.();
            onClose();
          }}
          aria-label="Close gig details"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-black transition hover:bg-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto pb-8">
        {/* Top Banner (tap to view business backcover in full screen) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            onPlaySound?.();
            setFullScreenMedia('backcover');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onPlaySound?.();
              setFullScreenMedia('backcover');
            }
          }}
          aria-label="View business backcover in full screen"
          title="Tap to view backcover in full screen"
          className="group relative h-40 w-full cursor-pointer overflow-hidden bg-slate-900 sm:h-48"
        >
          {backcoverURL ? (
            <img
              src={backcoverURL}
              alt={`${gig.ownerName} cover`}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <ToolsWallpaper />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/15" />

          <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md transition group-hover:bg-black/80">
            <Maximize2 className="h-3 w-3" />
            Full screen
          </span>

          <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[11px] font-bold text-slate-900 shadow-sm">
              <Briefcase className="h-3.5 w-3.5 text-emerald-600" />
              {gig.category}
            </span>
            {gig.priceLabel && (
              <span className="rounded-full bg-emerald-500 px-3.5 py-1 text-xs font-extrabold text-white shadow-md tabular-nums">
                {gig.priceLabel}
              </span>
            )}
          </div>
        </div>

        {/* Main Content */}
        <div className="mx-auto w-full max-w-2xl space-y-5 px-5 pt-5">
          {/* Title & Meta */}
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
              {gig.title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
              {postedLabel && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Posted {postedLabel}
                </span>
              )}
              {gig.distanceKm !== undefined && (
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <MapPin className="h-3.5 w-3.5" />
                  {gig.distanceKm < 1
                    ? `${Math.round(gig.distanceKm * 1000)} m away`
                    : `${gig.distanceKm.toFixed(1)} km away`}
                </span>
              )}
            </div>
          </div>

          {/* Location Card with View on Map */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="flex min-w-0 flex-1 items-start gap-2.5">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <MapPin className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  Gig Location
                </p>
                <p className="text-xs font-semibold text-slate-900">
                  {gig.locationLabel || 'Pinned exact map location'}
                </p>
                {hasCoords && (
                  <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                    {gig.lat!.toFixed(5)}, {gig.lng!.toFixed(5)}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              disabled={locatingMap}
              onClick={() => void handleMapClick()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-black px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:opacity-60"
            >
              {locatingMap ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MapPin className="h-3.5 w-3.5" />
              )}
              View on map
            </button>
          </div>

          {/* Full Description */}
          <div className="space-y-1.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Gig Description
            </p>
            {gig.description ? (
              <p className="text-sm leading-relaxed whitespace-pre-line text-slate-700">
                {gig.description}
              </p>
            ) : (
              <p className="text-xs italic text-slate-400">
                No additional description provided by the poster.
              </p>
            )}
          </div>

          {/* Posted By / Business Details */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Posted By
              </p>
              {onViewBusinessProfile && (
                <button
                  type="button"
                  onClick={() => {
                    onPlaySound?.();
                    onViewBusinessProfile();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-2xs transition hover:border-black hover:bg-slate-50 cursor-pointer"
                >
                  <Building2 className="h-3 w-3" />
                  View business profile
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onPlaySound?.();
                  setFullScreenMedia('logo');
                }}
                title="Tap to view business profile picture logo in full screen"
                aria-label="View business profile picture logo in full screen"
                className="group relative flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-900 text-white shadow-sm transition hover:ring-2 hover:ring-black"
              >
                {gig.ownerPhotoURL && !avatarFailed ? (
                  <img
                    src={gig.ownerPhotoURL}
                    alt={gig.ownerName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-bold">{getInitials(gig.ownerName)}</span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                  <Maximize2 className="h-3.5 w-3.5 text-white" />
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{gig.ownerName}</p>
                <p className="truncate text-xs text-slate-500">
                  {biz ? 'Business Account' : 'Gig Poster'}
                  {biz?.workTrade ? ` · ${biz.workTrade}` : ''}
                </p>
              </div>
            </div>

            {(contactPhone || contactEmail || contactWebsite || contactAddress) && (
              <div className="space-y-1.5 border-t border-slate-200/80 pt-3">
                {contactPhone && (
                  <p className="flex items-center gap-2 text-xs text-slate-800">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-black" />
                    <span>{contactPhone}</span>
                  </p>
                )}
                {contactEmail && (
                  <p className="flex items-center gap-2 text-xs text-slate-800">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-black" />
                    <span className="truncate">{contactEmail}</span>
                  </p>
                )}
                {contactWebsite && (
                  <div className="flex items-center gap-2 text-xs text-slate-800">
                    <Globe className="h-3.5 w-3.5 shrink-0 text-black" />
                    {sanitizeHref(contactWebsite) ? (
                      <a
                        href={sanitizeHref(contactWebsite)!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-w-0 items-center gap-1 truncate font-medium text-emerald-700 hover:underline"
                      >
                        <span className="truncate">{contactWebsite}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="truncate">{contactWebsite}</span>
                    )}
                  </div>
                )}
                {contactAddress && (
                  <p className="flex items-center gap-2 text-xs text-slate-800">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                    <span>{contactAddress}</span>
                  </p>
                )}
              </div>
            )}

            {socialLinks.length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-slate-200/80 pt-2.5">
                {socialLinks.map((link, i) => {
                  const href = sanitizeHref(String(link.url || ''));
                  const label = link.platform?.trim() || 'Link';
                  if (!href) return null;
                  return (
                    <a
                      key={link.id || `${label}_${i}`}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:border-emerald-300 hover:underline"
                    >
                      {label}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {feedback && (
            <p
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Action Bar */}
      <footer className="shrink-0 border-t border-slate-200 bg-white px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <div className="mx-auto w-full max-w-2xl">
          {canManage ? (
            <div className="flex items-center gap-2.5">
              {onEdit && (
                <button
                  type="button"
                  onClick={() => {
                    onPlaySound?.();
                    onEdit(gig);
                  }}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit gig post
                </button>
              )}
              {onDelete &&
                (confirmDelete ? (
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={async () => {
                      onPlaySound?.();
                      setDeleting(true);
                      try {
                        await onDelete(gig.id);
                        onClose();
                      } finally {
                        setDeleting(false);
                      }
                    }}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    {deleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    Confirm delete
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onPlaySound?.();
                      setConfirmDelete(true);
                    }}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete post
                  </button>
                ))}
            </div>
          ) : isApplied ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleUnapply()}
              title="Click to unapply from this gig"
              className="group flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white transition hover:bg-red-600 disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 group-hover:hidden" />
              )}
              <span className="group-hover:hidden">Applied (tap to unapply)</span>
              <span className="hidden group-hover:inline">Unapply</span>
            </button>
          ) : (
            <div className="space-y-2">
              {isRejected && (
                <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                  Your previous request was rejected. You can apply again.
                </p>
              )}
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional short note for the gig owner..."
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleApply()}
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {isRejected ? 'Apply again' : 'Apply for this gig'}
              </button>
            </div>
          )}
        </div>
      </footer>

      {fullScreenMedia && (
        <FullScreenImageModal
          title={(typeof biz?.businessName === 'string' && biz.businessName.trim()) || gig.ownerName}
          subtitle={biz?.workTrade || gig.category}
          primary={{
            label: 'Backcover',
            imageUrl: backcoverURL || undefined,
            fallbackKind: 'backcover',
          }}
          secondary={{
            label: 'Profile Logo',
            imageUrl:
              (typeof biz?.logoURL === 'string' && biz.logoURL.trim()) ||
              gig.ownerPhotoURL ||
              undefined,
            fallbackText: getInitials(gig.ownerName),
            fallbackKind: 'logo',
          }}
          initialActive={fullScreenMedia === 'logo' ? 'secondary' : 'primary'}
          onClose={() => setFullScreenMedia(null)}
          onPlaySound={onPlaySound}
        />
      )}
    </div>
  );
}
