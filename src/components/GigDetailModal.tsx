import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Send,
  Trash2,
  User,
  X,
  XCircle,
} from 'lucide-react';
import {
  formatGigPay,
  getGigCategoryIcon,
  type CasualGig,
  type GigApplication,
} from './GigModal';

interface GigDetailModalProps {
  gig: CasualGig;
  currentUserId: string | null;
  defaultApplicantName: string;
  defaultApplicantContact?: string;
  applications: GigApplication[];
  onClose: () => void;
  onEdit: (gig: CasualGig) => void;
  onToggleStatus: (gig: CasualGig) => Promise<void>;
  onDelete: (gigId: string) => Promise<void>;
  onApply: (payload: {
    applicantName: string;
    applicantContact: string;
    message: string;
  }) => Promise<void>;
  onRequireSignIn: () => void;
  onUpdateApplicationStatus: (
    applicationId: string,
    status: 'accepted' | 'declined'
  ) => Promise<void>;
  onWithdrawApplication: (applicationId: string) => Promise<void>;
}

function StatusBadge({ status }: { status: CasualGig['status'] }) {
  const styles =
    status === 'open'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'filled'
        ? 'bg-blue-50 text-[#1877f2] border-blue-200'
        : 'bg-gray-100 text-[#65676b] border-gray-200';
  const label = status === 'open' ? 'Open' : status === 'filled' ? 'Filled' : 'Closed';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles}`}>
      {label}
    </span>
  );
}

function ApplicationStatusBadge({ status }: { status: GigApplication['status'] }) {
  const styles =
    status === 'accepted'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === 'declined'
        ? 'bg-red-50 text-red-600 border-red-200'
        : 'bg-amber-50 text-amber-700 border-amber-200';
  const label = status === 'accepted' ? 'Accepted' : status === 'declined' ? 'Declined' : 'Pending';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles}`}>
      {label}
    </span>
  );
}

