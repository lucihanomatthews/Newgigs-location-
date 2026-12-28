import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  MapPin,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react';
import type { SelectedLocation } from './GigTradeLocationPopup';
import { formatGigPrice, type UserCurrencyInfo } from '../lib/currency';

export interface NearbyGigItem {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhotoURL?: string;
  title: string;
  description: string;
  category: string;
  rawPrice?: string;
  priceLabel: string;
  locationLabel: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  createdAt?: string;
}

interface NearbyGigsSheetProps {
  currency: UserCurrencyInfo;
  trade: string;
  userLocation: SelectedLocation;
  serviceRows: Array<{ id: string; data: Record<string, any> }>;
  userRows: Array<{ id: string; data: Record<string, any> }>;
  geocodedCoords?: Record<string, { lat: number; lng: number }>;
  currentUserId?: string;
  canManageGigs?: boolean;
  appliedServiceIds: Set<string>;
  rejectedServiceIds?: Set<string>;
  onApply: (gig: NearbyGigItem, note: string) => Promise<void>;
  onUnapply?: (gig: NearbyGigItem) => Promise<void>;
  onViewGigDetails?: (gig: NearbyGigItem) => void;
  onEditGig?: (gig: NearbyGigItem) => void;
  onDeleteGig?: (gigId: string) => Promise<void> | void;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  onFocusLocation?: (loc: { lat: number; lng: number; label: string }) => void;
  onPlaySound?: () => void;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'G').slice(0, 2).toUpperCase();
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function extractCoords(d: Record<string, any>): { lat: number; lng: number } | null {
  const pairs: Array<[any, any]> = [
    [d.lat, d.lng],
    [d.latitude, d.longitude],
    [d.locationLat, d.locationLng],
    [d.coords?.lat, d.coords?.lng],
    [d.coordinates?.lat, d.coordinates?.lng],
    [d.location?.lat, d.location?.lng],
  ];
  for (const [rawLat, rawLng] of pairs) {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return { lat, lng };
    }
  }
  return null;
}

function formatPrice(d: Record<string, any>, currency: UserCurrencyInfo): string {
  const raw = d.price ?? d.rate ?? d.pay ?? d.amount ?? d.budget;
  return formatGigPrice(raw, currency);
}

function SmallAvatar({ name, photoURL }: { name: string; photoURL?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [photoURL]);

  if (photoURL && !failed) {
    return (
      <img
        src={photoURL}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full rounded-full object-cover"
      />
    );
  }
  return (
    <span className="flex h-full w-full items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
      {getInitials(name)}
    </span>
  );
}

