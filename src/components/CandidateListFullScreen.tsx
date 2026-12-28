import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ListPlus,
  Loader2,
  MessageSquare,
  Search,
  Send,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { RequestProfileDetails } from './RequestProfileDetailsModal';
import { formatStartSchedule } from './HireScheduleModal';

export interface CandidateChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  time: string;
  createdAt: number;
}

export interface CandidateRequestRow {
  id: string;
  data: Record<string, any>;
}

interface CandidateListFullScreenProps {
  requests: CandidateRequestRow[];
  currentUserId: string;
  filterTab: 'all' | 'pending' | 'shortlist' | 'hired';
  onChangeFilterTab: (tab: 'all' | 'pending' | 'shortlist' | 'hired') => void;
  updatingRequestId: string | null;
  initialSelectedId?: string | null;
  onConsumeInitialSelected?: () => void;
  getProfileDetails: (req: CandidateRequestRow) => RequestProfileDetails;
  onViewProfile: (details: RequestProfileDetails) => void;
  onVideoCall: (details: RequestProfileDetails) => void;
  onRespond: (
    requestId: string,
    nextStatus: 'shortlisted' | 'accepted' | 'hired' | 'declined'
  ) => Promise<void>;
  onEditSchedule?: (requestId: string) => void;
  onSendChatMessage: (requestId: string, text: string) => Promise<void>;
  onClose: () => void;
  onPlaySound?: () => void;
}

function getStatusMeta(statusLower: string) {
  if (statusLower === 'shortlisted') {
    return { label: 'Shortlisted', textCls: 'text-amber-700' };
  }
  if (statusLower === 'accepted') {
    return { label: 'Accepted', textCls: 'text-emerald-700' };
  }
  if (statusLower === 'hired') {
    return { label: 'Hired', textCls: 'text-blue-700' };
  }
  return { label: 'Pending Review', textCls: 'text-slate-600' };
}

