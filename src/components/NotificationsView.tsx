import React, { useMemo } from 'react';
import { Bell, Building2, MessageSquare, Zap } from 'lucide-react';
import { formatConversationTimestamp, type BoardPost, type ConversationSummary } from '../lib/chatTypes';

interface NotificationsViewProps {
  conversations: ConversationSummary[];
  boardPosts: BoardPost[];
  onOpenChat: (peerId: string) => void;
  onOpenBoard: (kind: 'vacancy' | 'gig') => void;
}

interface NotificationItem {
  id: string;
  type: 'message' | 'gig' | 'vacancy';
  title: string;
  body: string;
  createdAt: string;
  unread?: boolean;
  onClick: () => void;
}

export function NotificationsView({
  conversations,
  boardPosts,
  onOpenChat,
  onOpenBoard,
}: NotificationsViewProps) {
  const items = useMemo<NotificationItem[]>(() => {
    const list: NotificationItem[] = [];

    for (const conv of conversations) {
      if (conv.unreadCount > 0) {
        list.push({
          id: `msg_${conv.conversationId}`,
          type: 'message',
          title: `${conv.peer.displayName} sent ${conv.unreadCount === 1 ? 'a message' : `${conv.unreadCount} messages`}`,
          body: conv.lastMessage.text,
          createdAt: conv.lastMessage.createdAt,
          unread: true,
          onClick: () => onOpenChat(conv.peer.id),
        });
      }
    }

    for (const post of boardPosts.slice(0, 12)) {
      list.push({
        id: `post_${post.id}`,
        type: post.kind,
        title: post.kind === 'gig' ? `New gig: ${post.title}` : `New vacancy: ${post.title}`,
        body: [post.posterName, post.location, post.pay].filter(Boolean).join(' · '),
        createdAt: post.createdAt,
        unread: false,
        onClick: () => onOpenBoard(post.kind),
      });
    }

    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [conversations, boardPosts, onOpenChat, onOpenBoard]);

  return (
    <div className="flex h-full flex-col bg-transparent">
      <div className="shrink-0 border-b border-slate-300/60 bg-white/80 px-4 pt-4 pb-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto max-w-2xl">
          <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Notifications
          </h1>
          <p className="text-xs text-slate-600 tabular-nums">
            {items.length} {items.length === 1 ? 'update' : 'updates'}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mx-auto max-w-2xl">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/70 bg-white/82 px-6 py-16 text-center backdrop-blur-md">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-black">
                <Bell className="h-6 w-6" />
              </span>
              <p className="text-sm font-semibold text-slate-900">All caught up</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-600">
                Unread messages and newly posted GiGs or Vacancies will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 overflow-hidden rounded-2xl border border-white/70 bg-white/85 backdrop-blur-md">
              {items.map((item) => {
                const Icon =
                  item.type === 'message'
                    ? MessageSquare
                    : item.type === 'gig'
                      ? Zap
                      : Building2;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={item.onClick}
                    className={`flex min-h-[68px] w-full items-start gap-3 px-4 py-3.5 text-left transition hover:bg-white/95 ${
                      item.unread ? 'bg-teal-50/75' : ''
                    }`}
                  >
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-black">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                          {formatConversationTimestamp(item.createdAt)}
                        </span>
                      </div>
                      {item.body && (
                        <p className="mt-0.5 truncate text-xs text-slate-600">{item.body}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
