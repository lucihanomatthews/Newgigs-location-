import React, { useState, useEffect } from 'react';
import { Briefcase, Check, X, Loader2, Eye, Trash2, FileText, User } from 'lucide-react';

interface SearchApplicationsListModalProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  hireRequests: Array<{ id: string; data: Record<string, any> }>;
  currentUserId: string;
  isBusiness: boolean;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onViewSeekerProfile?: (seekerUid: string, seekerData: Record<string, any>) => void;
}

export function SearchApplicationsListModal({
  open,
  onToggle,
  onClose,
  hireRequests,
  currentUserId,
  isBusiness,
  onAccept,
  onDecline,
  onViewSeekerProfile,
}: SearchApplicationsListModalProps) {
  const [failedLogos, setFailedLogos] = useState<Record<string, true>>({});
  const [selectedApplicant, setSelectedApplicant] = useState<Record<string, any> | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clearedAppIds, setClearedAppIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('casually_cleared_app_ids');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v) => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });

  const persistClearedAppIds = (next: string[]) => {
    const unique = Array.from(new Set(next));
    setClearedAppIds(unique);
    try {
      localStorage.setItem('casually_cleared_app_ids', JSON.stringify(unique));
    } catch {}
  };

  // Filter requests where user is the provider and not cleared
  const clearedSet = new Set(clearedAppIds);
  const incomingRequests = hireRequests.filter((req) => {
    if (clearedSet.has(req.id)) return false;
    const r = req.data || {};
    if (r.kind === 'chat_message') return false;
    return String(r.serviceProviderId || '') === currentUserId;
  });

  useEffect(() => {
    const valid = new Set(incomingRequests.map((r) => r.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [incomingRequests]);

  useEffect(() => {
    if (!open) setSelectedIds([]);
  }, [open]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allSelected = incomingRequests.length > 0 && selectedIds.length === incomingRequests.length;
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(incomingRequests.map((r) => r.id));
    }
  };

  const handleClearSelected = () => {
    if (selectedIds.length === 0) return;
    persistClearedAppIds([...clearedAppIds, ...selectedIds]);
    setSelectedIds([]);
  };

  const handleClearAll = () => {
    if (incomingRequests.length === 0) return;
    persistClearedAppIds([...clearedAppIds, ...incomingRequests.map((r) => r.id)]);
    setSelectedIds([]);
  };

  const pendingCount = incomingRequests.filter(
    (r) => String(r.data?.status || 'pending').toLowerCase() === 'pending'
  ).length;

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-label="View incoming applications list"
        className="absolute top-1/2 right-20 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
      >
        <FileText className="h-4 w-4" />
        {pendingCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[10px] font-bold text-white shadow-xs">
            {pendingCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute top-14 right-0 z-50 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white/98 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-600" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Incoming Applications & Hires
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close applications list"
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {incomingRequests.length > 0 && (
            <div className="flex items-center justify-between pt-2.5 pb-2 border-b border-slate-100 text-xs text-slate-600">
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  aria-label="Select all applications"
                  className="h-4 w-4 rounded border-slate-300 accent-black cursor-pointer"
                />
                <span>Select All</span>
              </label>
              <div className="flex items-center gap-2">
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelected}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Clear Selected ({selectedIds.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <span>Clear All</span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-3 max-h-80 overflow-y-auto divide-y divide-slate-100">
            {incomingRequests.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                No incoming applications or hire requests yet.
              </div>
            ) : (
              incomingRequests.map((req) => {
                const r = req.data || {};
                const status = String(r.status || 'pending').toLowerCase();
                const isGigApp = r.kind === 'gig_application';
                const logo = typeof r.clientLogo === 'string' ? r.clientLogo : '';
                const logoKey = `app_list_${req.id}`;
                const showLogo = Boolean(logo && !failedLogos[logoKey]);
                const isSelected = selectedIds.includes(req.id);

                return (
                  <div
                    key={req.id}
                    className={`py-3 first:pt-0 last:pb-0 transition ${
                      isSelected ? 'bg-slate-50 px-2 rounded-xl' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(req.id)}
                        aria-label={`Select application from ${r.clientName || 'Applicant'}`}
                        className="mt-2 h-4 w-4 shrink-0 rounded border-slate-300 accent-black cursor-pointer"
                      />
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-xs font-bold text-white">
                        {showLogo ? (
                          <img
                            src={logo}
                            alt={r.clientName || 'Applicant'}
                            referrerPolicy="no-referrer"
                            onError={() => setFailedLogos((p) => ({ ...p, [logoKey]: true }))}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          (r.clientName || 'U').slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate font-display text-xs font-bold text-slate-900">
                            {r.clientName || r.clientEmail || 'Applicant'}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              status === 'accepted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : status === 'declined'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {status}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] font-medium text-slate-700">
                          {isGigApp ? `Gig: ${r.serviceTitle}` : `Request: ${r.serviceTitle}`}
                        </p>
                        {r.budget && (
                          <p className="text-[11px] text-slate-500 tabular-nums">
                            {isGigApp ? 'Rate' : 'Budget'}: {r.budget}
                            {r.clientPhone ? ` · ${r.clientPhone}` : ''}
                          </p>
                        )}
                        {r.notes && (
                          <p className="mt-1 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">
                            {r.notes}
                          </p>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedApplicant({
                                requestId: req.id,
                                ...r,
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Eye className="h-3 w-3" />
                            <span>View Profile</span>
                          </button>
                          {status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onAccept(req.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3 w-3" />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onDecline(req.id)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                              >
                                <X className="h-3 w-3" />
                                <span>Reject</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Applicant Profile Detail Modal */}
      {selectedApplicant && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Applicant profile"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-slate-900">
                Applicant Profile Details
              </h3>
              <button
                type="button"
                onClick={() => setSelectedApplicant(null)}
                aria-label="Close profile details"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-base font-bold text-white">
                {selectedApplicant.clientLogo ? (
                  <img
                    src={selectedApplicant.clientLogo}
                    alt={selectedApplicant.clientName || 'Applicant'}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (selectedApplicant.clientName || 'U').slice(0, 2).toUpperCase()
                )}
              </div>
              <div>
                <h4 className="font-display text-base font-bold text-slate-900">
                  {selectedApplicant.clientName || selectedApplicant.clientEmail || 'Applicant'}
                </h4>
                <p className="text-xs text-slate-500">
                  {selectedApplicant.clientEmail || 'No email provided'}
                </p>
                {selectedApplicant.clientPhone && (
                  <p className="mt-0.5 text-xs font-medium text-slate-700">
                    Phone: {selectedApplicant.clientPhone}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-700">
              <div>
                <span className="font-semibold text-slate-900">Applied for:</span>{' '}
                {selectedApplicant.serviceTitle || 'Gig / Service'}
              </div>
              {selectedApplicant.location && (
                <div>
                  <span className="font-semibold text-slate-900">Location:</span>{' '}
                  {selectedApplicant.location}
                </div>
              )}
              {selectedApplicant.budget && (
                <div>
                  <span className="font-semibold text-slate-900">Proposed Rate/Budget:</span>{' '}
                  {selectedApplicant.budget}
                </div>
              )}
              {selectedApplicant.preferredDate && (
                <div>
                  <span className="font-semibold text-slate-900">Preferred Date:</span>{' '}
                  {selectedApplicant.preferredDate}
                </div>
              )}
              {selectedApplicant.notes && (
                <div>
                  <span className="font-semibold text-slate-900">Message / Cover Note:</span>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    {selectedApplicant.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const reqId = selectedApplicant.requestId;
                  setSelectedApplicant(null);
                  onDecline(reqId);
                }}
                className="inline-flex h-10 items-center rounded-xl border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                Reject Application
              </button>
              <button
                type="button"
                onClick={() => {
                  const reqId = selectedApplicant.requestId;
                  setSelectedApplicant(null);
                  onAccept(reqId);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Check className="h-4 w-4" />
                <span>Accept Application</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
