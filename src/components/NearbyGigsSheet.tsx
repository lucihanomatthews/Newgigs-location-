import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  MapPin,
  Minimize2,
  Send,
  X,
} from 'lucide-react';
import type { SelectedLocation } from './GigTradeLocationPopup';

export interface NearbyGigItem {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerPhotoURL?: string;
  title: string;
  description: string;
  category: string;
  priceLabel: string;
  locationLabel: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
}

interface NearbyGigsSheetProps {
  trade: string;
  userLocation: SelectedLocation;
  serviceRows: Array<{ id: string; data: Record<string, any> }>;
  userRows: Array<{ id: string; data: Record<string, any> }>;
  appliedServiceIds: Set<string>;
  onApply: (gig: NearbyGigItem, note: string) => Promise<void>;
  onMinimize: () => void;
  onClose: () => void;
  onFocusLocation?: (loc: { lat: number; lng: number; label: string }) => void;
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

function formatPrice(d: Record<string, any>): string {
  const raw = d.price ?? d.rate ?? d.pay ?? d.amount ?? d.budget;
  if (raw === undefined || raw === null || String(raw).trim() === '') return '';
  const str = String(raw).trim();
  const currency = typeof d.currency === 'string' && d.currency.trim() ? d.currency.trim() : '$';
  if (/^[$€£R]|\/hr/i.test(str)) return str;
  return `${currency}${str}`;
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
  trade,
  userLocation,
  serviceRows,
  userRows,
  appliedServiceIds,
  onApply,
  onMinimize,
  onClose,
  onFocusLocation,
}: NearbyGigsSheetProps) {
  const [filterMode, setFilterMode] = useState<'all' | 'trade'>('all');
  const [activeGigId, setActiveGigId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

      const coords = extractCoords(d);
      const distanceKm = coords
        ? haversineKm(userLocation.lat, userLocation.lng, coords.lat, coords.lng)
        : undefined;

      list.push({
        id: row.id,
        ownerId,
        ownerName,
        ownerPhotoURL,
        title,
        description,
        category,
        priceLabel: formatPrice(d),
        locationLabel,
        lat: coords?.lat,
        lng: coords?.lng,
        distanceKm,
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
  }, [serviceRows, userRows, trade, userLocation.lat, userLocation.lng]);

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

  return (
    <section
      role="dialog"
      aria-label="Available nearby gigs"
      className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[56dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border-t border-x border-slate-200 bg-white shadow-2xl pb-[env(safe-area-inset-bottom,0px)]"
    >
      {/* Drag indicator bar */}
      <div className="flex justify-center pt-2">
        <span className="h-1 w-10 rounded-full bg-slate-200" />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          {activeGig ? (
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
              {activeGig ? activeGig.title : 'Available nearby gigs'}
            </h2>
            <p className="truncate text-[11px] text-slate-500">
              {activeGig
                ? activeGig.ownerName
                : `${visibleGigs.length} ${visibleGigs.length === 1 ? 'gig' : 'gigs'} near ${userLocation.label}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize nearby gigs"
            title="Minimize nearby gigs"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close nearby gigs"
            title="Close nearby gigs"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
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
                {activeGig.lat !== undefined && activeGig.lng !== undefined && onFocusLocation && (
                  <button
                    type="button"
                    onClick={() =>
                      onFocusLocation({
                        lat: activeGig.lat!,
                        lng: activeGig.lng!,
                        label: activeGig.locationLabel || activeGig.title,
                      })
                    }
                    className="font-semibold text-black underline underline-offset-2"
                  >
                    Show on map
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

            {appliedServiceIds.has(activeGig.id) ? (
              <div className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white">
                <CheckCircle2 className="h-4 w-4" />
                Applied
              </div>
            ) : (
              <div className="space-y-2">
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
                  Apply for this gig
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
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 transition hover:border-slate-300 hover:bg-white"
                >
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-white">
                    <SmallAvatar name={gig.ownerName} photoURL={gig.ownerPhotoURL} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveGigId(gig.id);
                          setFeedback(null);
                          setNote('');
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
                          setActiveGigId(gig.id);
                          setFeedback(null);
                          setNote('');
                        }}
                        className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        View
                      </button>
                      {applied ? (
                        <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Applied
                        </span>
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
                          Apply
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
  );
}
