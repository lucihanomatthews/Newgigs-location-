import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Mail,
  Navigation,
  Phone,
  Star,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';
import { play3DBellSound, unlockAudioContext } from '../lib/sounds';
import { GigNavigationMap } from './GigNavigationMap';
import { isRecordSafe, maskSensitivePrivateText } from '../lib/privacyAndSafety';
import {
  buildLocationCandidates,
  geocodeLocationCandidate,
} from '../lib/roadNavigation';

export interface GigApplicationRequest {
  id: string;
  type: 'gig_application' | 'vacancy_application';
  gigId: string;
  gigTitle: string;
  gigAddress?: string;
  gigLocation?: string;
  posterName: string;
  ownerId: string;
  buyerId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  ownerDismissed?: boolean;
  applicantNotifiedStatus?: 'approved' | 'rejected' | '';
  navigationActive?: boolean;
  seekerLat?: number;
  seekerLng?: number;
  ownerLat?: number;
  ownerLng?: number;
  ownerDestLocked?: boolean;
  ownerDestLockedAt?: string;
  gigCompleted?: boolean;
  gigListingRemoved?: boolean;
  ownerRemovalDecision?: 'removed' | 'kept' | '';
  cancelledBy?: string;
  cancelledByRole?: 'seeker' | 'owner' | '';
  cancelReason?: string;
  cancelledAt?: string;
  cancelSeenByOwner?: boolean;
  cancelSeenBySeeker?: boolean;
  rating?: number;
  ratingComment?: string;
  ratedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function mapDocToGigRequest(id: string, raw: any): GigApplicationRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type !== 'gig_application' && raw.type !== 'vacancy_application') return null;
  if (!isRecordSafe(raw)) return null;
  const reqType: 'gig_application' | 'vacancy_application' =
    raw.type === 'vacancy_application' ? 'vacancy_application' : 'gig_application';
  const status =
    raw.status === 'approved' ||
    raw.status === 'rejected' ||
    raw.status === 'cancelled'
      ? raw.status
      : 'pending';
  return {
    id,
    type: reqType,
    gigId: typeof raw.gigId === 'string' ? raw.gigId : '',
    gigTitle:
      typeof raw.gigTitle === 'string'
        ? raw.gigTitle
        : reqType === 'vacancy_application'
          ? 'Permanent Vacancy'
          : 'GiG',
    gigAddress: typeof raw.gigAddress === 'string' ? raw.gigAddress : '',
    gigLocation: typeof raw.gigLocation === 'string' ? raw.gigLocation : '',
    posterName: typeof raw.posterName === 'string' ? raw.posterName : '',
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : (typeof raw.owner_id === 'string' ? raw.owner_id : ''),
    buyerId: typeof raw.buyerId === 'string' ? raw.buyerId : (typeof raw.buyer_id === 'string' ? raw.buyer_id : ''),
    applicantName: typeof raw.applicantName === 'string' ? raw.applicantName : 'Applicant',
    applicantEmail: typeof raw.applicantEmail === 'string' ? raw.applicantEmail : '',
    applicantPhone: typeof raw.applicantPhone === 'string' ? raw.applicantPhone : '',
    message: maskSensitivePrivateText(typeof raw.message === 'string' ? raw.message : ''),
    status,
    ownerDismissed: Boolean(raw.ownerDismissed),
    applicantNotifiedStatus:
      raw.applicantNotifiedStatus === 'approved' || raw.applicantNotifiedStatus === 'rejected'
        ? raw.applicantNotifiedStatus
        : '',
    navigationActive: raw.navigationActive === undefined ? undefined : Boolean(raw.navigationActive),
    seekerLat: typeof raw.seekerLat === 'number' && Number.isFinite(raw.seekerLat) ? raw.seekerLat : undefined,
    seekerLng: typeof raw.seekerLng === 'number' && Number.isFinite(raw.seekerLng) ? raw.seekerLng : undefined,
    ownerLat: typeof raw.ownerLat === 'number' && Number.isFinite(raw.ownerLat) ? raw.ownerLat : undefined,
    ownerLng: typeof raw.ownerLng === 'number' && Number.isFinite(raw.ownerLng) ? raw.ownerLng : undefined,
    ownerDestLocked: Boolean(raw.ownerDestLocked),
    ownerDestLockedAt: typeof raw.ownerDestLockedAt === 'string' ? raw.ownerDestLockedAt : undefined,
    gigCompleted: Boolean(raw.gigCompleted),
    gigListingRemoved: Boolean(raw.gigListingRemoved),
    ownerRemovalDecision:
      raw.ownerRemovalDecision === 'removed' || raw.ownerRemovalDecision === 'kept'
        ? raw.ownerRemovalDecision
        : '',
    cancelledBy: typeof raw.cancelledBy === 'string' ? raw.cancelledBy : '',
    cancelledByRole:
      raw.cancelledByRole === 'seeker' || raw.cancelledByRole === 'owner'
        ? raw.cancelledByRole
        : '',
    cancelReason: maskSensitivePrivateText(typeof raw.cancelReason === 'string' ? raw.cancelReason : ''),
    cancelledAt: typeof raw.cancelledAt === 'string' ? raw.cancelledAt : undefined,
    cancelSeenByOwner: Boolean(raw.cancelSeenByOwner),
    cancelSeenBySeeker: Boolean(raw.cancelSeenBySeeker),
    rating: typeof raw.rating === 'number' && Number.isFinite(raw.rating) ? raw.rating : undefined,
    ratingComment: typeof raw.ratingComment === 'string' ? raw.ratingComment : '',
    ratedAt: typeof raw.ratedAt === 'string' ? raw.ratedAt : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

interface GigRequestPopupProps {
  user: AppAuthUser;
}

export function GigRequestPopup({ user }: GigRequestPopupProps) {
  const [incomingRequest, setIncomingRequest] = useState<GigApplicationRequest | null>(null);
  const [applicantOutcome, setApplicantOutcome] = useState<GigApplicationRequest | null>(null);
  const [activeNavRequest, setActiveNavRequest] = useState<{
    req: GigApplicationRequest;
    role: 'seeker' | 'owner';
  } | null>(null);
  const [minimizedNavIds, setMinimizedNavIds] = useState<Record<string, boolean>>({});
  const [thankYouModal, setThankYouModal] = useState<{
    stars: number;
    applicantName: string;
    gigTitle: string;
    gigId: string;
    requestId: string;
  } | null>(null);
  const [removalDecisionBusy, setRemovalDecisionBusy] = useState<'remove' | 'keep' | null>(null);
  const [seekerRatedNotice, setSeekerRatedNotice] = useState<GigApplicationRequest | null>(null);
  const [cancelledNotice, setCancelledNotice] = useState<GigApplicationRequest | null>(null);
  const [busyAction, setBusyAction] = useState<'approved' | 'rejected' | 'dismiss' | null>(null);
  const [resultNotice, setResultNotice] = useState<{ title: string; text: string } | null>(null);
  const [localDismissedIds, setLocalDismissedIds] = useState<Record<string, boolean>>({});
  const [errorText, setErrorText] = useState<string | null>(null);
  const lastSoundKeyRef = useRef<string>('');

  const activePopupKey = thankYouModal
    ? `thankyou-${thankYouModal.requestId}`
    : incomingRequest
      ? `incoming-${incomingRequest.id}`
      : cancelledNotice
        ? `cancelled-${cancelledNotice.id}`
        : seekerRatedNotice
          ? `rated-${seekerRatedNotice.id}`
          : applicantOutcome
            ? `outcome-${applicantOutcome.id}-${applicantOutcome.status}`
            : resultNotice
              ? `result-${resultNotice.title}-${resultNotice.text}`
              : '';

  useEffect(() => {
    if (!activePopupKey) {
      lastSoundKeyRef.current = '';
      return;
    }
    if (lastSoundKeyRef.current === activePopupKey) return;
    lastSoundKeyRef.current = activePopupKey;
    unlockAudioContext();
    play3DBellSound();
  }, [activePopupKey]);

  useEffect(() => {
    if (!resultNotice) return;
    const timer = window.setTimeout(() => setResultNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [resultNotice]);

  useEffect(() => {
    const reqCol = collection(db, 'marketRequests');
    const unsub = onSnapshot(reqCol, (snap) => {
      const pendingForOwner: GigApplicationRequest[] = [];
      const outcomesForApplicant: GigApplicationRequest[] = [];
      const activeNavCandidates: Array<{ req: GigApplicationRequest; role: 'seeker' | 'owner' }> = [];
      const ratedForSeeker: GigApplicationRequest[] = [];
      const cancelledForOther: GigApplicationRequest[] = [];

      snap.docs.forEach((d) => {
        const mapped = mapDocToGigRequest(d.id, d.data());
        if (!mapped) return;

        if (
          mapped.ownerId === user.uid &&
          mapped.status === 'pending' &&
          !mapped.ownerDismissed &&
          !localDismissedIds[mapped.id]
        ) {
          pendingForOwner.push(mapped);
        }

        // Only show plain approval/rejection alert for vacancy applications
        // (approved gig applications immediately launch the full-screen navigation map!)
        if (
          mapped.buyerId === user.uid &&
          (mapped.status === 'approved' || mapped.status === 'rejected') &&
          mapped.applicantNotifiedStatus !== mapped.status &&
          !localDismissedIds[`outcome_${mapped.id}_${mapped.status}`] &&
          !(mapped.type === 'gig_application' && mapped.status === 'approved')
        ) {
          outcomesForApplicant.push(mapped);
        }

        // Active full-screen GiG navigation map for both accepted seeker and GiG owner
        if (
          mapped.type === 'gig_application' &&
          mapped.status === 'approved' &&
          !mapped.ratedAt &&
          !mapped.gigListingRemoved &&
          mapped.navigationActive !== false
        ) {
          if (mapped.buyerId === user.uid) {
            activeNavCandidates.push({ req: mapped, role: 'seeker' });
          } else if (mapped.ownerId === user.uid) {
            activeNavCandidates.push({ req: mapped, role: 'owner' });
          }
        }

        // Notify the other person when navigation is cancelled with a reason
        if (
          mapped.type === 'gig_application' &&
          mapped.status === 'cancelled' &&
          mapped.cancelReason &&
          mapped.cancelledBy !== user.uid &&
          !localDismissedIds[`cancel_${mapped.id}`]
        ) {
          if (mapped.ownerId === user.uid && !mapped.cancelSeenByOwner) {
            cancelledForOther.push(mapped);
          } else if (mapped.buyerId === user.uid && !mapped.cancelSeenBySeeker) {
            cancelledForOther.push(mapped);
          }
        }

        // Notify seeker when they receive a star rating
        if (
          mapped.type === 'gig_application' &&
          mapped.buyerId === user.uid &&
          mapped.ratedAt &&
          typeof mapped.rating === 'number' &&
          mapped.rating >= 1 &&
          !localDismissedIds[`rated_${mapped.id}`]
        ) {
          ratedForSeeker.push(mapped);
        }
      });

      pendingForOwner.sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
      outcomesForApplicant.sort((a, b) => {
        const ta = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
        const tb = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
        return tb - ta;
      });
      activeNavCandidates.sort((a, b) => {
        const ta = a.req.updatedAt ? new Date(a.req.updatedAt).getTime() : 0;
        const tb = b.req.updatedAt ? new Date(b.req.updatedAt).getTime() : 0;
        return tb - ta;
      });
      ratedForSeeker.sort((a, b) => {
        const ta = a.ratedAt ? new Date(a.ratedAt).getTime() : 0;
        const tb = b.ratedAt ? new Date(b.ratedAt).getTime() : 0;
        return tb - ta;
      });
      cancelledForOther.sort((a, b) => {
        const ta = a.cancelledAt ? new Date(a.cancelledAt).getTime() : 0;
        const tb = b.cancelledAt ? new Date(b.cancelledAt).getTime() : 0;
        return tb - ta;
      });

      setIncomingRequest(pendingForOwner[0] || null);
      setApplicantOutcome(outcomesForApplicant[0] || null);
      setActiveNavRequest(activeNavCandidates[0] || null);
      setSeekerRatedNotice(ratedForSeeker[0] || null);
      setCancelledNotice(cancelledForOther[0] || null);
    });

    return () => unsub();
  }, [user.uid, localDismissedIds]);

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!incomingRequest) return;
    setBusyAction(decision);
    setErrorText(null);
    try {
      const now = new Date().toISOString();
      const updates: Record<string, any> = {
        status: decision,
        ownerDismissed: true,
        updatedAt: now,
      };

      if (decision === 'approved' && incomingRequest.type === 'gig_application') {
        let gigAddress = incomingRequest.gigAddress || '';
        let gigLocation = incomingRequest.gigLocation || '';
        let destLat =
          typeof incomingRequest.ownerLat === 'number' && Number.isFinite(incomingRequest.ownerLat)
            ? incomingRequest.ownerLat
            : undefined;
        let destLng =
          typeof incomingRequest.ownerLng === 'number' && Number.isFinite(incomingRequest.ownerLng)
            ? incomingRequest.ownerLng
            : undefined;

        if (
          incomingRequest.gigId &&
          ((!gigAddress && !gigLocation) || destLat === undefined || destLng === undefined)
        ) {
          try {
            const gigSnap = await getDoc(doc(db, 'marketListings', incomingRequest.gigId));
            if (gigSnap.exists()) {
              const raw = gigSnap.data();
              if (!gigAddress && typeof raw?.address === 'string') gigAddress = raw.address;
              if (!gigLocation && typeof raw?.location === 'string') gigLocation = raw.location;
              if (destLat === undefined && typeof raw?.lat === 'number' && Number.isFinite(raw.lat)) {
                destLat = raw.lat;
              }
              if (destLng === undefined && typeof raw?.lng === 'number' && Number.isFinite(raw.lng)) {
                destLng = raw.lng;
              }
            }
          } catch {
            // Continue even if listing lookup fails
          }
        }

        if (destLat === undefined || destLng === undefined) {
          const candidates = buildLocationCandidates(gigAddress, gigLocation);
          if (candidates.length > 0) {
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 3500);
            try {
              for (const candidate of candidates) {
                if (controller.signal.aborted) break;
                const found = await geocodeLocationCandidate(candidate, controller.signal);
                if (found) {
                  destLat = found.lat;
                  destLng = found.lng;
                  break;
                }
              }
            } finally {
              window.clearTimeout(timeoutId);
            }
          }
        }

        updates.gigAddress = gigAddress;
        updates.gigLocation = gigLocation;
        updates.navigationActive = true;
        if (destLat !== undefined && destLng !== undefined) {
          updates.ownerLat = destLat;
          updates.ownerLng = destLng;
          updates.ownerDestLocked = true;
          updates.ownerDestLockedAt = now;
        }
      }

      await setDoc(
        doc(db, 'marketRequests', incomingRequest.id),
        updates,
        { merge: true }
      );
      setLocalDismissedIds((prev) => ({ ...prev, [incomingRequest.id]: true }));
      if (decision === 'approved' && incomingRequest.type === 'gig_application') {
        setMinimizedNavIds((prev) => ({ ...prev, [incomingRequest.id]: false }));
      } else {
        setResultNotice({
          title: decision === 'approved' ? 'Approved' : 'Rejected',
          text:
            decision === 'approved'
              ? `${incomingRequest.applicantName}'s application for "${incomingRequest.gigTitle}" was approved.`
              : `${incomingRequest.applicantName}'s application for "${incomingRequest.gigTitle}" was rejected.`,
        });
      }
      setIncomingRequest(null);
    } catch (err: any) {
      setErrorText(err?.message || 'Could not update application.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDismissIncoming = async () => {
    if (!incomingRequest) return;
    const reqId = incomingRequest.id;
    setBusyAction('dismiss');
    setLocalDismissedIds((prev) => ({ ...prev, [reqId]: true }));
    try {
      await setDoc(
        doc(db, 'marketRequests', reqId),
        { ownerDismissed: true },
        { merge: true }
      );
    } catch {
      // Keep locally dismissed for this session
    } finally {
      setBusyAction(null);
      setIncomingRequest(null);
    }
  };

  const handleAckOutcome = async () => {
    if (!applicantOutcome) return;
    const key = `outcome_${applicantOutcome.id}_${applicantOutcome.status}`;
    setLocalDismissedIds((prev) => ({ ...prev, [key]: true }));
    try {
      await setDoc(
        doc(db, 'marketRequests', applicantOutcome.id),
        { applicantNotifiedStatus: applicantOutcome.status },
        { merge: true }
      );
    } catch {
      // Keep locally acknowledged
    } finally {
      setApplicantOutcome(null);
    }
  };

  const handleAckSeekerRated = () => {
    if (!seekerRatedNotice) return;
    setLocalDismissedIds((prev) => ({ ...prev, [`rated_${seekerRatedNotice.id}`]: true }));
    setSeekerRatedNotice(null);
  };

  const handleAckCancelled = async () => {
    if (!cancelledNotice) return;
    const req = cancelledNotice;
    setLocalDismissedIds((prev) => ({ ...prev, [`cancel_${req.id}`]: true }));
    const isOwner = req.ownerId === user.uid;
    try {
      await setDoc(
        doc(db, 'marketRequests', req.id),
        isOwner ? { cancelSeenByOwner: true } : { cancelSeenBySeeker: true },
        { merge: true }
      );
    } catch {
      // Keep locally dismissed
    } finally {
      setCancelledNotice(null);
    }
  };

  const handleOwnerListingDecision = async (decision: 'remove' | 'keep') => {
    if (!thankYouModal) return;
    const { gigId, requestId, gigTitle } = thankYouModal;
    setRemovalDecisionBusy(decision);
    try {
      const now = new Date().toISOString();
      if (decision === 'remove' && gigId) {
        try {
          await setDoc(
            doc(db, 'marketListings', gigId),
            { completed: true, hidden: true, status: 'completed', updatedAt: now },
            { merge: true }
          );
        } catch {
          // Proceed to delete attempt
        }
        try {
          await deleteDoc(doc(db, 'marketListings', gigId));
        } catch {
          // Listing is already flagged completed/hidden so it disappears from app & map
        }
      }
      await setDoc(
        doc(db, 'marketRequests', requestId),
        {
          ownerRemovalDecision: decision === 'remove' ? 'removed' : 'kept',
          gigListingRemoved: decision === 'remove',
          navigationActive: false,
          updatedAt: now,
        },
        { merge: true }
      );
      setThankYouModal(null);
      setResultNotice({
        title: decision === 'remove' ? 'GiG removed' : 'GiG kept live',
        text:
          decision === 'remove'
            ? `"${gigTitle}" has been removed from the app and map.`
            : `"${gigTitle}" will remain visible for others to view and apply.`,
      });
    } finally {
      setRemovalDecisionBusy(null);
    }
  };

  // Thank-you modal for GiG owner after leaving a star rating — owner decides whether to remove listing
  if (thankYouModal) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="thank-you-rating-title"
        className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
        >
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 py-4 text-white">
            <div className="mx-auto flex items-center justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`h-5 w-5 ${
                    n <= thankYouModal.stars
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-600'
                  }`}
                />
              ))}
            </div>
            <h3
              id="thank-you-rating-title"
              className="font-display mt-2.5 text-lg font-bold text-white"
            >
              Thank you!
            </h3>
          </div>
          <div className="p-5">
            <p className="break-words text-xs leading-relaxed text-slate-600">
              Thank you for giving{' '}
              <span className="font-semibold text-slate-900">
                {thankYouModal.applicantName}
              </span>{' '}
              a {thankYouModal.stars}-star rating and for using{' '}
              <span className="font-semibold text-emerald-700">Casually</span>.
            </p>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-700">
              Should{' '}
              <span className="font-semibold text-slate-900">
                {thankYouModal.gigTitle}
              </span>{' '}
              disappear from the app and map now?
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={removalDecisionBusy !== null}
                onClick={() => void handleOwnerListingDecision('keep')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {removalDecisionBusy === 'keep' && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Keep posted</span>
              </button>
              <button
                type="button"
                disabled={removalDecisionBusy !== null}
                onClick={() => void handleOwnerListingDecision('remove')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {removalDecisionBusy === 'remove' && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                <span>Remove GiG</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Incoming application pop-up for GiG/Vacancy owner
  if (incomingRequest) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="gig-apply-popup-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]">
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 px-5 py-3.5 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                <UserCheck className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold tracking-[0.12em] text-emerald-300/90 uppercase">
                  Casually · Request
                </p>
                <h2
                  id="gig-apply-popup-title"
                  className="font-display truncate text-sm font-bold text-white"
                >
                  New apply request
                </h2>
              </div>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDismissIncoming()}
              aria-label="Close request pop-up"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-3 p-5 text-sm">
            {errorText && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {errorText}
              </div>
            )}

            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {incomingRequest.type === 'vacancy_application' ? 'Permanent Vacancy' : 'GiG'}
              </p>
              <p className="font-display break-words text-sm font-bold text-slate-900">
                {incomingRequest.gigTitle}
              </p>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-xs font-semibold text-slate-900">
                {incomingRequest.applicantName}
              </p>
              <div className="mt-1.5 space-y-1.5 text-xs">
                {incomingRequest.applicantPhone && (
                  <a
                    href={`tel:${incomingRequest.applicantPhone.replace(/[^\d+]/g, '')}`}
                    className="flex items-center gap-2 tabular-nums text-slate-700 hover:text-emerald-700 hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{incomingRequest.applicantPhone}</span>
                  </a>
                )}
                {incomingRequest.applicantEmail && (
                  <a
                    href={`mailto:${incomingRequest.applicantEmail}`}
                    className="flex items-center gap-2 text-slate-700 hover:text-emerald-700 hover:underline"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{incomingRequest.applicantEmail}</span>
                  </a>
                )}
              </div>
            </div>

            {incomingRequest.message && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                {incomingRequest.message}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleDecision('rejected')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
              >
                {busyAction === 'rejected' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                <span>Reject</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleDecision('approved')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {busyAction === 'approved' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>Approve</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Full-screen live navigation map when a GiG apply request is accepted
  if (activeNavRequest) {
    const isMinimized = Boolean(minimizedNavIds[activeNavRequest.req.id]);
    if (!isMinimized) {
      return (
        <GigNavigationMap
          request={activeNavRequest.req}
          userId={user.uid}
          role={activeNavRequest.role}
          onClose={() =>
            setMinimizedNavIds((prev) => ({
              ...prev,
              [activeNavRequest.req.id]: true,
            }))
          }
          onRated={(stars, applicantName, gigTitle, gigId, requestId) => {
            setThankYouModal({ stars, applicantName, gigTitle, gigId, requestId });
          }}
          onCancelled={(reason) => {
            setResultNotice({
              title: 'Navigation cancelled',
              text: `Your reason was sent: "${reason}"`,
            });
          }}
        />
      );
    }

    return (
      <button
        type="button"
        onClick={() =>
          setMinimizedNavIds((prev) => ({
            ...prev,
            [activeNavRequest.req.id]: false,
          }))
        }
        className="fixed right-3 bottom-20 z-40 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg transition hover:bg-emerald-700 active:scale-95 sm:right-5"
      >
        <Navigation className="h-3.5 w-3.5" />
        <span>
          {activeNavRequest.role === 'owner' && activeNavRequest.req.gigCompleted
            ? 'Rate Seeker'
            : 'Open GiG Map'}
        </span>
      </button>
    );
  }

  // Navigation cancelled with reason pop-up for the other party
  if (cancelledNotice) {
    const who =
      cancelledNotice.cancelledByRole === 'owner'
        ? 'GiG owner'
        : cancelledNotice.applicantName || 'Seeker';
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        onClick={() => void handleAckCancelled()}
        className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
        >
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-red-950 px-5 py-4 text-white">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-red-400/30 bg-red-500/15 text-red-300">
              <XCircle className="h-5 w-5" strokeWidth={2.2} />
            </div>
            <h3 className="font-display mt-2.5 text-base font-bold text-white">
              Navigation cancelled
            </h3>
          </div>
          <div className="p-5">
            <p className="break-words text-xs leading-relaxed text-slate-600">
              <span className="font-semibold text-slate-900">{who}</span> cancelled navigation for{' '}
              <span className="font-semibold text-slate-900">{cancelledNotice.gigTitle}</span>.
            </p>
            <div className="mt-3 rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-left text-xs leading-relaxed text-red-800">
              <span className="block text-[10px] font-bold tracking-wide text-red-600 uppercase">
                Reason
              </span>
              <span className="break-words">{cancelledNotice.cancelReason}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleAckCancelled()}
              className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Seeker receives star rating confirmation pop-up
  if (seekerRatedNotice && seekerRatedNotice.rating) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        onClick={handleAckSeekerRated}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
        >
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 py-4 text-white">
            <div className="mx-auto flex items-center justify-center gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`h-5 w-5 ${
                    n <= (seekerRatedNotice.rating || 0)
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-600'
                  }`}
                />
              ))}
            </div>
            <h3 className="font-display mt-2.5 text-base font-bold text-white">
              You received {seekerRatedNotice.rating} star
              {seekerRatedNotice.rating > 1 ? 's' : ''}!
            </h3>
          </div>
          <div className="p-5">
            <p className="break-words text-xs leading-relaxed text-slate-600">
              Your new rating for{' '}
              <span className="font-semibold text-slate-900">
                {seekerRatedNotice.gigTitle}
              </span>{' '}
              is now showing on your Seekers and Hire Services listings.
            </p>
            <button
              type="button"
              onClick={handleAckSeekerRated}
              className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (applicantOutcome) {
    const approved = applicantOutcome.status === 'approved';
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="gig-outcome-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]">
          <div
            className={`px-5 py-4 text-white ${
              approved
                ? 'bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950'
                : 'bg-gradient-to-br from-slate-900 via-slate-900 to-red-950'
            }`}
          >
            <div
              className={`mx-auto flex h-10 w-10 items-center justify-center rounded-xl border ${
                approved
                  ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-red-400/30 bg-red-500/15 text-red-300'
              }`}
            >
              {approved ? (
                <Check className="h-5 w-5" strokeWidth={2.5} />
              ) : (
                <XCircle className="h-5 w-5" strokeWidth={2.2} />
              )}
            </div>
            <h3
              id="gig-outcome-title"
              className="font-display mt-2.5 text-base font-bold text-white"
            >
              {approved ? 'Application approved' : 'Application rejected'}
            </h3>
          </div>
          <div className="p-5">
            <p className="text-xs leading-relaxed text-slate-600">
              Your request for{' '}
              <span className="font-semibold text-slate-900">
                {applicantOutcome.gigTitle}
              </span>{' '}
              was {approved ? 'approved' : 'rejected'}.
            </p>
            <button
              type="button"
              onClick={() => void handleAckOutcome()}
              className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (resultNotice) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        onClick={() => setResultNotice(null)}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xs overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.45)]"
        >
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 py-4 text-white">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
              <Check className="h-5 w-5" strokeWidth={2.5} />
            </div>
            <h3 className="font-display mt-2.5 text-base font-bold text-white">
              {resultNotice.title}
            </h3>
          </div>
          <div className="p-5">
            <p className="text-xs leading-relaxed text-slate-600">
              {resultNotice.text}
            </p>
            <button
              type="button"
              onClick={() => setResultNotice(null)}
              className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              OK
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
