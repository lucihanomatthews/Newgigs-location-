import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, Send, X } from 'lucide-react';

export interface ChatTarget {
  id: string;
  name: string;
  subtitle?: string;
  avatarUrl?: string;
  initials: string;
  type: 'seeker' | 'business';
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

interface ChatModalProps {
  target: ChatTarget;
  currentUserId: string;
  messages: ChatMessageItem[];
  onSend: (text: string) => Promise<void>;
  onClose: () => void;
}

function formatMessageTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ChatModal({
  target,
  currentUserId,
  messages,
  onSend,
  onClose,
}: ChatModalProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;
    setError('');
    setSending(true);
    try {
      await onSend(trimmed);
      setDraft('');
    } catch (err: any) {
      setError(err?.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const showAvatar = Boolean(target.avatarUrl && !avatarFailed);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Chat with ${target.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[85] flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:h-[620px] sm:max-w-lg sm:rounded-2xl"
      >
        {/* Header */}
        <header className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-3 py-3 sm:px-4">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100"
          >
            <ArrowLeft className="h-5 w-5 sm:hidden" />
            <X className="hidden h-5 w-5 sm:block" />
          </button>

          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-xs font-bold text-white">
            {showAvatar ? (
              <img
                src={target.avatarUrl}
                alt={target.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              target.initials
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-sm font-bold text-slate-900">
              {target.name}
            </h3>
            {target.subtitle && (
              <p className="truncate text-[11px] text-slate-500">{target.subtitle}</p>
            )}
          </div>
        </header>

        {/* Messages List */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-4 py-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-emerald-700 text-base font-bold text-white">
                {showAvatar ? (
                  <img
                    src={target.avatarUrl}
                    alt={target.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  target.initials
                )}
              </div>
              <p className="mt-3 font-display text-sm font-bold text-slate-900">
                Start a conversation with {target.name}
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Send a message to discuss availability, rates, or job details.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {messages.map((msg) => {
                const isMine = msg.senderId === currentUserId;
                const time = formatMessageTime(msg.createdAt);
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-xs break-words ${
                        isMine
                          ? 'rounded-br-md bg-black text-white'
                          : 'rounded-bl-md border border-slate-200 bg-white text-slate-900'
                      }`}
                    >
                      {msg.text}
                    </div>
                    {time && (
                      <span className="mt-1 px-1 text-[10px] text-slate-400 tabular-nums">
                        {time}
                      </span>
                    )}
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Error notice */}
        {error && (
          <div className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-4"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${target.name}...`}
            aria-label={`Message ${target.name}`}
            className="h-11 flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send message"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-40"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