export function CandidateListFullScreen({
  requests,
  currentUserId,
  filterTab,
  onChangeFilterTab,
  updatingRequestId,
  initialSelectedId,
  onConsumeInitialSelected,
  getProfileDetails,
  onViewProfile,
  onVideoCall,
  onRespond,
  onEditSchedule,
  onSendChatMessage,
  onClose,
  onPlaySound,
}: CandidateListFullScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId || null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(Boolean(initialSelectedId));
  const [searchQuery, setSearchQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialSelectedId && requests.some((r) => r.id === initialSelectedId)) {
      setSelectedId(initialSelectedId);
      setMobileDetailOpen(true);
      onChangeFilterTab('all');
      onConsumeInitialSelected?.();
    }
  }, [initialSelectedId, requests, onChangeFilterTab, onConsumeInitialSelected]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((row) => {
      const st = String(row.data?.status || 'pending').toLowerCase();
      if (filterTab === 'pending' && st !== 'pending') return false;
      if (filterTab === 'shortlist' && st !== 'shortlisted' && st !== 'accepted') return false;
      if (filterTab === 'hired' && st !== 'hired') return false;
      if (q) {
        const pd = getProfileDetails(row);
        const hay = `${pd.clientName} ${pd.serviceTitle || ''} ${pd.trade || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, filterTab, searchQuery, getProfileDetails]);

  const pendingCount = useMemo(
    () => requests.filter((r) => String(r.data?.status || 'pending').toLowerCase() === 'pending').length,
    [requests]
  );
  const shortlistCount = useMemo(
    () =>
      requests.filter((r) => {
        const st = String(r.data?.status || 'pending').toLowerCase();
        return st === 'shortlisted' || st === 'accepted';
      }).length,
    [requests]
  );
  const hiredCount = useMemo(
    () => requests.filter((r) => String(r.data?.status || 'pending').toLowerCase() === 'hired').length,
    [requests]
  );

  useEffect(() => {
    if (filteredCandidates.length === 0) {
      setSelectedId(null);
      setMobileDetailOpen(false);
      return;
    }
    if (!selectedId || !filteredCandidates.some((r) => r.id === selectedId)) {
      setSelectedId(filteredCandidates[0].id);
    }
  }, [filteredCandidates, selectedId]);

  const activeReq = useMemo(
    () => filteredCandidates.find((r) => r.id === selectedId) || null,
    [filteredCandidates, selectedId]
  );

  const activeDetails = useMemo(
    () => (activeReq ? getProfileDetails(activeReq) : null),
    [activeReq, getProfileDetails]
  );

  const activeMessages: CandidateChatMessage[] = useMemo(() => {
    if (!activeReq || !Array.isArray(activeReq.data?.chatMessages)) return [];
    return activeReq.data.chatMessages as CandidateChatMessage[];
  }, [activeReq]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages.length, activeReq?.id]);

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !activeReq || sending) return;
    onPlaySound?.();
    setSending(true);
    setDraft('');
    try {
      await onSendChatMessage(activeReq.id, trimmed);
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Requests and Candidate List"
      className="fixed inset-0 z-[75] flex flex-col bg-white text-slate-900"
    >
      {/* Top Workspace Header */}
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {mobileDetailOpen && activeDetails ? (
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setMobileDetailOpen(false);
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 md:hidden"
            >
              <ArrowLeft className="h-4 w-4" />
              All Requests
            </button>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Users className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-base font-bold tracking-tight text-slate-900">
              {mobileDetailOpen && activeDetails ? activeDetails.clientName : 'Requests & Candidate List'}
            </h1>
            <p className="truncate text-xs text-slate-500">
              {mobileDetailOpen && activeDetails
                ? `${activeDetails.serviceTitle || 'Casual Gig'}${activeDetails.trade ? ` · ${activeDetails.trade}` : ''}`
                : 'Review applications, message candidates, and video call before hiring'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onPlaySound?.();
            onClose();
          }}
          aria-label="Close Requests and Candidate List"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
          <span>Close</span>
        </button>
      </header>

      {/* Master-Detail Split Layout */}
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[360px_1fr] lg:grid-cols-[380px_1fr]">
        {/* Left Rail: Search, Segmented Filters & Candidate Directory */}
        <aside
          className={`${
            mobileDetailOpen ? 'hidden md:flex' : 'flex'
          } min-h-0 flex-col border-r border-slate-200 bg-white`}
        >
          <div className="shrink-0 space-y-2.5 border-b border-slate-200 p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search candidates, roles, or trades..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-3 pl-8.5 text-xs text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: `All (${requests.length})` },
                  { id: 'pending', label: `Pending (${pendingCount})` },
                  { id: 'shortlist', label: `List (${shortlistCount})` },
                  { id: 'hired', label: `Hired (${hiredCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    onPlaySound?.();
                    onChangeFilterTab(tab.id);
                  }}
                  className={`truncate whitespace-nowrap rounded-md px-1.5 py-1.5 text-[11px] font-semibold tabular-nums transition ${
                    filterTab === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-[11px] font-medium text-slate-500 tabular-nums">
            <span>
              {filteredCandidates.length}{' '}
              {filteredCandidates.length === 1 ? 'candidate' : 'candidates'}
            </span>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="font-semibold text-slate-700 hover:text-black"
              >
                Clear filter
              </button>
            )}
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {filteredCandidates.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <Users className="mb-2.5 h-8 w-8 text-slate-300" />
                <p className="text-xs font-semibold text-slate-700">No matching candidates</p>
                <p className="mt-1 text-[11px] text-slate-500">
                  {requests.length === 0
                    ? 'Applications to your gig posts will appear here.'
                    : 'Try another filter tab or clear your search query.'}
                </p>
              </div>
            ) : (
              filteredCandidates.map((req) => {
                const d = req.data || {};
                const statusLower = String(d.status || 'pending').toLowerCase();
                const statusMeta = getStatusMeta(statusLower);
                const profileDetails = getProfileDetails(req);
                const msgs = Array.isArray(d.chatMessages)
                  ? (d.chatMessages as CandidateChatMessage[])
                  : [];
                const lastMsg = msgs[msgs.length - 1];
                const isSelected = activeReq?.id === req.id;

                return (
                  <button
                    key={req.id}
                    type="button"
                    onClick={() => {
                      onPlaySound?.();
                      setSelectedId(req.id);
                      setMobileDetailOpen(true);
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition ${
                      isSelected ? 'bg-slate-100/90' : 'bg-white hover:bg-slate-50/80'
                    }`}
                  >
                    {profileDetails.clientPhotoURL ? (
                      <img
                        src={profileDetails.clientPhotoURL}
                        alt={profileDetails.clientName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                        {profileDetails.clientName.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {profileDetails.clientName}
                        </p>
                        <span className={`shrink-0 text-[11px] font-semibold ${statusMeta.textCls}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <span className="truncate">{profileDetails.serviceTitle}</span>
                        {profileDetails.trade && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0 truncate">{profileDetails.trade}</span>
                          </>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <p className="truncate text-slate-500">
                          {lastMsg ? (
                            <>
                              <span className="font-medium text-slate-700">
                                {lastMsg.senderId === currentUserId
                                  ? 'You: '
                                  : `${profileDetails.clientName}: `}
                              </span>
                              {lastMsg.text}
                            </>
                          ) : profileDetails.note ? (
                            `"${profileDetails.note}"`
                          ) : (
                            'Ready for chat or video interview'
                          )}
                        </p>
                        {msgs.length > 0 && (
                          <span className="shrink-0 font-medium text-slate-500 tabular-nums">
                            {msgs.length} msg
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Workspace: Selected Candidate Evaluation, Actions & Real-Time Chat */}
        <section
          className={`${
            mobileDetailOpen ? 'flex' : 'hidden md:flex'
          } min-h-0 flex-1 flex-col bg-slate-50/40`}
        >
          {!activeReq || !activeDetails ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                Select a candidate to review
              </h2>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                Choose an applicant from the list to inspect their profile, chat, run a video interview, and hire or reject.
              </p>
            </div>
          ) : (() => {
            const statusLower = String(activeReq.data?.status || 'pending').toLowerCase();
            const statusMeta = getStatusMeta(statusLower);
            const busyReq = updatingRequestId === activeReq.id;

            return (
              <>
                {/* Candidate Profile Summary & Action Toolbar */}
                <div className="shrink-0 border-b border-slate-200 bg-white px-4 py-4 md:px-6">
                  <div className="mx-auto max-w-3xl">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3.5">
                        {activeDetails.clientPhotoURL ? (
                          <img
                            src={activeDetails.clientPhotoURL}
                            alt={activeDetails.clientName}
                            referrerPolicy="no-referrer"
                            className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
                            {activeDetails.clientName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h2 className="truncate font-display text-base font-bold text-slate-900">
                            {activeDetails.clientName}
                          </h2>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                            <span className={`font-semibold ${statusMeta.textCls}`}>
                              {statusMeta.label}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate font-medium text-slate-700">
                              {activeDetails.serviceTitle}
                            </span>
                            {activeDetails.trade && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{activeDetails.trade}</span>
                              </>
                            )}
                            {activeDetails.city && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{activeDetails.city}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onPlaySound?.();
                          onViewProfile(activeDetails);
                        }}
                        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                      >
                        <User className="h-3.5 w-3.5" />
                        Full Profile
                      </button>
                    </div>

                    {/* Executive Decision Bar */}
                    <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          onPlaySound?.();
                          onVideoCall(activeDetails);
                        }}
                        className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition hover:bg-black"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Video Call
                      </button>

                      {statusLower !== 'shortlisted' && statusLower !== 'hired' && (
                        <button
                          type="button"
                          disabled={busyReq}
                          onClick={() => void onRespond(activeReq.id, 'shortlisted')}
                          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-60"
                        >
                          <ListPlus className="h-3.5 w-3.5" />
                          Shortlist
                        </button>
                      )}

                      {statusLower === 'pending' && (
                        <button
                          type="button"
                          disabled={busyReq}
                          onClick={() => void onRespond(activeReq.id, 'accepted')}
                          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept
                        </button>
                      )}

                      {statusLower !== 'hired' && (
                        <button
                          type="button"
                          disabled={busyReq}
                          onClick={() => void onRespond(activeReq.id, 'hired')}
                          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {busyReq ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Hire Candidate
                        </button>
                      )}

                      {statusLower !== 'hired' && (
                        <button
                          type="button"
                          disabled={busyReq}
                          onClick={() => void onRespond(activeReq.id, 'declined')}
                          className="ml-auto inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      )}

                      {statusLower === 'hired' && (
                        <div className="flex flex-wrap items-center gap-2">
                          {(activeReq.data?.startDate || activeReq.data?.startTime) && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 tabular-nums">
                              <Calendar className="h-3.5 w-3.5" />
                              Starts {formatStartSchedule(activeReq.data?.startDate, activeReq.data?.startTime)}
                            </span>
                          )}
                          {onEditSchedule && (
                            <button
                              type="button"
                              onClick={() => {
                                onPlaySound?.();
                                onEditSchedule(activeReq.id);
                              }}
                              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
                            >
                              <Calendar className="h-3.5 w-3.5" />
                              {activeReq.data?.startDate || activeReq.data?.startTime
                                ? 'Edit Start Time'
                                : 'Set Start Time'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Applicant Note Strip (clean hairline divider, no nested card box) */}
                {activeDetails.note && (
                  <div className="shrink-0 border-b border-slate-200 bg-white/80 px-4 py-2.5 md:px-6">
                    <div className="mx-auto max-w-3xl text-xs text-slate-600">
                      <span className="font-semibold text-slate-900">Applicant note: </span>
                      <span>&ldquo;{activeDetails.note}&rdquo;</span>
                    </div>
                  </div>
                )}

                {/* Conversation Thread */}
                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-5 md:px-6">
                  <div className="mx-auto flex w-full max-w-3xl flex-col space-y-3">
                    {activeMessages.length === 0 ? (
                      <div className="mx-auto my-8 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center">
                        <MessageSquare className="mx-auto mb-2.5 h-6 w-6 text-slate-400" />
                        <p className="text-sm font-semibold text-slate-900">
                          Start interviewing {activeDetails.clientName}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          Send a message below or launch a two-way video call above before making your hiring decision.
                        </p>
                      </div>
                    ) : (
                      activeMessages.map((msg) => {
                        const isMine = msg.senderId === currentUserId;
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[78%] rounded-xl px-4 py-2.5 text-xs leading-relaxed ${
                                isMine
                                  ? 'bg-slate-900 text-white'
                                  : 'border border-slate-200 bg-white text-slate-900'
                              }`}
                            >
                              {msg.text}
                            </div>
                            <span className="mt-1 px-1 text-[11px] text-slate-400 tabular-nums">
                              {isMine ? 'You' : msg.senderName} · {msg.time}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>
                </div>

                {/* Message Composer */}
                <form
                  onSubmit={(e) => void handleSubmitMessage(e)}
                  className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:px-6"
                >
                  <div className="mx-auto flex w-full max-w-3xl items-center gap-2.5">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={`Write a message to ${activeDetails.clientName}...`}
                      className="h-11 flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 text-xs text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white transition hover:bg-black disabled:opacity-45"
                    >
                      {sending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      <span>Send</span>
                    </button>
                  </div>
                </form>
              </>
            );
          })()}
        </section>
      </div>
    </div>
  );
}
