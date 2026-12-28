import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ListPlus,
  Loader2,
  MessageSquare,
  Send,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { RequestProfileDetails } from './RequestProfileDetailsModal';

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
  getProfileDetails: (req: CandidateRequestRow) => RequestProfileDetails;
  onViewProfile: (details: RequestProfileDetails) => void;
  onVideoCall: (details: RequestProfileDetails) => void;
  onRespond: (
    requestId: string,
    nextStatus: 'shortlisted' | 'accepted' | 'hired' | 'declined'
  ) => Promise<void>;
  onSendChatMessage: (requestId: string, text: string) => Promise<void>;
  onClose: () => void;
  onPlaySound?: () => void;
}

function getStatusMeta(statusLower: string) {
  if (statusLower === 'shortlisted') {
    return { label: 'On Shortlist', cls: 'bg-amber-100 text-amber-800 border-amber-200' };
  }
  if (statusLower === 'accepted') {
    return { label: 'Accepted', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' };
  }
  if (statusLower === 'hired') {
    return { label: 'Hired', cls: 'bg-blue-100 text-blue-800 border-blue-200' };
  }
  return { label: 'Pending', cls: 'bg-slate-200 text-slate-700 border-slate-300' };
}

export function CandidateListFullScreen({
  requests,
  currentUserId,
  filterTab,
  onChangeFilterTab,
  updatingRequestId,
  getProfileDetails,
  onViewProfile,
  onVideoCall,
  onRespond,
  onSendChatMessage,
  onClose,
  onPlaySound,
}: CandidateListFullScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const filteredCandidates = useMemo(() => {
    return requests.filter((row) => {
      const st = String(row.data?.status || 'pending').toLowerCase();
      if (filterTab === 'pending') return st === 'pending';
      if (filterTab === 'shortlist') return st === 'shortlisted' || st === 'accepted';
      if (filterTab === 'hired') return st === 'hired';
      return true;
    });
  }, [requests, filterTab]);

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

  // Keep selectedId synced to a valid filtered candidate on desktop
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
      aria-label="Full screen candidate list"
      className="fixed inset-0 z-[75] flex flex-col bg-white text-slate-900"
    >
      {/* Full-Screen Top Bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:px-6">
        <div className="flex items-center gap-3 min-w-0">
          {mobileDetailOpen && activeDetails ? (
            <button
              type="button"
              onClick={() => {
                onPlaySound?.();
                setMobileDetailOpen(false);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 md:hidden"
            >
              <ArrowLeft className="h-4 w-4" />
              List
            </button>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black text-white">
              <Users className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-base font-bold text-slate-900">
              {mobileDetailOpen && activeDetails ? activeDetails.clientName : 'Candidate List'}
            </h1>
            <p className="truncate text-[11px] text-slate-500">
              {mobileDetailOpen && activeDetails
                ? `Applying for ${activeDetails.serviceTitle || 'Casual Gig'}`
                : 'Chat and video call candidates before hiring or rejecting'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onPlaySound?.();
            onClose();
          }}
          aria-label="Close candidate list"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
          <span className="hidden sm:inline">Close</span>
        </button>
      </header>

      {/* Main Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[360px_1fr]">
        {/* Left Sidebar: Candidate List */}
        <aside
          className={`${
            mobileDetailOpen ? 'hidden md:flex' : 'flex'
          } min-h-0 flex-col border-r border-slate-200 bg-slate-50/60`}
        >
          {/* Filter Tabs */}
          <div className="grid shrink-0 grid-cols-4 gap-1 border-b border-slate-200 bg-white p-2.5">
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
                className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                  filterTab === tab.id
                    ? 'bg-black text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-black'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
            {filteredCandidates.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <Users className="mb-2 h-8 w-8 text-slate-300" />
                <p className="text-xs font-semibold text-slate-600">No candidates in this list yet.</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  When seekers apply to your gig posts, they will appear here.
                </p>
              </div>
            ) : (
              filteredCandidates.map((req) => {
                const d = req.data || {};
                const statusLower = String(d.status || 'pending').toLowerCase();
                const statusBadge = getStatusMeta(statusLower);
                const profileDetails = getProfileDetails(req);
                const msgs = Array.isArray(d.chatMessages) ? (d.chatMessages as CandidateChatMessage[]) : [];
                const lastMsg = msgs[msgs.length - 1];
                const isSelected = activeReq?.id === req.id;

                return (
                  <div
                    key={req.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      onPlaySound?.();
                      setSelectedId(req.id);
                      setMobileDetailOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPlaySound?.();
                        setSelectedId(req.id);
                        setMobileDetailOpen(true);
                      }
                    }}
                    className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                      isSelected
                        ? 'border-black bg-white shadow-sm ring-1 ring-black/10'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {profileDetails.clientPhotoURL ? (
                        <img
                          src={profileDetails.clientPhotoURL}
                          alt={profileDetails.clientName}
                          className="h-11 w-11 shrink-0 rounded-full border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black text-xs font-bold text-white">
                          {profileDetails.clientName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-sm font-bold text-slate-900">
                            {profileDetails.clientName}
                          </p>
                          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </div>
                        <p className="truncate text-xs font-medium text-slate-600">
                          {profileDetails.serviceTitle}
                        </p>
                        {lastMsg ? (
                          <p className="mt-1 truncate text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700">
                              {lastMsg.senderId === currentUserId ? 'You: ' : `${profileDetails.clientName}: `}
                            </span>
                            {lastMsg.text}
                          </p>
                        ) : profileDetails.note ? (
                          <p className="mt-1 truncate text-[11px] italic text-slate-400">
                            &ldquo;{profileDetails.note}&rdquo;
                          </p>
                        ) : null}
                      </div>
                    </div>

                    {/* Quick Mobile/Card Indicator */}
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        <MessageSquare className="h-3.5 w-3.5" />
                        Chat ({msgs.length})
                      </span>
                      <span className="text-blue-600">Open Chat &amp; Call &rarr;</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Selected Candidate Chat + Video Call + Hire / Reject */}
        <section
          className={`${
            mobileDetailOpen ? 'flex' : 'hidden md:flex'
          } min-h-0 flex-1 flex-col bg-white`}
        >
          {!activeReq || !activeDetails ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <MessageSquare className="mb-3 h-10 w-10 text-slate-300" />
              <h2 className="font-display text-sm font-bold text-slate-800">
                Select a candidate to chat &amp; video call
              </h2>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Review each applicant, message them directly, start a video call, then hire or reject.
              </p>
            </div>
          ) : (() => {
            const statusLower = String(activeReq.data?.status || 'pending').toLowerCase();
            const statusBadge = getStatusMeta(statusLower);
            const busyReq = updatingRequestId === activeReq.id;

            return (
              <>
                {/* Candidate Action Header */}
                <div className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-4 py-3 md:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {activeDetails.clientPhotoURL ? (
                        <img
                          src={activeDetails.clientPhotoURL}
                          alt={activeDetails.clientName}
                          className="h-11 w-11 shrink-0 rounded-full border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black text-xs font-bold text-white">
                          {activeDetails.clientName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="truncate font-display text-sm font-bold text-slate-900">
                            {activeDetails.clientName}
                          </h2>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}>
                            {statusBadge.label}
                          </span>
                        </div>
                        <p className="truncate text-xs text-slate-600">
                          {activeDetails.serviceTitle}
                          {activeDetails.trade ? ` • ${activeDetails.trade}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onPlaySound?.();
                        onViewProfile(activeDetails);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-100"
                    >
                      <User className="h-3.5 w-3.5" />
                      View Profile
                    </button>
                  </div>

                  {/* Business Decision Bar: Video Call, Shortlist, Hire, Reject */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySound?.();
                        onVideoCall(activeDetails);
                      }}
                      className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-blue-700"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Video Call
                    </button>

                    {statusLower !== 'shortlisted' && statusLower !== 'hired' && (
                      <button
                        type="button"
                        disabled={busyReq}
                        onClick={() => void onRespond(activeReq.id, 'shortlisted')}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                        Add to List
                      </button>
                    )}

                    {statusLower === 'pending' && (
                      <button
                        type="button"
                        disabled={busyReq}
                        onClick={() => void onRespond(activeReq.id, 'accepted')}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-60"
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
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                      >
                        {busyReq ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Hire User
                      </button>
                    )}

                    {statusLower !== 'hired' && (
                      <button
                        type="button"
                        disabled={busyReq}
                        onClick={() => void onRespond(activeReq.id, 'declined')}
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 text-xs font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}
                  </div>
                </div>

                {/* Chat Conversation Messages */}
                <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/50 p-4 md:p-6">
                  <div className="mx-auto flex w-full max-w-2xl flex-col space-y-3">
                    {activeDetails.note && (
                      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3.5 text-xs text-slate-800">
                        <p className="text-[10px] font-bold tracking-wider text-emerald-800 uppercase">
                          Application Note from {activeDetails.clientName}
                        </p>
                        <p className="mt-1 leading-relaxed text-slate-700">&ldquo;{activeDetails.note}&rdquo;</p>
                      </div>
                    )}

                    {activeMessages.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center">
                        <MessageSquare className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                        <p className="text-xs font-semibold text-slate-700">
                          Start chatting with {activeDetails.clientName}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Send a message or tap Video Call above to interview before hiring or rejecting.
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
                              className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-xs ${
                                isMine
                                  ? 'rounded-br-xs bg-black text-white'
                                  : 'rounded-bl-xs border border-slate-200 bg-white text-slate-900'
                              }`}
                            >
                              {msg.text}
                            </div>
                            <span className="mt-1 px-1 text-[10px] text-slate-400">
                              {isMine ? 'You' : msg.senderName} • {msg.time}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>
                </div>

                {/* Chat Composer */}
                <form
                  onSubmit={(e) => void handleSubmitMessage(e)}
                  className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:px-6"
                >
                  <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder={`Message ${activeDetails.clientName}...`}
                      className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs text-slate-900 outline-none focus:border-black focus:bg-white"
                    />
                    <button
                      type="submit"
                      disabled={!draft.trim() || sending}
                      className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-black px-4 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50"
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