export function GigDetailModal({
  gig,
  currentUserId,
  defaultApplicantName,
  defaultApplicantContact = '',
  applications,
  onClose,
  onEdit,
  onToggleStatus,
  onDelete,
  onApply,
  onRequireSignIn,
  onUpdateApplicationStatus,
  onWithdrawApplication,
}: GigDetailModalProps) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Applicant form state
  const [applicantName, setApplicantName] = useState(defaultApplicantName);
  const [applicantContact, setApplicantContact] = useState(defaultApplicantContact);
  const [message, setMessage] = useState('');
  const [applyError, setApplyError] = useState('');
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    setPhotoIdx(0);
    setConfirmDelete(false);
    setApplyError('');
  }, [gig.id]);

  const Icon = getGigCategoryIcon(gig.category);
  const isOwner = Boolean(currentUserId && gig.userId === currentUserId);
  const myApplication = currentUserId
    ? applications.find((a) => a.clientId === currentUserId) || null
    : null;
  const photos = gig.images;
  const safeIdx = photos.length > 0 ? Math.min(photoIdx, photos.length - 1) : 0;

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId) {
      onRequireSignIn();
      return;
    }
    if (!applicantName.trim()) {
      setApplyError('Please enter your name.');
      return;
    }
    setApplyError('');
    setApplying(true);
    try {
      await onApply({
        applicantName: applicantName.trim(),
        applicantContact: applicantContact.trim(),
        message: message.trim(),
      });
      setMessage('');
    } catch (err: any) {
      setApplyError(err?.message || 'Could not submit application.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="grid max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-xl bg-white shadow-2xl md:grid-cols-[minmax(0,1.05fr)_minmax(0,1.15fr)]"
      >
        {/* Left: Photo gallery or clean category visual */}
        <div className="relative flex aspect-video items-center justify-center bg-[#e4e6eb] md:aspect-auto md:min-h-[420px]">
          {photos.length > 0 ? (
            <>
              <img
                src={photos[safeIdx]}
                alt={gig.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setPhotoIdx((safeIdx - 1 + photos.length) % photos.length)}
                    aria-label="Previous photo"
                    className="absolute left-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1c1e21] shadow-md hover:bg-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhotoIdx((safeIdx + 1) % photos.length)}
                    aria-label="Next photo"
                    className="absolute right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1c1e21] shadow-md hover:bg-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <div className="absolute bottom-3 flex gap-1.5 rounded-full bg-black/50 px-2.5 py-1.5">
                    {photos.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPhotoIdx(idx)}
                        aria-label={`View photo ${idx + 1}`}
                        className={`h-2 w-2 rounded-full transition ${
                          idx === safeIdx ? 'bg-white' : 'bg-white/45 hover:bg-white/75'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 px-6 text-center text-[#65676b]">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-xs">
                <Icon className="h-9 w-9 text-[#1877f2] stroke-[1.6]" />
              </div>
              <span className="text-sm font-semibold text-[#4b4f56]">{gig.category}</span>
            </div>
          )}
        </div>

        {/* Right: Gig details + Apply / Applicants */}
        <div className="flex max-h-[60vh] flex-col overflow-y-auto p-5 md:max-h-[92vh]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <StatusBadge status={gig.status} />
                <span className="text-xs font-medium text-[#65676b]">{gig.category}</span>
              </div>
              <h2 className="text-xl font-bold leading-snug text-[#1c1e21]">{gig.title}</h2>
              <p className="mt-1 text-lg font-extrabold text-[#1877f2]">{formatGigPay(gig)}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close gig details"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] hover:bg-[#d8dadf]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Core meta */}
          <div className="mt-4 space-y-2 text-sm text-[#4b4f56]">
            {gig.location && (
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#65676b]" />
                <span>{gig.location}</span>
              </div>
            )}
            {gig.whenText && (
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0 text-[#65676b]" />
                <span>{gig.whenText}</span>
              </div>
            )}
            {gig.duration && (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-[#65676b]" />
                <span>{gig.duration}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 shrink-0 text-[#65676b]" />
              <span>
                Posted by <span className="font-semibold text-[#1c1e21]">{gig.posterName}</span>
              </span>
            </div>
            {gig.contact && (
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[#65676b]" />
                <span className="break-all font-medium text-[#1877f2]">{gig.contact}</span>
              </div>
            )}
          </div>

          {gig.description && (
            <div className="mt-4 border-t border-[#e4e6eb] pt-3.5">
              <h3 className="mb-1 text-xs font-bold uppercase tracking-wide text-[#65676b]">
                Details
              </h3>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#1c1e21]">
                {gig.description}
              </p>
            </div>
          )}

          {/* Owner controls + Applicants */}
          {isOwner ? (
            <div className="mt-5 space-y-4 border-t border-[#e4e6eb] pt-4">
              <div className="flex flex-wrap items-center gap-2">
                {confirmDelete ? (
                  <>
                    <span className="text-xs font-semibold text-red-700">Delete this gig?</span>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        setBusyAction(true);
                        try {
                          await onDelete(gig.id);
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-lg bg-[#e4e6eb] px-3 py-1.5 text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf]"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(gig)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#e7f3ff] px-3 py-2 text-xs font-semibold text-[#1877f2] hover:bg-[#dbeafe]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        setBusyAction(true);
                        try {
                          await onToggleStatus(gig);
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#e4e6eb] px-3 py-2 text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf] disabled:opacity-50"
                    >
                      {gig.status === 'open' ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          Mark filled
                        </>
                      ) : (
                        'Reopen gig'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </>
                )}
              </div>

              <div>
                <h3 className="mb-2.5 text-sm font-bold text-[#1c1e21]">
                  Applicants ({applications.length})
                </h3>
                {applications.length === 0 ? (
                  <p className="rounded-lg bg-[#f0f2f5] px-4 py-4 text-center text-xs text-[#65676b]">
                    No one has applied yet. Check back soon.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {applications.map((app) => (
                      <div
                        key={app.id}
                        className="rounded-xl border border-[#e4e6eb] bg-[#f8f9fa] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1c1e21]">
                              {app.applicantName}
                            </p>
                            {app.applicantContact && (
                              <p className="text-xs font-medium text-[#1877f2]">
                                {app.applicantContact}
                              </p>
                            )}
                          </div>
                          <ApplicationStatusBadge status={app.status} />
                        </div>
                        {app.message && (
                          <p className="mt-2 text-xs leading-relaxed text-[#4b4f56]">
                            {app.message}
                          </p>
                        )}
                        <div className="mt-2.5 flex items-center gap-2">
                          {app.status !== 'accepted' && (
                            <button
                              type="button"
                              onClick={() => void onUpdateApplicationStatus(app.id, 'accepted')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Accept
                            </button>
                          )}
                          {app.status !== 'declined' && (
                            <button
                              type="button"
                              onClick={() => void onUpdateApplicationStatus(app.id, 'declined')}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#e4e6eb] px-3 py-1.5 text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf]"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Decline
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Applicant view */
            <div className="mt-5 border-t border-[#e4e6eb] pt-4">
              {myApplication ? (
                <div className="rounded-xl border border-[#e4e6eb] bg-[#f8f9fa] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#1c1e21]">Your application</span>
                    <ApplicationStatusBadge status={myApplication.status} />
                  </div>
                  {myApplication.message && (
                    <p className="text-xs leading-relaxed text-[#4b4f56]">
                      “{myApplication.message}”
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => void onWithdrawApplication(myApplication.id)}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Withdraw application
                  </button>
                </div>
              ) : gig.status !== 'open' ? (
                <div className="rounded-xl bg-[#f0f2f5] p-4 text-center text-sm font-medium text-[#65676b]">
                  This gig is no longer accepting applications.
                </div>
              ) : !currentUserId ? (
                <div className="space-y-3 rounded-xl bg-[#f0f2f5] p-4 text-center">
                  <p className="text-sm text-[#4b4f56]">
                    Sign in or create an account to apply for this gig.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="inline-flex items-center justify-center rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166fe5]"
                  >
                    Sign in to apply
                  </button>
                </div>
              ) : (
                <form onSubmit={handleApplySubmit} className="space-y-3">
                  <h3 className="text-sm font-bold text-[#1c1e21]">Apply for this gig</h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={applicantName}
                      onChange={(e) => setApplicantName(e.target.value)}
                      placeholder="Your name"
                      className="rounded-lg border border-[#ced0d4] px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
                    />
                    <input
                      type="text"
                      value={applicantContact}
                      onChange={(e) => setApplicantContact(e.target.value)}
                      placeholder="Phone or email"
                      className="rounded-lg border border-[#ced0d4] px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Short note (availability, nearby, experience)"
                    className="w-full rounded-lg border border-[#ced0d4] px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
                  />
                  {applyError && <p className="text-xs font-medium text-red-600">{applyError}</p>}
                  <button
                    type="submit"
                    disabled={applying}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
                  >
                    {applying ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Apply now
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
