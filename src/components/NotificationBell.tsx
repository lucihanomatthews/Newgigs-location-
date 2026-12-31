import React, { useEffect, useRef } from 'react';
import {
  Bell,
  ClipboardList,
  MessageSquare,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import type { AppNotificationItem } from '../hooks/useNotifications';

interface NotificationBellProps {
  notifications: AppNotificationItem[];
  unreadCount: number;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onClearAll: () => void;
  onSelectNotification: (item: AppNotificationItem) => void;
}

function formatTimeAgo(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function renderKindIcon(kind: AppNotificationItem['kind']) {
  switch (kind) {
    case 'request':
      return <UserCheck className="h-4 w-4 text-emerald-700" strokeWidth={2.2} />;
    case 'gig':
      return <Wrench className="h-4 w-4 text-emerald-700" strokeWidth={2.2} />;
    case 'vacancy':
      return <ClipboardList className="h-4 w-4 text-emerald-700" strokeWidth={2.2} />;
    case 'seeker':
      return <Users className="h-4 w-4 text-emerald-700" strokeWidth={2.2} />;
    case 'message':
      return <MessageSquare className="h-4 w-4 text-emerald-700" strokeWidth={2.2} />;
  }
}

function kindLabel(kind: AppNotificationItem['kind']): string {
  switch (kind) {
    case 'request':
      return 'Request';
    case 'gig':
      return 'New GiG';
    case 'vacancy':
      return 'Vacancy';
    case 'seeker':
      return 'New Seeker';
    case 'message':
      return 'Inbox Message';
  }
}

export function NotificationBellButton({
  unreadCount,
  open,
  onToggle,
}: Pick<NotificationBellProps, 'unreadCount' | 'open' | 'onToggle'>) {
  const hasUnread = unreadCount > 0;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={
        hasUnread
          ? `Notifications (${unreadCount} new)`
          : 'Notifications'
      }
      aria-expanded={open}
      title="Notifications"
      className={`absolute top-1/2 right-11 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full transition active:scale-95 ${
        open
          ? 'bg-emerald-50 text-emerald-700'
          : hasUnread
            ? 'text-emerald-700 hover:bg-emerald-50'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <Bell
        className={`h-[18px] w-[18px] ${hasUnread ? 'bell-dance' : ''}`}
        strokeWidth={2.2}
      />
      {hasUnread && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0.5 right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white"
        >
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </button>
  );
}

export function NotificationPopover({
  notifications,
  open,
  onClose,
  onClearAll,
  onSelectNotification,
}: Omit<NotificationBellProps, 'unreadCount' | 'onToggle'>) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleOutside = (e: MouseEvent) => {
      if (!panelRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[aria-label^="Notifications"]')) return;
      if (!panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleOutside);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="region"
      aria-label="Notifications list"
      className="pointer-events-auto mt-2 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <span className="font-display text-xs font-bold text-slate-900">
          Notifications
        </span>
        {notifications.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-semibold text-emerald-700 transition hover:underline"
          >
            Clear all
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-slate-500">
          No new requests, GiGs, vacancies, or seekers yet.
        </div>
      ) : (
        <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {notifications.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelectNotification(item)}
                className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-slate-50"
              >
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                  {renderKindIcon(item.kind)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[10px] font-semibold text-emerald-700">
                      {kindLabel(item.kind)}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {formatTimeAgo(item.createdAt)}
                    </span>
                  </div>
                  <p className="break-words text-xs font-semibold leading-snug text-slate-900">
                    {item.title}
                  </p>
                  {item.subtitle && (
                    <p className="break-words text-[11px] leading-snug text-slate-500">
                      {item.subtitle}
                    </p>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
