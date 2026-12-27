import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCheck, Send, Trash2 } from 'lucide-react';
import { Avatar } from './Avatar';
import { formatDateDivider, formatMessageTime, type ChatMessage, type ChatUser } from '../lib/chatTypes';

interface ChatThreadViewProps {
  currentUserId: string;
  peer: ChatUser;
  messages: ChatMessage[];
  onBack: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
}

export function ChatThreadView({
  currentUserId,
  peer,
  messages,
  onBack,
  onSendMessage,
  onDeleteMessage,
}: ChatThreadViewProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, peer.id]);

  useEffect(() => {
    setSendError('');
    setDraft('');
  }, [peer.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError('');
    setDraft('');
    try {
      await onSendMessage(text);
    } catch (err: any) {
      setDraft(text);
      setSendError(err?.message || 'Could not send message.');
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  let lastDateLabel = '';

  return (
    <div className="flex h-full flex-col bg-transparent">
      {/* Thread Header */}
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-300/60 bg-white/85 px-3 backdrop-blur-md sm:px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to chats"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 lg:hidden"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <Avatar name={peer.displayName} src={peer.photoURL} size="sm" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-slate-900">{peer.displayName}</h2>
          <p className="truncate text-xs text-slate-500">
            {peer.statusText || peer.email || 'Direct message'}
          </p>
        </div>
      </header>

      {/* Scrollable Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Avatar name={peer.displayName} src={peer.photoURL} size="xl" className="mb-3" />
            <p className="text-base font-semibold text-slate-900">{peer.displayName}</p>
            <p className="mt-1 max-w-xs text-xs text-slate-500">
              {peer.bio || 'Say hello to start your conversation.'}
            </p>
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {messages.map((msg) => {
              const isMine = msg.senderId === currentUserId;
              const dateLabel = formatDateDivider(msg.createdAt);
              const showDateDivider = dateLabel && dateLabel !== lastDateLabel;
              if (showDateDivider) lastDateLabel = dateLabel;

              return (
                <React.Fragment key={msg.id}>
                  {showDateDivider && (
                    <div className="my-3 flex items-center justify-center">
                      <span className="text-[11px] font-medium text-slate-400">{dateLabel}</span>
                    </div>
                  )}

                  <div
                    className={`group flex items-end gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                  >
                    {isMine && !msg.pending && (
                      <button
                        type="button"
                        onClick={() => void onDeleteMessage(msg.id)}
                        aria-label="Delete message"
                        className="mb-1 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <div
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 sm:max-w-[68%] ${
                        isMine
                          ? 'rounded-br-sm bg-teal-700 text-white'
                          : 'rounded-bl-sm border border-slate-200/80 bg-white text-slate-900'
                      } ${msg.pending ? 'opacity-70' : ''}`}
                    >
                      <p className="break-words whitespace-pre-wrap text-[14.5px] leading-relaxed">
                        {msg.text}
                      </p>
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                          isMine ? 'text-teal-100' : 'text-slate-400'
                        }`}
                      >
                        <span>{formatMessageTime(msg.createdAt)}</span>
                        {isMine &&
                          (msg.status === 'read' ? (
                            <CheckCheck className="h-3 w-3" aria-label="Read" />
                          ) : (
                            <Check className="h-3 w-3" aria-label="Sent" />
                          ))}
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-slate-300/60 bg-white/85 px-3 py-3 pb-safe backdrop-blur-md sm:px-5">
        {sendError && (
          <p className="mx-auto mb-2 max-w-3xl text-xs font-medium text-red-600">{sendError}</p>
        )}
        <form onSubmit={handleSubmit} className="mx-auto flex max-w-3xl items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${peer.displayName}...`}
            aria-label={`Message ${peer.displayName}`}
            className="h-11 min-w-0 flex-1 rounded-2xl bg-slate-100 px-4 text-sm text-slate-900 placeholder:text-slate-500 outline-none transition focus:bg-slate-200/70 focus:ring-2 focus:ring-teal-600/20"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send message"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-700 text-white transition hover:bg-teal-800 active:scale-[0.97] disabled:bg-slate-200 disabled:text-slate-400"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
