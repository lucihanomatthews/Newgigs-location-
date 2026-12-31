import React, { useState } from 'react';
import {
  Briefcase,
  Check,
  Clock,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
  User,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type { GigApplicationRequest } from './GigRequestPopup';
import type { UserRatingsMap } from '../hooks/useUserRatings';
import { ProtectedImage } from './ProtectedImage';
import {
  maskSensitivePrivateText,
  normalizeSafeWebsiteHref,
} from '../lib/privacyAndSafety';

interface ApplicantProfileModalProps {
  inspectingRequest: GigApplicationRequest | null;
  applicantSeekerListing: any | null;
  applicantServiceListing: any | null;
  loadingApplicantProfile: boolean;
  decisionBusyId: string | null;
  onClose: () => void;
  onApprove: (req: GigApplicationRequest) => void;
  onReject: (req: GigApplicationRequest) => void;
  userRatings?: UserRatingsMap;
}

export function ApplicantProfileModal({
  inspectingRequest,
  applicantSeekerListing,
  applicantServiceListing,
  loadingApplicantProfile,
  decisionBusyId,
  onClose,
  onApprove,
  onReject,
  userRatings = {},
}: ApplicantProfileModalProps) {
  const [activeTab, setActiveTab] = useState<'seeker' | 'service'>('seeker');

  if (!inspectingRequest) return null;

  const buyerId = inspectingRequest.buyerId;
  const ratingInfo = buyerId ? userRatings[buyerId] : null;

  const hasSeeker = Boolean(applicantSeekerListing);
  const hasService = Boolean(applicantServiceListing);

  const displayTab =
    activeTab === 'seeker' && !hasSeeker && hasService
      ? 'service'
      : activeTab === 'service' && !hasService && hasSeeker
        ? 'seeker'
        : activeTab;

  const isPending = inspectingRequest.status === 'pending';
  const isBusy = decisionBusyId === inspectingRequest.id;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="applicant-profile-title"
      onClick={onClose}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <User className="h-6 w-6" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold tracking-wider text-emerald-300/90 uppercase">
                    Applicant Information
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      inspectingRequest.status === 'approved'
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30'
                        : inspectingRequest.status === 'rejected'
                          ? 'bg-red-500/20 text-red-300 ring-1 ring-red-400/30'
                          : 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30'
                    }`}
                  >
                    {inspectingRequest.status === 'approved'
                      ? 'Approved'
                      : inspectingRequest.status === 'rejected'
                        ? 'Rejected'
                        : 'Pending Review'}
                  </span>
                </div>
                <h2
                  id="applicant-profile-title"
                  className="font-display mt-0.5 truncate text-base font-bold leading-snug text-white"
                >
                  {inspectingRequest.applicantName || 'Applicant'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-300">
                  Applied for GiG:{' '}
                  <span className="font-semibold text-emerald-200">
                    {inspectingRequest.gigTitle}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Star Rating Bar */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2 backdrop-blur-xs">
            <span className="text-xs font-semibold text-slate-200">Community Rating:</span>
            {ratingInfo ? (
              <div className="flex items-center gap-1.5">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`h-3.5 w-3.5 ${
                        star <= Math.round(ratingInfo.avg)
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-500'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-bold text-amber-300 tabular-nums">
                  {ratingInfo.avg.toFixed(1)}
                </span>
                <span className="text-xs text-slate-300">
                  ({ratingInfo.count} {ratingInfo.count === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            ) : (
              <span className="flex items-center gap-1 text-xs text-slate-300">
                <Star className="h-3 w-3 text-slate-400" />
                <span>New provider (No completed gig ratings yet)</span>
              </span>
            )}
          </div>
        </div>

        {/* Tab Switcher if applicant has both Seeker & Service listings */}
        {hasSeeker && hasService && (
          <div className="flex border-b border-slate-200 bg-slate-100/80 px-4 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('seeker')}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
                displayTab === 'seeker'
                  ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Seeker Listing</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('service')}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
                displayTab === 'service'
                  ? 'border-emerald-600 text-emerald-800 bg-white rounded-t-lg'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Hire Service Listing</span>
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 text-xs text-slate-700">
          {/* Application Note & Contact */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5">
            <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Application Details &amp; Contact
            </p>
            {inspectingRequest.message && (
              <div className="rounded-lg bg-emerald-50/70 p-3 text-xs text-emerald-950 border border-emerald-100">
                <p className="font-semibold text-emerald-900 mb-0.5">Applicant Note:</p>
                <p className="whitespace-pre-line leading-relaxed">
                  {inspectingRequest.message}
                </p>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {inspectingRequest.applicantPhone && (
                <a
                  href={`tel:${inspectingRequest.applicantPhone.replace(/[^\d+]/g, '')}`}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2 text-xs text-slate-800 hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-200 transition"
                >
                  <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">{inspectingRequest.applicantPhone}</span>
                </a>
              )}
              {inspectingRequest.applicantEmail && (
                <a
                  href={`mailto:${inspectingRequest.applicantEmail}`}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2 text-xs text-slate-800 hover:bg-emerald-50 hover:text-emerald-900 hover:border-emerald-200 transition"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">{inspectingRequest.applicantEmail}</span>
                </a>
              )}
            </div>
          </div>

          {/* Loading Indicator */}
          {loadingApplicantProfile && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-xs text-slate-500 shadow-2xs">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
              <span>Fetching full profile and listing details...</span>
            </div>
          )}

          {/* Seeker Listing Info */}
          {!loadingApplicantProfile && displayTab === 'seeker' && (
            applicantSeekerListing ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                <div className="flex items-start gap-3">
                  {applicantSeekerListing.logoUrl && !applicantSeekerListing.photoPrivate ? (
                    <ProtectedImage
                      src={applicantSeekerListing.logoUrl}
                      alt={applicantSeekerListing.title}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 font-bold text-sm">
                      <User className="h-7 w-7" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                        {applicantSeekerListing.category || 'General'}
                      </span>
                      {applicantSeekerListing.lookingFor && (
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-800 border border-blue-200">
                          Looking for:{' '}
                          {applicantSeekerListing.lookingFor === 'gigs'
                            ? 'GiGs'
                            : applicantSeekerListing.lookingFor === 'employment'
                              ? 'Employment'
                              : 'Both'}
                        </span>
                      )}
                    </div>
                    <h3 className="font-display mt-1 text-sm font-bold text-slate-900 leading-snug">
                      {applicantSeekerListing.title}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {applicantSeekerListing.fullName}
                    </p>
                  </div>
                </div>

                {applicantSeekerListing.photoPrivate && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-medium text-slate-600">
                    <Lock className="h-3 w-3" />
                    <span>Photo is set to private by the seeker.</span>
                  </div>
                )}

                {/* Key Listing Attributes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                  {applicantSeekerListing.expectedRate && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <span className="font-semibold text-slate-500">Expected Rate:</span>
                      <span className="font-bold text-emerald-700">
                        {applicantSeekerListing.expectedRate}
                      </span>
                    </div>
                  )}
                  {applicantSeekerListing.location && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{applicantSeekerListing.location}</span>
                    </div>
                  )}
                  {applicantSeekerListing.hours && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{applicantSeekerListing.hours}</span>
                    </div>
                  )}
                  {applicantSeekerListing.website && (
                    <a
                      href={normalizeSafeWebsiteHref(applicantSeekerListing.website) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-emerald-700 hover:underline truncate"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">Website / Portfolio</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  )}
                </div>

                {/* Full Description / Bio */}
                {applicantSeekerListing.description && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-semibold text-slate-900 mb-1">
                      Seeker Overview &amp; Experience:
                    </p>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      {maskSensitivePrivateText(applicantSeekerListing.description)}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-2xs space-y-2">
                <ShieldCheck className="h-8 w-8 text-emerald-600 mx-auto" />
                <h3 className="font-semibold text-slate-900">Verified Casually Member</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  This user submitted their application directly through Casually with their contact information above.
                </p>
              </div>
            )
          )}

          {/* Hire Service Listing Info */}
          {!loadingApplicantProfile && displayTab === 'service' && (
            applicantServiceListing ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                <div className="flex items-start gap-3">
                  {applicantServiceListing.logoUrl ? (
                    <ProtectedImage
                      src={applicantServiceListing.logoUrl}
                      alt={applicantServiceListing.title}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 font-bold text-sm">
                      <Briefcase className="h-7 w-7" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800 border border-blue-200">
                      {applicantServiceListing.category || 'Service'}
                    </span>
                    <h3 className="font-display mt-1 text-sm font-bold text-slate-900 leading-snug">
                      {applicantServiceListing.title}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {applicantServiceListing.businessName}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                  {applicantServiceListing.rate && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <span className="font-semibold text-slate-500">Service Rate:</span>
                      <span className="font-bold text-emerald-700">
                        {applicantServiceListing.rate}
                      </span>
                    </div>
                  )}
                  {applicantServiceListing.location && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{applicantServiceListing.location}</span>
                    </div>
                  )}
                  {applicantServiceListing.hours && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{applicantServiceListing.hours}</span>
                    </div>
                  )}
                  {applicantServiceListing.website && (
                    <a
                      href={normalizeSafeWebsiteHref(applicantServiceListing.website) || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 text-xs text-emerald-700 hover:underline truncate"
                    >
                      <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">Service Website</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  )}
                </div>

                {applicantServiceListing.description && (
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-semibold text-slate-900 mb-1">
                      Service Description:
                    </p>
                    <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                      {maskSensitivePrivateText(applicantServiceListing.description)}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center shadow-2xs space-y-2">
                <Briefcase className="h-8 w-8 text-blue-600 mx-auto" />
                <h3 className="font-semibold text-slate-900">No Hire Service Listing</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  This applicant has not posted a separate hire service listing.
                </p>
              </div>
            )
          )}
        </div>

        {/* Modal Footer / Action Bar */}
        <div className="border-t border-slate-200 bg-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Close
          </button>

          {isPending && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onReject(inspectingRequest)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
              >
                <XCircle className="h-4 w-4" />
                <span>Reject</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onApprove(inspectingRequest)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                <span>Approve &amp; Connect</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
