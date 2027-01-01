import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  CheckSquare,
  ClipboardList,
  MessageSquare,
  Square,
  Trash2,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type { AppNotificationItem } from '../hooks/useNotifications';

interface NotificationBellProps {
  notifications: AppNotificationItem[];
  unreadCount: number;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onClearAll: () => void;
  onClearSelected: (ids: string[]) => void;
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
    case 'business':
      return <Building2 className="h-4 w-4 text-emerald-700" strokeWidth={2.2} />;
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
    case 'business':
      return 'New Business';
  }
}

export function NotificationBellButton({
  unreadCount,
  open,
  onToggle,
  className,
}: Pick<NotificationBellProps, 'unreadCount' | 'open' | 'onToggle'> & { className?: string }) {
  const hasUnread = unreadCount > 0;
  const defaultClass =
    'absolute top-1/2 right-11 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full transition active:scale-95';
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
      className={`${className || defaultClass} ${
        open
          ? '!border-emerald-400 !bg-emerald-50 !text-emerald-700'
          : hasUnread
            ? '!border-emerald-400 !bg-emerald-50 !text-emerald-700 ring-2 ring-emerald-400/50 hover:!bg-emerald-100'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <Bell
        className={`h-[18px] w-[18px] ${hasUnread ? 'bell-dance text-emerald-700' : ''}`}
        strokeWidth={2.2}
      />
      {hasUnread && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white"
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
  onClearSelected,
  onSelectNotification,
}: Omit<NotificationBellProps, 'unreadCount' | 'onToggle'>) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Reset selection state when closed or when list becomes empty
  useEffect(() => {
    if (!open || notifications.length === 0) {
      setSelectMode(false);
      setSelectedIds([]);
    }
  }, [open, notifications.length]);

  // Keep selectedIds synced with still-existing notifications
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.length === 0) return prev;
      const valid = new Set(notifications.map((n) => n.id));
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [notifications]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectMode) {
          setSelectMode(false);
          setSelectedIds([]);
        } else {
          onClose();
        }
      }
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
  }, [open, onClose, selectMode]);

  if (!open) return null;

  const selectedSet = new Set(selectedIds);
  const allSelected =
    notifications.length > 0 && selectedIds.length === notifications.length;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(notifications.map((n) => n.id));
    }
  };

  const handleConfirmClearSelected = () => {
    if (selectedIds.length === 0) return;
    onClearSelected(selectedIds);
    setSelectedIds([]);
    setSelectMode(false);
  };

  return (
    <div
      ref={panelRef}
      role="region"
      aria-label="Notifications list"
      className="pointer-events-auto mt-2 w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <span className="font-display text-xs font-bold text-slate-900">
          Notifications
        </span>
        {notifications.length > 0 && (
          <div className="flex items-center gap-3">
            {selectMode ? (
              <>
                <button
                  type="button"
                  onClick={handleConfirmClearSelected}
                  disabled={selectedIds.length === 0}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 transition hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>
                    Clear{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(false);
                    setSelectedIds([]);
                  }}
                  className="text-[11px] font-semibold text-slate-600 transition hover:text-slate-900 hover:underline"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setSelectMode(true)}
                  className="text-[11px] font-semibold text-slate-600 transition hover:text-slate-900 hover:underline"
                >
                  Select
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectMode(false);
                    setSelectedIds([]);
                    onClearAll();
                  }}
                  className="text-[11px] font-semibold text-emerald-700 transition hover:underline"
                >
                  Clear all
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {selectMode && notifications.length > 0 && (
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-1.5">
          <button
            type="button"
            onClick={handleToggleSelectAll}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 transition hover:text-emerald-700"
          >
            {allSelected ? (
              <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Square className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{allSelected ? 'Deselect all' : 'Select all'}</span>
          </button>
          <span className="text-[10px] font-medium text-slate-500">
            {selectedIds.length} selected
          </span>
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-slate-500">
          No new messages, requests, GiGs, vacancies, or seekers yet.
        </div>
      ) : (
        <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
          {notifications.map((item) => {
            const isSelected = selectedSet.has(item.id);
            return (
              <li
                key={item.id}
                className={`group flex items-stretch transition ${
                  isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (selectMode) {
                      toggleItem(item.id);
                    } else {
                      onSelectNotification(item);
                    }
                  }}
                  className="flex min-w-0 flex-1 items-start gap-2.5 px-4 py-3 text-left"
                >
                  {selectMode && (
                    <span className="mt-1.5 shrink-0">
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-300" />
                      )}
                    </span>
                  )}
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50">
                    {renderKindIcon(item.kind)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700">
                        {item.unread && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                          />
                        )}
                        <span>{kindLabel(item.kind)}</span>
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
                {!selectMode && (
                  <button
                    type="button"
                    aria-label={`Clear notification: ${item.title}`}
                    title="Clear notification"
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearSelected([item.id]);
                    }}
                    className="flex w-9 shrink-0 items-center justify-center text-slate-300 transition hover:bg-red-50 hover:text-red-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
