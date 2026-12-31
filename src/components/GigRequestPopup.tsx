import React, { useEffect, useState } from 'react';
import {
  Check,
  Loader2,
  Mail,
  Phone,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  db,
  doc,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';

export interface GigApplicationRequest {
  id: string;
  type: 'gig_application' | 'vacancy_application';
  gigId: string;
  gigTitle: string;
  posterName: string;
  ownerId: string;
  buyerId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  ownerDismissed?: boolean;
  applicantNotifiedStatus?: 'approved' | 'rejected' | '';
  createdAt?: string;
  updatedAt?: string;
}

export function mapDocToGigRequest(id: string, raw: any): GigApplicationRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type !== 'gig_application' && raw.type !== 'vacancy_application') return null;
  const reqType: 'gig_application' | 'vacancy_application' =
    raw.type === 'vacancy_application' ? 'vacancy_application' : 'gig_application';
  const status =
    raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending';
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
    posterName: typeof raw.posterName === 'string' ? raw.posterName : '',
    ownerId: typeof raw.ownerId === 'string' ? raw.ownerId : (typeof raw.owner_id === 'string' ? raw.owner_id : ''),
    buyerId: typeof raw.buyerId === 'string' ? raw.buyerId : (typeof raw.buyer_id === 'string' ? raw.buyer_id : ''),
    applicantName: typeof raw.applicantName === 'string' ? raw.applicantName : 'Applicant',
    applicantEmail: typeof raw.applicantEmail === 'string' ? raw.applicantEmail : '',
    applicantPhone: typeof raw.applicantPhone === 'string' ? raw.applicantPhone : '',
    message: typeof raw.message === 'string' ? raw.message : '',
    status,
    ownerDismissed: Boolean(raw.ownerDismissed),
    applicantNotifiedStatus:
      raw.applicantNotifiedStatus === 'approved' || raw.applicantNotifiedStatus === 'rejected'
        ? raw.applicantNotifiedStatus
        : '',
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
  const [busyAction, setBusyAction] = useState<'approved' | 'rejected' | 'dismiss' | null>(null);
  const [resultNotice, setResultNotice] = useState<{ title: string; text: string } | null>(null);
  const [localDismissedIds, setLocalDismissedIds] = useState<Record<string, boolean>>({});
  const [errorText, setErrorText] = useState<string | null>(null);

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
        if (
          mapped.buyerId === user.uid &&
          (mapped.status === 'approved' || mapped.status === 'rejected') &&
          mapped.applicantNotifiedStatus !== mapped.status &&
          !localDismissedIds[`outcome_${mapped.id}_${mapped.status}`]
        ) {
          outcomesForApplicant.push(mapped);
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

      setIncomingRequest(pendingForOwner[0] || null);
      setApplicantOutcome(outcomesForApplicant[0] || null);
    });

    return () => unsub();
  }, [user.uid, localDismissedIds]);

  const handleDecision = async (decision: 'approved' | 'rejected') => {
    if (!incomingRequest) return;
    setBusyAction(decision);
    setErrorText(null);
    try {
      await setDoc(
        doc(db, 'marketRequests', incomingRequest.id),
        {
          status: decision,
          ownerDismissed: true,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      setLocalDismissedIds((prev) => ({ ...prev, [incomingRequest.id]: true }));
      setResultNotice({
        title: decision === 'approved' ? 'Approved' : 'Rejected',
        text:
          decision === 'approved'
            ? `${incomingRequest.applicantName}'s application for "${incomingRequest.gigTitle}" was approved.`
            : `${incomingRequest.applicantName}'s application for "${incomingRequest.gigTitle}" was rejected.`,
      });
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

  if (incomingRequest) {
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="gig-apply-popup-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-2">
              <UserCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              <h2
                id="gig-apply-popup-title"
                className="font-display truncate text-sm font-bold text-slate-900"
              >
                New apply request
              </h2>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleDismissIncoming()}
              aria-label="Close request pop-up"
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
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

  if (applicantOutcome) {
    const approved = applicantOutcome.status === 'approved';
    return (
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="gig-outcome-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
      >
        <div className="w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl">
          <div
            className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
              approved ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
            }`}
          >
            {approved ? (
              <Check className="h-6 w-6" strokeWidth={2.5} />
            ) : (
              <XCircle className="h-6 w-6" strokeWidth={2.2} />
            )}
          </div>
          <h3
            id="gig-outcome-title"
            className="font-display mt-3.5 text-lg font-bold text-slate-900"
          >
            {approved ? 'Application approved' : 'Application rejected'}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Your request for <span className="font-semibold text-slate-900">{applicantOutcome.gigTitle}</span> was{' '}
            {approved ? 'approved' : 'rejected'}.
          </p>
          <button
            type="button"
            onClick={() => void handleAckOutcome()}
            className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            OK
          </button>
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
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <Check className="h-6 w-6" strokeWidth={2.5} />
          </div>
          <h3 className="font-display mt-3.5 text-lg font-bold text-slate-900">
            {resultNotice.title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {resultNotice.text}
          </p>
          <button
            type="button"
            onClick={() => setResultNotice(null)}
            className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700"
          >
            OK
          </button>
        </div>
      </div>
    );
  }

  return null;
}