export function NearbyGigsSheet({
  currency,
  trade,
  userLocation,
  serviceRows,
  userRows,
  geocodedCoords,
  currentUserId = '',
  canManageGigs = false,
  appliedServiceIds,
  rejectedServiceIds,
  onApply,
  onUnapply,
  onViewGigDetails,
  onEditGig,
  onDeleteGig,
  isOpen,
  onToggleOpen,
  onFocusLocation,
  onPlaySound,
}: NearbyGigsSheetProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'trade'>('all');
  const [activeGigId, setActiveGigId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [locatingGigId, setLocatingGigId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartYRef = useRef<number | null>(null);
  const didDragRef = useRef(false);

  const gigs = useMemo<NearbyGigItem[]>(() => {
    const profileMap = new Map<string, { name: string; photoURL?: string }>();
    for (const row of userRows) {
      const d = row.data || {};
      const name =
        (typeof d.displayName === 'string' && d.displayName.trim()) ||
        (typeof d.email === 'string' && d.email.split('@')[0]) ||
        'Gig owner';
      const photoURL =
        typeof d.photoURL === 'string' && d.photoURL.trim() ? d.photoURL.trim() : undefined;
      profileMap.set(row.id, { name, photoURL });
    }

    const list: NearbyGigItem[] = [];
    for (const row of serviceRows) {
      const d = row.data || {};
      const rt = String(d.recordType || '').toLowerCase();
      if (rt === 'vacancy' || rt === 'chat_message') continue;
      const status = String(d.status || '').toLowerCase();
      if (
        status === 'closed' ||
        status === 'completed' ||
        status === 'unavailable' ||
        status === 'filled' ||
        d.available === false
      ) {
        continue;
      }

      const ownerId =
        (typeof d.userId === 'string' && d.userId.trim()) ||
        (typeof d.ownerId === 'string' && d.ownerId.trim()) ||
        '';
      const profile = ownerId ? profileMap.get(ownerId) : undefined;
      const ownerName =
        profile?.name ||
        (typeof d.posterName === 'string' && d.posterName.trim()) ||
        'Gig owner';
      const ownerPhotoURL =
        profile?.photoURL ||
        (typeof d.posterPhotoURL === 'string' && d.posterPhotoURL.trim()
          ? d.posterPhotoURL.trim()
          : undefined);

      const category =
        (typeof d.category === 'string' && d.category.trim()) ||
        (typeof d.trade === 'string' && d.trade.trim()) ||
        (typeof d.gigType === 'string' && d.gigType.trim()) ||
        (typeof d.serviceType === 'string' && d.serviceType.trim()) ||
        'General gig';

      const title =
        (typeof d.title === 'string' && d.title.trim()) ||
        (typeof d.serviceName === 'string' && d.serviceName.trim()) ||
        (typeof d.name === 'string' && d.name.trim()) ||
        (typeof d.gigTitle === 'string' && d.gigTitle.trim()) ||
        category;

      const description =
        (typeof d.description === 'string' && d.description.trim()) ||
        (typeof d.details === 'string' && d.details.trim()) ||
        (typeof d.notes === 'string' && d.notes.trim()) ||
        (typeof d.summary === 'string' && d.summary.trim()) ||
        '';

      const locationLabel =
        (typeof d.locationLabel === 'string' && d.locationLabel.trim()) ||
        (typeof d.locationName === 'string' && d.locationName.trim()) ||
        (typeof d.address === 'string' && d.address.trim()) ||
        (typeof d.city === 'string' && d.city.trim()) ||
        (typeof d.area === 'string' && d.area.trim()) ||
        (typeof d.location === 'string' && d.location.trim()) ||
        '';

      const coords = extractCoords(d) || geocodedCoords?.[row.id] || null;
      const distanceKm = coords
        ? haversineKm(userLocation.lat, userLocation.lng, coords.lat, coords.lng)
        : undefined;

      const rawVal = d.price ?? d.rate ?? d.pay ?? d.amount ?? d.budget;
      list.push({
        id: row.id,
        ownerId,
        ownerName,
        ownerPhotoURL,
        title,
        description,
        category,
        rawPrice: rawVal !== undefined && rawVal !== null ? String(rawVal) : '',
        priceLabel: formatPrice(d, currency),
        locationLabel,
        lat: coords?.lat,
        lng: coords?.lng,
        distanceKm,
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : undefined,
      });
    }

    const tradeNeedle = trade.toLowerCase().trim();
    list.sort((a, b) => {
      const aMatch =
        tradeNeedle &&
        (a.category.toLowerCase().includes(tradeNeedle.split(' ')[0]) ||
          a.title.toLowerCase().includes(tradeNeedle.split(' ')[0]));
      const bMatch =
        tradeNeedle &&
        (b.category.toLowerCase().includes(tradeNeedle.split(' ')[0]) ||
          b.title.toLowerCase().includes(tradeNeedle.split(' ')[0]));

      if (a.distanceKm !== undefined && b.distanceKm !== undefined) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.distanceKm !== undefined) return -1;
      if (b.distanceKm !== undefined) return 1;
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      return a.title.localeCompare(b.title);
    });

    return list;
  }, [serviceRows, userRows, geocodedCoords, trade, userLocation.lat, userLocation.lng, currency]);

  const matchingTradeCount = useMemo(() => {
    const keyword = trade.toLowerCase().trim().split(' ')[0];
    if (!keyword) return 0;
    return gigs.filter(
      (g) =>
        g.category.toLowerCase().includes(keyword) || g.title.toLowerCase().includes(keyword)
    ).length;
  }, [gigs, trade]);

  const visibleGigs = useMemo(() => {
    if (filterMode === 'all' || !trade) return gigs;
    const keyword = trade.toLowerCase().trim().split(' ')[0];
    return gigs.filter(
      (g) =>
        g.category.toLowerCase().includes(keyword) || g.title.toLowerCase().includes(keyword)
    );
  }, [gigs, filterMode, trade]);

  const activeGig = useMemo(
    () => gigs.find((g) => g.id === activeGigId) || null,
    [gigs, activeGigId]
  );

  const handleApplyClick = async (gig: NearbyGigItem) => {
    setSubmittingId(gig.id);
    setFeedback(null);
    try {
      await onApply(gig, note.trim());
      setNote('');
      setFeedback({ type: 'ok', text: 'Application sent to the gig owner.' });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Could not submit application right now.',
      });
    } finally {
      setSubmittingId(null);
    }
  };

  const handleUnapplyClick = async (gig: NearbyGigItem) => {
    if (!onUnapply) return;
    onPlaySound?.();
    setSubmittingId(gig.id);
    setFeedback(null);
    try {
      await onUnapply(gig);
      setFeedback({ type: 'ok', text: 'Unapplied from this gig.' });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        text: err?.message || 'Could not unapply right now.',
      });
    } finally {
      setSubmittingId(null);
    }
  };

  const handleViewGigOnMap = async (gig: NearbyGigItem) => {
    if (!onFocusLocation) return;
    onPlaySound?.();
    const label = gig.locationLabel ? `${gig.title} · ${gig.locationLabel}` : gig.title;
    if (
      typeof gig.lat === 'number' &&
      typeof gig.lng === 'number' &&
      Number.isFinite(gig.lat) &&
      Number.isFinite(gig.lng) &&
      (gig.lat !== 0 || gig.lng !== 0)
    ) {
      onFocusLocation({ lat: gig.lat, lng: gig.lng, label });
      return;
    }

    if (gig.locationLabel.trim()) {
      setLocatingGigId(gig.id);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(
            gig.locationLabel.trim()
          )}`,
          { headers: { Accept: 'application/json' } }
        );
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items) && items[0]) {
            const lat = Number(items[0].lat);
            const lng = Number(items[0].lon);
            if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
              onFocusLocation({ lat, lng, label });
              return;
            }
          }
        }
      } catch {}
      finally {
        setLocatingGigId(null);
      }
    }

    onFocusLocation({
      lat: userLocation.lat,
      lng: userLocation.lng,
      label,
    });
  };

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartYRef.current = e.clientY;
    didDragRef.current = false;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    if (Math.abs(delta) > 6) {
      didDragRef.current = true;
    }
    if (isOpen) {
      setDragOffsetY(Math.max(0, Math.min(delta, 360)));
    } else {
      setDragOffsetY(Math.min(0, Math.max(delta, -260)));
    }
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const delta = e.clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    setIsDragging(false);
    setDragOffsetY(0);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}

    if (isOpen) {
      if (delta > 50 || !didDragRef.current) {
        onToggleOpen(false);
      }
    } else {
      if (delta < -35 || !didDragRef.current) {
        onToggleOpen(true);
      }
    }
  };

  return (
    <div
      onClick={() => {
        if (isOpen) onToggleOpen(false);
      }}
      className={`fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-[35] flex items-end justify-center transition-all duration-300 ${
        isOpen
          ? 'pointer-events-auto bg-slate-950/25 backdrop-blur-md'
          : 'pointer-events-none bg-transparent backdrop-blur-none'
      }`}
    >
      <section
        role="dialog"
        aria-label="Available nearby gigs"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translateY(${dragOffsetY}px)`,
        }}
        className={`pointer-events-auto mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border-t border-x border-white/60 bg-white/85 shadow-2xl backdrop-blur-xl ${
          isDragging ? '' : 'transition-all duration-300 ease-out'
        } ${isOpen ? 'max-h-[58dvh] pb-4' : 'max-h-[72px] pb-5'}`}
      >
        {/* Slide handle + header */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          className="cursor-grab touch-none select-none active:cursor-grabbing"
        >
          {/* Drag indicator bar */}
          <div className="flex justify-center pt-2.5 pb-1">
            <span className="h-1.5 w-12 rounded-full bg-slate-400/70" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 px-4 py-2">
            <div className="flex min-w-0 items-center gap-2">
              {isOpen && activeGig ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveGigId(null);
                    setFeedback(null);
                    setNote('');
                  }}
                  aria-label="Back to gigs list"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              ) : (
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-black text-white">
                  <Briefcase className="h-3.5 w-3.5" />
                </span>
              )}
              <div className="min-w-0">
                <h2 className="truncate font-display text-sm font-bold text-slate-900">
                  {isOpen && activeGig ? activeGig.title : 'Available nearby gigs'}
                </h2>
                {isOpen && (
                  <p className="truncate text-[11px] text-slate-500">
                    {activeGig
                      ? activeGig.ownerName
                      : `${visibleGigs.length} ${visibleGigs.length === 1 ? 'gig' : 'gigs'} near ${userLocation.label}`}
                  </p>
                )}
              </div>
            </div>

            {!isOpen && (
              <span className="shrink-0 rounded-full bg-slate-900/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-800 tabular-nums">
                {visibleGigs.length}
              </span>
            )}
          </div>
        </div>

      {/* Filter tabs when browsing list */}
      {!activeGig && matchingTradeCount > 0 && (
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-100 px-4 py-2">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              filterMode === 'all'
                ? 'bg-black text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({gigs.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('trade')}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              filterMode === 'trade'
                ? 'bg-black text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {trade} ({matchingTradeCount})
          </button>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {activeGig ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-slate-200">
                <SmallAvatar name={activeGig.ownerName} photoURL={activeGig.ownerPhotoURL} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-900">{activeGig.ownerName}</p>
                <p className="truncate text-[11px] text-slate-500">{activeGig.category}</p>
              </div>
              {activeGig.priceLabel && (
                <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-900 tabular-nums">
                  {activeGig.priceLabel}
                </span>
              )}
            </div>

            {(activeGig.locationLabel || activeGig.distanceKm !== undefined) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                <span className="flex min-w-0 items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span className="truncate">
                    {activeGig.locationLabel || 'Location pinned'}
                    {activeGig.distanceKm !== undefined
                      ? ` · ${activeGig.distanceKm < 1 ? `${Math.round(activeGig.distanceKm * 1000)} m` : `${activeGig.distanceKm.toFixed(1)} km`} away`
                      : ''}
                  </span>
                </span>
                {onFocusLocation && (
                  <button
                    type="button"
                    disabled={locatingGigId === activeGig.id}
                    onClick={() => void handleViewGigOnMap(activeGig)}
                    aria-label="View gig post on map at exact location"
                    title="View on map"
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-black px-2.5 text-[11px] font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {locatingGigId === activeGig.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <MapPin className="h-3 w-3" />
                    )}
                    <span>Map</span>
                  </button>
                )}
              </div>
            )}

            {activeGig.description && (
              <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
                {activeGig.description}
              </p>
            )}

            {feedback && (
              <p
                className={`rounded-xl px-3 py-2 text-xs font-medium ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {feedback.text}
              </p>
            )}

            {canManageGigs && currentUserId && activeGig.ownerId === currentUserId ? (
              <div className="flex items-center gap-2 pt-1">
                {onEditGig && (
                  <button
                    type="button"
                    onClick={() => {
                      onPlaySound?.();
                      onEditGig(activeGig);
                    }}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit gig post
                  </button>
                )}
                {onDeleteGig && (
                  confirmDeleteId === activeGig.id ? (
                    <button
                      type="button"
                      disabled={deletingId === activeGig.id}
                      onClick={async () => {
                        onPlaySound?.();
                        setDeletingId(activeGig.id);
                        try {
                          await onDeleteGig(activeGig.id);
                          setActiveGigId(null);
                          setConfirmDeleteId(null);
                        } finally {
                          setDeletingId(null);
                        }
                      }}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                    >
                      {deletingId === activeGig.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Confirm delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onPlaySound?.();
                        setConfirmDeleteId(activeGig.id);
                      }}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 transition hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete post
                    </button>
                  )
                )}
              </div>
            ) : appliedServiceIds.has(activeGig.id) ? (
              <button
                type="button"
                disabled={submittingId === activeGig.id}
                onClick={() => void handleUnapplyClick(activeGig)}
                title="Click to unapply from this gig"
                className="group flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white transition hover:bg-red-600 disabled:opacity-60"
              >
                {submittingId === activeGig.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 group-hover:hidden" />
                )}
                <span className="group-hover:hidden">Applied (tap to unapply)</span>
                <span className="hidden group-hover:inline">Unapply</span>
              </button>
            ) : (
              <div className="space-y-2">
                {rejectedServiceIds?.has(activeGig.id) && (
                  <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                    Your previous request was rejected. You can apply again.
                  </p>
                )}
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional short note for the gig owner..."
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
                />
                <button
                  type="button"
                  disabled={submittingId === activeGig.id}
                  onClick={() => void handleApplyClick(activeGig)}
                  className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {submittingId === activeGig.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {rejectedServiceIds?.has(activeGig.id) ? 'Apply again' : 'Apply for this gig'}
                </button>
              </div>
            )}
          </div>
        ) : visibleGigs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <Briefcase className="h-7 w-7 text-slate-300" />
            <p className="mt-2 text-xs font-semibold text-slate-700">
              No available gigs found right now
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              New gigs posted near you will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleGigs.map((gig) => {
              const applied = appliedServiceIds.has(gig.id);
              return (
                <div
                  key={gig.id}
                  className="flex items-start gap-3 rounded-xl border border-white/70 bg-white/75 p-3 shadow-xs backdrop-blur-sm transition hover:border-slate-300 hover:bg-white/95"
                >
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-white">
                    <SmallAvatar name={gig.ownerName} photoURL={gig.ownerPhotoURL} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (onViewGigDetails) {
                            onPlaySound?.();
                            onViewGigDetails(gig);
                          } else {
                            setActiveGigId(gig.id);
                            setFeedback(null);
                            setNote('');
                          }
                        }}
                        className="min-w-0 text-left"
                      >
                        <p className="truncate text-xs font-bold text-slate-900 hover:underline">
                          {gig.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {gig.ownerName} · {gig.category}
                        </p>
                      </button>
                      {gig.priceLabel && (
                        <span className="shrink-0 text-xs font-bold text-slate-900 tabular-nums">
                          {gig.priceLabel}
                        </span>
                      )}
                    </div>

                    {(gig.locationLabel || gig.distanceKm !== undefined) && (
                      <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3 shrink-0 text-black" />
                        <span className="truncate">
                          {gig.locationLabel || 'Nearby'}
                          {gig.distanceKm !== undefined
                            ? ` · ${gig.distanceKm < 1 ? `${Math.round(gig.distanceKm * 1000)} m` : `${gig.distanceKm.toFixed(1)} km`}`
                            : ''}
                        </span>
                      </p>
                    )}

                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (onViewGigDetails) {
                            onPlaySound?.();
                            onViewGigDetails(gig);
                          } else {
                            setActiveGigId(gig.id);
                            setFeedback(null);
                            setNote('');
                          }
                        }}
                        className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        View
                      </button>
                      {canManageGigs && currentUserId && gig.ownerId === currentUserId ? (
                        <>
                          {onEditGig && (
                            <button
                              type="button"
                              onClick={() => {
                                onPlaySound?.();
                                onEditGig(gig);
                              }}
                              className="inline-flex h-7 items-center gap-1 rounded-lg bg-black px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          )}
                          {onDeleteGig && (
                            confirmDeleteId === gig.id ? (
                              <button
                                type="button"
                                disabled={deletingId === gig.id}
                                onClick={async () => {
                                  onPlaySound?.();
                                  setDeletingId(gig.id);
                                  try {
                                    await onDeleteGig(gig.id);
                                    setConfirmDeleteId(null);
                                  } finally {
                                    setDeletingId(null);
                                  }
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-red-600 px-2.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                              >
                                {deletingId === gig.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onPlaySound?.();
                                  setConfirmDeleteId(gig.id);
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            )
                          )}
                        </>
                      ) : applied ? (
                        <button
                          type="button"
                          disabled={submittingId === gig.id}
                          onClick={() => void handleUnapplyClick(gig)}
                          title="Click to unapply"
                          className="group inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                        >
                          {submittingId === gig.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3 group-hover:hidden" />
                          )}
                          <span className="group-hover:hidden">Applied</span>
                          <span className="hidden group-hover:inline">Unapply</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={submittingId === gig.id}
                          onClick={() => void handleApplyClick(gig)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-black px-2.5 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                        >
                          {submittingId === gig.id && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          {rejectedServiceIds?.has(gig.id) ? 'Apply again' : 'Apply'}
                        </button>
                      )}
                      {onFocusLocation && (
                        <button
                          type="button"
                          disabled={locatingGigId === gig.id}
                          onClick={() => void handleViewGigOnMap(gig)}
                          aria-label={`View ${gig.title} on map`}
                          title="View gig on map"
                          className="ml-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-black shadow-xs transition hover:border-black hover:bg-slate-50 active:scale-95 disabled:opacity-60"
                        >
                          {locatingGigId === gig.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <MapPin className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      </section>
    </div>
  );
}
