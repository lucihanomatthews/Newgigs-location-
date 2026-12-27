import React, { useMemo, useState } from 'react';
import { Loader2, MessageSquarePlus, Search, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { formatConversationTimestamp, type ConversationSummary } from '../lib/chatTypes';

interface ChatListViewProps {
  currentUserId: string;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  loading: boolean;
  onSelectConversation: (conv: ConversationSummary) => void;
  onOpenContacts: () => void;
}

export function ChatListView({
  currentUserId,
  conversations,
  activeConversationId,
  loading,
  onSelectConversation,
  onOpenContacts,
}: ChatListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    if (!normalizedQuery) return conversations;
    return conversations.filter(
      (c) =>
        c.peer.displayName.toLowerCase().includes(normalizedQuery) ||
        c.peer.email.toLowerCase().includes(normalizedQuery) ||
        c.lastMessage.text.toLowerCase().includes(normalizedQuery)
    );
  }, [conversations, normalizedQuery]);

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header & Search */}
      <div className="shrink-0 space-y-3 border-b border-slate-100 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">Chats</h1>
            <p className="text-xs text-slate-500 tabular-nums">
              {conversations.length} {conversations.length === 1 ? 'conversation' : 'conversations'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenContacts}
            aria-label="Start new chat"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs font-semibold text-white transition hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New chat
          </button>
        </div>

        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search messages..."
            aria-label="Search messages"
            className="h-10 w-full rounded-xl bg-slate-100 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-500 outline-none transition focus:bg-slate-200/70 focus:ring-2 focus:ring-teal-600/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear message search"
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-300/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto">
        {loading && conversations.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Syncing chats...
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <MessageSquarePlus className="h-6 w-6" />
            </span>
            <p className="text-sm font-semibold text-slate-900">
              {normalizedQuery ? 'No conversations match' : 'No messages yet'}
            </p>
            <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-slate-500">
              {normalizedQuery
                ? 'Try a different keyword or contact name.'
                : 'Pick someone from your Contacts to start a real-time conversation.'}
            </p>
            {!normalizedQuery && (
              <button
                type="button"
                onClick={onOpenContacts}
                className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white transition hover:bg-teal-800"
              >
                Open Contacts
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((conv) => {
              const active = conv.conversationId === activeConversationId;
              const isMine = conv.lastMessage.senderId === currentUserId;
              return (
                <button
                  key={conv.conversationId}
                  type="button"
                  onClick={() => onSelectConversation(conv)}
                  className={`flex min-h-[72px] w-full items-center gap-3 px-4 py-3 text-left transition ${
                    active ? 'bg-teal-50/80' : 'hover:bg-slate-50 active:bg-slate-100'
                  }`}
                >
                  <Avatar name={conv.peer.displayName} src={conv.peer.photoURL} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[15px] font-semibold text-slate-900">
                        {conv.peer.displayName}
                      </p>
                      <span
                        className={`shrink-0 text-[11px] tabular-nums ${
                          conv.unreadCount > 0 ? 'font-semibold text-teal-700' : 'text-slate-400'
                        }`}
                      >
                        {formatConversationTimestamp(conv.lastMessage.createdAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={`truncate text-xs ${
                          conv.unreadCount > 0 ? 'font-medium text-slate-800' : 'text-slate-500'
                        }`}
                      >
                        {isMine ? 'You: ' : ''}
                        {conv.lastMessage.text}
                      </p>
                      {conv.unreadCount > 0 && (
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-teal-700 px-1.5 text-[11px] font-bold text-white tabular-nums">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
