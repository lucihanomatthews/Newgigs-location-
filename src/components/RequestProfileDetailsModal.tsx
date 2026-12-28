import React from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  ExternalLink,
  ListPlus,
  Loader2,
  Mail,
  MapPin,
  Phone,
  User,
  Video,
  X,
} from 'lucide-react';
import type { SeekerExperience, SeekerReference, SeekerSocialLink } from './SeekerProfileCard';

export interface RequestProfileDetails {
  requestId: string;
  clientId: string;
  clientName: string;
  clientPhotoURL?: string;
  phone?: string;
  email?: string;
  city?: string;
  trade?: string;
  serviceTitle?: string;
  note?: string;
  experiences?: SeekerExperience[];
  references?: SeekerReference[];
  socialLinks?: SeekerSocialLink[];
  status?: string;
}

interface RequestProfileDetailsModalProps {
  details: RequestProfileDetails;
  canVideoCall?: boolean;
  isProcessing?: boolean;
  onVideoCall?: () => void;
  onShortlist?: () => Promise<void> | void;
  onAccept?: () => Promise<void> | void;
  onHire?: () => Promise<void> | void;
  onDecline?: () => Promise<void> | void;
  onClose: () => void;
  onPlaySound?: () => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'A').slice(0, 2).toUpperCase();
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

export function RequestProfileDetailsModal({
  details,
  canVideoCall = false,
  isProcessing = false,
  onVideoCall,
  onShortlist,
  onAccept,
  onHire,
  onDecline,
  onClose,
  onPlaySound,
}: RequestProfileDetailsModalProps) {
  const statusLower = String(details.status || 'pending').toLowerCase();
  const validExperiences = Array.isArray(details.experiences)
    ? details.experiences.filter((e) => e.role || e.details)
    : [];
  const validReferences = Array.isArray(details.references)
    ? details.references.filter((r) => r.name && r.contact)
    : [];
  const validSocial = Array.isArray(details.socialLinks)
    ? details.socialLinks.filter((s) => s.url)
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Applicant profile: ${details.clientName}`}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Centered Modal Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900">
              Applicant Profile Details
            </h2>
            <p className="text-[11px] text-slate-500">
              Review profile information before accepting request
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              onClose();
            }}
            aria-label="Close profile details"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Header Card: Avatar, Name & Trade */}
          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-slate-900 text-white shadow-sm">
              {details.clientPhotoURL ? (
                <img
                  src={details.clientPhotoURL}
                  alt={details.clientName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-base font-bold">{getInitials(details.clientName)}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-display text-base font-bold text-slate-900">
                {details.clientName}
              </h3>
              {details.trade && (
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Briefcase className="h-3 w-3" />
                  {details.trade}
                </p>
              )}
              {details.serviceTitle && (
                <p className="truncate text-[11px] text-slate-500">
                  Applying for: <strong>{details.serviceTitle}</strong>
                </p>
              )}
            </div>
          </div>

          {/* Applicant Note */}
          {details.note && (
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-xs text-slate-800">
              <p className="text-[10px] font-bold tracking-wider text-emerald-800 uppercase">
                Applicant Note
              </p>
              <p className="mt-1 leading-relaxed text-slate-700">{details.note}</p>
            </div>
          )}

          {/* Contact Details */}
          {(details.phone || details.email || details.city) && (
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Contact Information
              </p>
              {details.phone && (
                <p className="flex items-center gap-2 text-xs text-slate-800">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span>{details.phone}</span>
                </p>
              )}
              {details.email && (
                <p className="flex items-center gap-2 text-xs text-slate-800">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span className="truncate">{details.email}</span>
                </p>
              )}
              {details.city && (
                <p className="flex items-center gap-2 text-xs text-slate-800">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span>{details.city}</span>
                </p>
              )}
            </div>
          )}

          {/* Work Trade Experiences */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Work Experience ({validExperiences.length})
            </p>
            {validExperiences.length === 0 ? (
              <p className="text-[11px] italic text-slate-400">No previous experience listed.</p>
            ) : (
              <div className="space-y-2">
                {validExperiences.map((exp, idx) => (
                  <div key={exp.id || idx} className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{exp.role}</p>
                      {exp.duration && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {exp.duration}
                        </span>
                      )}
                    </div>
                    {exp.details && (
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                        {exp.details}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* References */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              References ({validReferences.length})
            </p>
            {validReferences.length === 0 ? (
              <p className="text-[11px] italic text-slate-400">No references listed.</p>
            ) : (
              <div className="space-y-2">
                {validReferences.map((ref, idx) => (
                  <div key={ref.id || idx} className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{ref.name}</p>
                      {ref.relationship && (
                        <span className="text-[10px] text-slate-500">{ref.relationship}</span>
                      )}
                    </div>
                    {ref.contact && (
                      <p className="mt-0.5 text-[11px] font-medium text-slate-700">{ref.contact}</p>
                    )}
                    {ref.note && (
                      <p className="mt-1 text-[10px] text-slate-500 italic">{ref.note}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Social Links */}
          {validSocial.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                Social Links
              </p>
              <div className="flex flex-wrap gap-1.5">
                {validSocial.map((link, idx) => {
                  const href = sanitizeHref(link.url);
                  return (
                    <a
                      key={link.id || idx}
                      href={href || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-slate-50 hover:underline"
                    >
                      <span>{link.platform || 'Link'}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons in Footer */}
        <div className="shrink-0 space-y-2 border-t border-slate-100 bg-white p-4">
          {/* Business Video Call Interview Button (available before & after accepting) */}
          {canVideoCall && onVideoCall && (
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                onVideoCall();
              }}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xs font-bold text-white shadow-sm transition hover:bg-black active:scale-[0.99]"
            >
              <Video className="h-4 w-4 text-emerald-400" />
              <span>Video Call</span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-semibold text-emerald-300">
                Two-Way Video
              </span>
            </button>
          )}

          {/* Add to List / Accept / Hire / Reject Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {onShortlist && statusLower !== 'shortlisted' && statusLower !== 'hired' && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={async () => {
                  onPlaySound?.();
                  await onShortlist();
                }}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
              >
                <ListPlus className="h-4 w-4" />
                Add to List
              </button>
            )}
            {onAccept && statusLower !== 'accepted' && statusLower !== 'hired' && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={async () => {
                  onPlaySound?.();
                  await onAccept();
                }}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {isProcessing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Accept
              </button>
            )}
            {onHire && statusLower !== 'hired' && (statusLower === 'shortlisted' || statusLower === 'accepted') && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={async () => {
                  onPlaySound?.();
                  await onHire();
                }}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                Hire Now
              </button>
            )}
            {onDecline && statusLower !== 'hired' && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={async () => {
                  onPlaySound?.();
                  await onDecline();
                }}
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-red-50 hover:border-red-200 hover:text-red-700 disabled:opacity-60"
              >
                <X className="h-4 w-4" />
                Reject
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
