import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';

export interface BellNotification {
  id: string;
  title: string;
  subtitle: string;
  status?: 'pending' | 'accepted' | 'declined' | 'cancelled';
  timestamp: string;
  unread: boolean;
  onSelect?: () => void;
}

interface FloatingNotificationBellProps {
  notifications: BellNotification[];
  unreadCount: number;
  onMarkAllRead: () => void;
}

const BELL_SIZE = 50;
const EDGE_MARGIN = 12;
const BOTTOM_SAFE = 80;
const STORAGE_KEY = 'casually_bell_pos';

interface Point {
  x: number;
  y: number;
}

function clampPosition(pos: Point): Point {
  if (typeof window === 'undefined') return pos;
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BELL_SIZE - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BELL_SIZE - BOTTOM_SAFE);
  return {
    x: Math.min(Math.max(EDGE_MARGIN, pos.x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, pos.y), maxY),
  };
}

function getDefaultPosition(): Point {
  if (typeof window === 'undefined') return { x: 24, y: 120 };
  return clampPosition({
    x: window.innerWidth - BELL_SIZE - 16,
    y: window.innerHeight - BELL_SIZE - 88,
  });
}

function loadSavedPosition(): Point {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
        return clampPosition({ x: parsed.x, y: parsed.y });
      }
    }
  } catch {}
  return getDefaultPosition();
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

export function FloatingNotificationBell({
  notifications,
  unreadCount,
  onMarkAllRead,
}: FloatingNotificationBellProps) {
  const [pos, setPos] = useState<Point>(() => loadSavedPosition());
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const bellRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const handleResize = () => setPos((prev) => clampPosition(prev));
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        panelRef.current &&
        !panelRef.current.contains(target) &&
        bellRef.current &&
        !bellRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('pointerdown', handleOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('pointerdown', handleOutside);
    };
  }, [open]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      setDragging(true);
    }
    setPos(clampPosition({ x: drag.originX + dx, y: drag.originY + dy }));
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    setDragging(false);

    if (!drag.moved) {
      setOpen((prev) => !prev);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    } catch {}
  };

  const isLowerHalf =
    typeof window !== 'undefined' ? pos.y > window.innerHeight * 0.5 : true;
  const isRightHalf =
    typeof window !== 'undefined' ? pos.x > window.innerWidth * 0.5 : true;

  const panelWidth =
    typeof window !== 'undefined' ? Math.min(316, window.innerWidth - 24) : 300;
  const panelLeft =
    typeof window !== 'undefined'
      ? Math.max(
          12,
          Math.min(
            isRightHalf ? pos.x + BELL_SIZE - panelWidth : pos.x,
            window.innerWidth - panelWidth - 12
          )
        )
      : 12;
  const panelTop =
    typeof window !== 'undefined'
      ? isLowerHalf
        ? undefined
        : Math.min(pos.y + BELL_SIZE + 10, window.innerHeight - 240)
      : undefined;
  const panelBottom =
    typeof window !== 'undefined' && isLowerHalf
      ? Math.max(BOTTOM_SAFE, window.innerHeight - pos.y + 10)
      : undefined;

  return (
    <>
      <button
        ref={bellRef}
        type="button"
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread). Drag to move.`
            : 'Notifications. Drag to move.'
        }
        aria-expanded={open}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{
          transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        }}
        className={`fixed top-0 left-0 z-50 flex h-[50px] w-[50px] touch-none select-none items-center justify-center rounded-full bg-black text-white shadow-[0_14px_30px_-8px_rgba(15,23,42,0.45)] ring-2 ring-white transition-shadow hover:bg-slate-800 ${
          dragging ? 'scale-105 cursor-grabbing shadow-2xl' : 'cursor-grab'
        }`}
      >
        <Bell className="h-5 w-5" strokeWidth={2.2} />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Notifications"
          style={{
            width: `${panelWidth}px`,
            left: `${panelLeft}px`,
            ...(panelTop !== undefined ? { top: `${panelTop}px` } : {}),
            ...(panelBottom !== undefined ? { bottom: `${panelBottom}px` } : {}),
          }}
          className="fixed z-50 flex max-h-[min(360px,55vh)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Notifications
            </h3>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Mark read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No notifications yet.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {notifications.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        n.onSelect?.();
                        setOpen(false);
                      }}
                      className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-slate-50 ${
                        n.unread ? 'bg-emerald-50/50' : ''
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          n.unread ? 'bg-emerald-600' : 'bg-slate-200'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900">
                          {n.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                          {n.subtitle}
                        </p>
                        <p className="mt-1 text-[10px] font-medium text-slate-400">
                          {[
                            n.status
                              ? n.status.charAt(0).toUpperCase() + n.status.slice(1)
                              : '',
                            formatRelativeTime(n.timestamp),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  );
}
