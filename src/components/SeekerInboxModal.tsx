import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Loader2,
  MessageSquare,
  Send,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  doc,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';
import {
  checkContentSafety,
  isRecordSafe,
  maskSensitivePrivateText,
} from '../lib/privacyAndSafety';

export interface DirectMessageRecord {
  id: string;
  threadId: string;
  seekerListingId: string;
  seekerTitle: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  subject: string;
  body: string;
  read?: boolean;
  createdAt: string;
}

export function buildThreadId(seekerListingId: string, uidA: string, uidB: string): string {
  const sorted = [uidA, uidB].sort().join('_');
  return `dm_${seekerListingId}_${sorted}`;
}

export function mapDocToDirectMessage(id: string, raw: any): DirectMessageRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type !== 'direct_message') return null;
  if (!isRecordSafe(raw)) return null;
  const body = typeof raw.body === 'string' ? raw.body.trim() : '';
  if (!body) return null;
  return {
    id,
    threadId: typeof raw.threadId === 'string' ? raw.threadId : '',
    seekerListingId: typeof raw.seekerListingId === 'string' ? raw.seekerListingId : '',
    seekerTitle: typeof raw.seekerTitle === 'string' ? raw.seekerTitle : 'Seeker',
    senderId: typeof raw.senderId === 'string' ? raw.senderId : '',
    senderName: typeof raw.senderName === 'string' ? raw.senderName : 'User',
    recipientId: typeof raw.recipientId === 'string' ? raw.recipientId : '',
    recipientName: typeof raw.recipientName === 'string' ? raw.recipientName : 'Seeker',
    subject: typeof raw.subject === 'string' ? raw.subject : '',
    body,
    read: raw.read === undefined ? undefined : Boolean(raw.read),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}

interface SeekerInboxModalProps {
  user: AppAuthUser;
  senderDisplayName: string;
  seekerListingId: string;
  seekerTitle: string;
  seekerOwnerId: string;
  seekerOwnerName: string;
  initialPeerId?: string;
  initialPeerName?: string;
  onClose: () => void;
}

function formatMessageTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function SeekerInboxModal({
  user,
  senderDisplayName,
  seekerListingId,
  seekerTitle,
  seekerOwnerId,
  seekerOwnerName,
  initialPeerId,
  initialPeerName,
  onClose,
}: SeekerInboxModalProps) {
  const isSeekerOwner = user.uid === seekerOwnerId;
  const [allMessages, setAllMessages] = useState<DirectMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPeerId, setSelectedPeerId] = useState<string>(
    initialPeerId || (isSeekerOwner ? '' : seekerOwnerId)
  );
  const [subject, setSubject] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const next: DirectMessageRecord[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToDirectMessage(d.id, d.data());
        if (!mapped) return;
        if (mapped.seekerListingId !== seekerListingId) return;
        if (mapped.senderId !== user.uid && mapped.recipientId !== user.uid) return;
        next.push(mapped);
      });
      next.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
      setAllMessages(next);
      setLoading(false);
    });
    return () => unsub();
  }, [seekerListingId, user.uid]);

  // Group threads for the Seeker owner so they can pick which service/employer to reply to
  const conversations = useMemo(() => {
    const byPeer = new Map<
      string,
      { peerId: string; peerName: string; lastMessage: DirectMessageRecord; count: number }
    >();
    allMessages.forEach((m) => {
      const peerId = m.senderId === user.uid ? m.recipientId : m.senderId;
      const peerName = m.senderId === user.uid ? m.recipientName : m.senderName;
      if (!peerId) return;
      const existing = byPeer.get(peerId);
      byPeer.set(peerId, {
        peerId,
        peerName: peerName || existing?.peerName || 'Service',
        lastMessage: m,
        count: (existing?.count || 0) + 1,
      });
    });
    return Array.from(byPeer.values()).sort(
      (a, b) =>
        new Date(b.lastMessage.createdAt).getTime() -
        new Date(a.lastMessage.createdAt).getTime()
    );
  }, [allMessages, user.uid]);

  useEffect(() => {
    if (isSeekerOwner && !selectedPeerId && conversations.length > 0) {
      setSelectedPeerId(conversations[0].peerId);
    }
  }, [isSeekerOwner, selectedPeerId, conversations]);

  const activePeerId = isSeekerOwner ? selectedPeerId : seekerOwnerId;
  const activePeerName = useMemo(() => {
    if (!isSeekerOwner) return seekerOwnerName || seekerTitle;
    const found = conversations.find((c) => c.peerId === activePeerId);
    return found?.peerName || initialPeerName || 'Service';
  }, [isSeekerOwner, seekerOwnerName, seekerTitle, conversations, activePeerId, initialPeerName]);

  const activeThreadId = activePeerId
    ? buildThreadId(seekerListingId, user.uid, activePeerId)
    : '';

  const threadMessages = useMemo(() => {
    if (!activeThreadId) return [];
    return allMessages.filter((m) => m.threadId === activeThreadId);
  }, [allMessages, activeThreadId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length]);

  // Mark unread messages addressed to the current user in the active conversation as read
  useEffect(() => {
    const unreadIncoming = threadMessages.filter(
      (msg) => msg.recipientId === user.uid && msg.read !== true
    );
    if (unreadIncoming.length === 0) return;
    unreadIncoming.forEach((msg) => {
      void setDoc(
        doc(db, 'marketRequests', msg.id),
        { read: true, updatedAt: new Date().toISOString() },
        { merge: true }
      ).catch(() => {});
    });
  }, [threadMessages, user.uid]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanBody = draft.trim();
    if (!cleanBody || !activePeerId) return;
    const safetyCheck = checkContentSafety(cleanBody, subject);
    if (!safetyCheck.safe) {
      setErrorText(safetyCheck.reason || 'Message violates Casually safety guidelines.');
      return;
    }
    setSending(true);
    setErrorText(null);
    try {
      const now = new Date().toISOString();
      const firstSubject =
        threadMessages.length === 0 ? subject.trim() : threadMessages[0]?.subject || '';
      await addDoc(collection(db, 'marketRequests'), {
        type: 'direct_message',
        threadId: activeThreadId,
        seekerListingId,
        seekerTitle,
        senderId: user.uid,
        senderName: senderDisplayName || user.displayName || user.email.split('@')[0] || 'Service',
        recipientId: activePeerId,
        recipientName: activePeerName,
        subject: firstSubject,
        body: cleanBody,
        read: false,
        createdAt: now,
        updatedAt: now,
      });
      setDraft('');
      setSubject('');
    } catch (err: any) {
      setErrorText(err?.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="seeker-inbox-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <MessageSquare className="h-4 w-4" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h2
                id="seeker-inbox-title"
                className="font-display truncate text-sm font-bold text-slate-900"
              >
                {isSeekerOwner ? 'Seeker Inbox' : `Inbox · ${activePeerName}`}
              </h2>
              <p className="truncate text-[11px] text-slate-500">{seekerTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inbox"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Conversation selector when Seeker owner has multiple inquiries */}
        {isSeekerOwner && conversations.length > 0 && (
          <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-3 py-2">
            {conversations.map((conv) => {
              const active = conv.peerId === activePeerId;
              return (
                <button
                  key={conv.peerId}
                  type="button"
                  onClick={() => setSelectedPeerId(conv.peerId)}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {conv.peerName} ({conv.count})
                </button>
              );
            })}
          </div>
        )}

        {/* Messages body */}
        <div className="min-h-[220px] flex-1 space-y-2.5 overflow-y-auto bg-slate-50/40 px-4 py-3">
          {loading ? (
            <div className="flex h-full items-center justify-center py-8 text-xs text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-600" />
              Loading messages…
            </div>
          ) : isSeekerOwner && conversations.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <Briefcase className="h-7 w-7 text-slate-300" />
              <p className="mt-2 text-xs font-medium text-slate-600">
                No job messages yet
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Services can inbox you here directly for job opportunities.
              </p>
            </div>
          ) : threadMessages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <MessageSquare className="h-7 w-7 text-emerald-200" />
              <p className="mt-2 text-xs font-medium text-slate-700">
                Start a conversation with {activePeerName}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Share details about your job opportunity or gig.
              </p>
            </div>
          ) : (
            <>
              {threadMessages[0]?.subject && (
                <div className="mx-auto mb-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                  <Briefcase className="h-3 w-3 shrink-0" />
                  <span className="truncate">{threadMessages[0].subject}</span>
                </div>
              )}
              {threadMessages.map((msg) => {
                const mine = msg.senderId === user.uid;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-xs ${
                        mine
                          ? 'rounded-br-sm bg-emerald-600 text-white'
                          : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      {!mine && (
                        <p className="mb-0.5 text-[10px] font-bold text-emerald-700">
                          {msg.senderName}
                        </p>
                      )}
                      <p className="break-words whitespace-pre-wrap">
                        {maskSensitivePrivateText(msg.body)}
                      </p>
                    </div>
                    <span className="mt-0.5 px-1 text-[10px] text-slate-400">
                      {formatMessageTime(msg.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={endRef} />
            </>
          )}
        </div>

        {/* Composer */}
        {activePeerId && (
          <form
            onSubmit={handleSend}
            className="shrink-0 space-y-2 border-t border-slate-100 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
          >
            {errorText && (
              <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700">
                {errorText}
              </p>
            )}

            {!isSeekerOwner && threadMessages.length === 0 && (
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Job opportunity (optional, e.g. Weekend helper)"
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
            )}

            <div className="flex items-end gap-2">
              <textarea
                rows={1}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend(e);
                  }
                }}
                placeholder="Write a message…"
                className="max-h-24 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50 active:scale-95"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
