import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Loader2, Trash2, X } from 'lucide-react';

export interface NotificationMessageItem {
  id: string;
  kind: 'incoming' | 'update';
  title: string;
  subtitle: string;
  meta?: string;
  notes?: string;
  avatarUrl?: string;
  initials: string;
  avatarClass?: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'message';
  timestamp: string;
  unread: boolean;
  busy?: boolean;
  onAccept?: () => void;
  onDecline?: () => void;
  onSelect?: () => void;
}

interface SearchNotificationBellProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  messages: NotificationMessageItem[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onClearIds: (ids: string[]) => void;
  onClearAll: () => void;
}

function formatRelativeTime(iso: string): string {
  if (!iso) return '';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

function StatusLabel({ status }: { status: NotificationMessageItem['status'] }) {
  if (status === 'accepted') {
    return <span className="text-[11px] font-semibold text-emerald-700">Accepted</span>;
  }
  if (status === 'declined') {
    return <span className="text-[11px] font-semibold text-red-700">Declined</span>;
  }
  if (status === 'cancelled') {
    return <span className="text-[11px] font-semibold text-slate-500">Cancelled</span>;
  }
  if (status === 'message') {
    return <span className="text-[11px] font-semibold text-emerald-700">Message</span>;
  }
  return <span className="text-[11px] font-semibold text-amber-700">Pending</span>;
}

export function SearchNotificationBell({
  open,
  onToggle,
  onClose,
  messages,
  unreadCount,
  onMarkAllRead,
  onClearIds,
  onClearAll,
}: SearchNotificationBellProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, true>>({});

  useEffect(() => {
    const valid = new Set(messages.map((m) => m.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [messages]);

  useEffect(() => {
    if (!open) setSelectedIds([]);
  }, [open]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allSelected = messages.length > 0 && selectedIds.length === messages.length;
  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(messages.map((m) => m.id));
    }
  };

  const handleClearSelected = () => {
    if (selectedIds.length === 0) return;
    onClearIds(selectedIds);
    setSelectedIds([]);
  };

  const handleClearAll = () => {
    if (messages.length === 0) return;
    onClearAll();
    setSelectedIds([]);
  };

  const incomingMessages = messages.filter((m) => m.kind === 'incoming');
  const updateMessages = messages.filter((m) => m.kind === 'update');
  const pendingIncomingCount = incomingMessages.filter((m) => m.status === 'pending').length;

  const renderMessageRow = (m: NotificationMessageItem) => {
    const isSelected = selectedIds.includes(m.id);
    const imgKey = `${m.id}_${m.avatarUrl || ''}`;
    const showAvatar = Boolean(m.avatarUrl && !failedAvatars[imgKey]);
    const relTime = formatRelativeTime(m.timestamp);

    return (
      <div
        key={m.id}
        className={`flex items-start gap-2.5 px-3.5 py-3 transition ${
          isSelected
            ? 'bg-slate-100'
            : m.unread
              ? 'bg-emerald-50/45'
              : 'bg-white'
        }`}
      >
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => toggleSelect(m.id)}
          aria-label={`Select notification: ${m.title}`}
          className="mt-2 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-black"
        />

        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 text-xs font-bold text-white ${
            m.avatarClass || (m.kind === 'incoming' ? 'bg-slate-900' : 'bg-emerald-700')
          }`}
        >
          {showAvatar ? (
            <img
              src={m.avatarUrl}
              alt={m.title}
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedAvatars((prev) =>
                  prev[imgKey] ? prev : { ...prev, [imgKey]: true }
                )
              }
              className="h-full w-full object-cover"
            />
          ) : (
            <span>{m.initials}</span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                m.onSelect?.();
                if (m.kind === 'update') onClose();
              }}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate font-display text-xs font-bold text-slate-900 sm:text-sm">
                {m.title}
              </p>
              <p className="truncate text-[11px] text-slate-600">{m.subtitle}</p>
            </button>
            <div className="shrink-0 text-right">
              <StatusLabel status={m.status} />
              {relTime && (
                <p className="mt-0.5 text-[10px] text-slate-400">{relTime}</p>
              )}
            </div>
          </div>

          {m.meta && (
            <p className="mt-1 text-[11px] text-slate-600 tabular-nums">{m.meta}</p>
          )}

          {m.notes && (
            <p className="mt-1 text-[11px] leading-relaxed text-slate-700">{m.notes}</p>
          )}

          {m.kind === 'incoming' && m.status === 'pending' && (m.onAccept || m.onDecline) && (
            <div className="mt-2.5 flex items-center gap-2">
              {m.onAccept && (
                <button
                  type="button"
                  disabled={m.busy}
                  onClick={m.onAccept}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {m.busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Accept</span>
                </button>
              )}
              {m.onDecline && (
                <button
                  type="button"
                  disabled={m.busy}
                  onClick={m.onDecline}
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                >
                  Decline
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-label={
          unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
        }
        aria-expanded={open}
        className={`absolute top-1/2 right-1.5 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full transition ${
          open ? 'bg-black text-white' : 'text-slate-900 hover:bg-slate-100'
        }`}
      >
        <Bell
          className={`h-4.5 w-4.5 ${unreadCount > 0 ? 'animate-bounce' : ''}`}
          strokeWidth={2.2}
        />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-md"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {pendingIncomingCount > 0
                ? `Notifications (${pendingIncomingCount} pending)`
                : 'Notifications'}
            </h3>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Mark read</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close notifications"
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Selection & Clear Toolbar */}
          {messages.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3.5 py-2">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded border-slate-300 accent-black"
                />
                <span>{allSelected ? 'Deselect all' : 'Select all'}</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={handleClearSelected}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>
                    {selectedIds.length > 0
                      ? `Clear selected (${selectedIds.length})`
                      : 'Clear selected'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex h-8 items-center rounded-lg bg-red-600 px-2.5 text-[11px] font-semibold text-white transition hover:bg-red-700"
                >
                  Clear all
                </button>
              </div>
            </div>
          )}

          {/* Body */}
          <div className="max-h-[min(420px,62vh)] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500">
                No notifications right now.
              </div>
            ) : (
              <div>
                {incomingMessages.length > 0 && (
                  <div>
                    <div className="border-b border-slate-100 bg-slate-50 px-3.5 py-2">
                      <h4 className="font-display text-xs font-bold text-slate-900">
                        {pendingIncomingCount > 0
                          ? `Incoming requests & applications (${pendingIncomingCount})`
                          : 'Incoming requests & applications'}
                      </h4>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {incomingMessages.map(renderMessageRow)}
                    </div>
                  </div>
                )}

                {updateMessages.length > 0 && (
                  <div>
                    <div className="border-y border-slate-100 bg-slate-50 px-3.5 py-2">
                      <h4 className="font-display text-xs font-bold text-slate-900">
                        Request updates
                      </h4>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {updateMessages.map(renderMessageRow)}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
