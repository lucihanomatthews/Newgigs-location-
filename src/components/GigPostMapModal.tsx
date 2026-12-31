import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Globe,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  Send,
  Wrench,
  X,
} from 'lucide-react';
import type { GigListing } from './GigsView';
import type { GigApplicationRequest } from './GigRequestPopup';
import { formatCurrencyText } from '../lib/currency';
import { useUserCurrency } from '../hooks/useUserCurrency';
import {
  maskSensitivePrivateText,
  normalizeSafeWebsiteHref,
} from '../lib/privacyAndSafety';

interface LatLng {
  lat: number;
  lng: number;
}

interface PreviewRouteStats {
  coords: LatLng[];
  distanceKm: number;
  durationMin: number;
  isRoadRoute: boolean;
}

interface GigPostMapModalProps {
  open: boolean;
  gigs: GigListing[];
  initialGigId?: string | null;
  userId: string;
  requests: GigApplicationRequest[];
  onlineUsers?: Record<string, boolean>;
  onClose: () => void;
  onApplyGig: (gig: GigListing) => void;
  onInspectWaiting?: (req: GigApplicationRequest, gig: GigListing) => void;
}

const GEOCODE_CACHE = new Map<string, LatLng | null>();

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinLng *
      sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

async function geocodeCandidate(query: string, signal: AbortSignal): Promise<LatLng | null> {
  const clean = query.trim();
  if (!clean) return null;
  const cacheKey = clean.toLowerCase();
  if (GEOCODE_CACHE.has(cacheKey)) {
    return GEOCODE_CACHE.get(cacheKey) || null;
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      clean
    )}&limit=1&accept-language=en`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = Number(data[0]?.lat);
        const lng = Number(data[0]?.lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const found = { lat, lng };
          GEOCODE_CACHE.set(cacheKey, found);
          return found;
        }
      }
    }
  } catch {
    if (signal.aborted) return null;
  }

  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      clean
    )}&limit=1&lang=en`;
    const res = await fetch(photonUrl, { signal });
    if (res.ok) {
      const data = await res.json();
      const coords = data?.features?.[0]?.geometry?.coordinates;
      const lng = Array.isArray(coords) ? Number(coords[0]) : NaN;
      const lat = Array.isArray(coords) ? Number(coords[1]) : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        const found = { lat, lng };
        GEOCODE_CACHE.set(cacheKey, found);
        return found;
      }
    }
  } catch {
    if (signal.aborted) return null;
  }

  GEOCODE_CACHE.set(cacheKey, null);
  return null;
}

async function resolveGigCoords(gig: GigListing, signal: AbortSignal): Promise<LatLng | null> {
  if (typeof gig.lat === 'number' && typeof gig.lng === 'number') {
    return { lat: gig.lat, lng: gig.lng };
  }
  const combined = [gig.address || '', gig.location || '']
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
  const candidates = Array.from(
    new Set(
      [combined, gig.address || '', gig.location || '']
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
  for (const candidate of candidates) {
    if (signal.aborted) return null;
    const found = await geocodeCandidate(candidate, signal);
    if (found) return found;
  }
  return null;
}

async function fetchRoadPreview(
  from: LatLng,
  to: LatLng,
  signal: AbortSignal
): Promise<PreviewRouteStats> {
  const endpoints = [
    'https://router.project-osrm.org/route/v1/driving',
    'https://routing.openstreetmap.de/routed-car/route/v1/driving',
  ];
  for (const base of endpoints) {
    if (signal.aborted) break;
    try {
      const res = await fetch(
        `${base}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`,
        { signal }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const route = data?.routes?.[0];
      const rawCoords = route?.geometry?.coordinates;
      if (Array.isArray(rawCoords) && rawCoords.length >= 2) {
        const coords = rawCoords
          .map((pt: any) => ({ lat: Number(pt[1]), lng: Number(pt[0]) }))
          .filter((p: LatLng) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (coords.length >= 2) {
          return {
            coords,
            distanceKm: Number(route.distance || 0) / 1000,
            durationMin: Math.max(1, Math.round(Number(route.duration || 0) / 60)),
            isRoadRoute: true,
          };
        }
      }
    } catch {
      // Fall through to next endpoint
    }
  }
  const dist = haversineKm(from, to);
  return {
    coords: [from, to],
    distanceKm: dist,
    durationMin: Math.max(1, Math.round((dist / 35) * 60)),
    isRoadRoute: false,
  };
}

function makeGigPinIcon(selected: boolean): L.DivIcon {
  const size = selected ? 36 : 28;
  const bg = selected ? '#059669' : '#0f172a';
  const border = selected ? '#ffffff' : '#10b981';
  const ring = selected
    ? '<span class="user-pin-pulse" style="position:absolute;inset:-6px;border-radius:9999px;background:#10b981;opacity:0.45;"></span>'
    : '';
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
      ${ring}
      <div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid ${border};box-shadow:0 4px 12px rgba(15,23,42,0.35);display:flex;align-items:center;justify-center;justify-content:center;color:#ffffff;font-size:${selected ? 13 : 11}px;font-weight:800;">
        G
      </div>
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function makeUserPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
      <span class="user-pin-pulse" style="position:absolute;inset:-6px;border-radius:9999px;background:#2563eb;opacity:0.45;"></span>
      <div style="position:relative;width:28px;height:28px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:10px;font-weight:800;">
        You
      </div>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

export function GigPostMapModal({
  open,
  gigs,
  initialGigId,
  userId,
  requests,
  onlineUsers = {},
  onClose,
  onApplyGig,
  onInspectWaiting,
}: GigPostMapModalProps) {
  const userCurrency = useUserCurrency();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const userMarkerRef = useRef<L.Marker | null>(null);
  const previewLineRef = useRef<L.Polyline | null>(null);
  const fittedRef = useRef(false);

  const [coordsMap, setCoordsMap] = useState<Record<string, LatLng>>({});
  const [geocoding, setGeocoding] = useState(false);
  const [userCoords, setUserCoords] = useState<LatLng | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);
  const [selectedGigId, setSelectedGigId] = useState<string | null>(initialGigId || gigs[0]?.id || null);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [previewRoute, setPreviewRoute] = useState<PreviewRouteStats | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedGigId(initialGigId || gigs[0]?.id || null);
    setDetailsExpanded(false);
    fittedRef.current = false;
  }, [open, initialGigId, gigs]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const requestUserLocation = useCallback(() => {
    if (!navigator.geolocation) return;
    setLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingUser(false);
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocatingUser(false);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 }
    );
  }, []);

  useEffect(() => {
    if (!open) return;
    requestUserLocation();
  }, [open, requestUserLocation]);

  // Geocode prioritized gigs (initialGig first, then others)
  useEffect(() => {
    if (!open || gigs.length === 0) return;
    const controller = new AbortController();
    let active = true;

    const ordered = [...gigs].sort((a, b) => {
      if (a.id === initialGigId) return -1;
      if (b.id === initialGigId) return 1;
      return 0;
    });

    const run = async () => {
      setGeocoding(true);
      for (const gig of ordered.slice(0, 25)) {
        if (controller.signal.aborted || !active) break;
        const found = await resolveGigCoords(gig, controller.signal);
        if (!active || controller.signal.aborted) break;
        if (found) {
          setCoordsMap((prev) => {
            if (
              prev[gig.id] &&
              prev[gig.id].lat === found.lat &&
              prev[gig.id].lng === found.lng
            ) {
              return prev;
            }
            return { ...prev, [gig.id]: found };
          });
        }
      }
      if (active) setGeocoding(false);
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, gigs, initialGigId]);

  // Initialize Leaflet map
  useEffect(() => {
    if (!open) return;
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const firstCoord =
      (initialGigId && coordsMap[initialGigId]) ||
      Object.values(coordsMap)[0] ||
      userCoords || { lat: -26.2041, lng: 28.0473 };

    const map = L.map(container, {
      center: [firstCoord.lat, firstCoord.lng],
      zoom: 13,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    mapRef.current = map;
    window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
      userMarkerRef.current = null;
      previewLineRef.current = null;
      fittedRef.current = false;
    };
  }, [open]);

  // Render GiG markers & user marker
  useEffect(() => {
    const map = mapRef.current;
    if (!open || !map) return;

    const validIds = new Set<string>();
    for (const gig of gigs) {
      const coord = coordsMap[gig.id];
      if (!coord) continue;
      validIds.add(gig.id);
      const isSelected = gig.id === selectedGigId;
      const formattedPay = formatCurrencyText(gig.pay, userCurrency, gig.currencyCode);
      const popupHtml = `<strong>${escapeHtml(gig.title)}</strong>${
        formattedPay ? `<br/><span style="color:#047857;font-weight:700;">${escapeHtml(formattedPay)}</span>` : ''
      }${gig.location ? `<br/><span style="color:#475569;">${escapeHtml(gig.location)}</span>` : ''}`;

      const existing = markersRef.current.get(gig.id);
      if (existing) {
        existing.setLatLng([coord.lat, coord.lng]);
        existing.setIcon(makeGigPinIcon(isSelected));
        existing.setZIndexOffset(isSelected ? 500 : 100);
        existing.setPopupContent(popupHtml);
      } else {
        const marker = L.marker([coord.lat, coord.lng], {
          icon: makeGigPinIcon(isSelected),
          zIndexOffset: isSelected ? 500 : 100,
        })
          .bindPopup(popupHtml)
          .addTo(map);

        marker.on('click', () => {
          setSelectedGigId(gig.id);
          setDetailsExpanded(false);
        });
        markersRef.current.set(gig.id, marker);
      }
    }

    for (const [id, marker] of markersRef.current.entries()) {
      if (!validIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    if (userCoords) {
      if (userMarkerRef.current) {
        userMarkerRef.current.setLatLng([userCoords.lat, userCoords.lng]);
      } else {
        userMarkerRef.current = L.marker([userCoords.lat, userCoords.lng], {
          icon: makeUserPinIcon(),
          zIndexOffset: 300,
        })
          .bindPopup('Your exact location')
          .addTo(map);
      }
    }

    if (!fittedRef.current) {
      const points: [number, number][] = [];
      if (selectedGigId && coordsMap[selectedGigId]) {
        points.push([coordsMap[selectedGigId].lat, coordsMap[selectedGigId].lng]);
      } else {
        for (const id of validIds) {
          const c = coordsMap[id];
          if (c) points.push([c.lat, c.lng]);
        }
      }
      if (userCoords && points.length > 0 && initialGigId) {
        points.push([userCoords.lat, userCoords.lng]);
      }
      if (points.length === 1) {
        fittedRef.current = true;
        map.setView(points[0], 14);
      } else if (points.length > 1) {
        fittedRef.current = true;
        map.fitBounds(L.latLngBounds(points), { padding: [80, 120] });
      }
    }
  }, [open, gigs, coordsMap, selectedGigId, userCoords, userCurrency, initialGigId]);

  const selectedGig = useMemo(
    () => gigs.find((g) => g.id === selectedGigId) || gigs[0] || null,
    [gigs, selectedGigId]
  );

  // Fetch road preview line between user location & selected GiG post
  useEffect(() => {
    const map = mapRef.current;
    if (!open || !map) return;

    const gigCoord = selectedGig ? coordsMap[selectedGig.id] : null;
    if (!userCoords || !gigCoord) {
      setPreviewRoute(null);
      if (previewLineRef.current) {
        previewLineRef.current.remove();
        previewLineRef.current = null;
      }
      return;
    }

    const controller = new AbortController();
    void fetchRoadPreview(userCoords, gigCoord, controller.signal).then((stats) => {
      if (controller.signal.aborted || !mapRef.current) return;
      setPreviewRoute(stats);
      const latLngs = stats.coords.map((c) => [c.lat, c.lng] as [number, number]);
      if (previewLineRef.current) {
        previewLineRef.current.setLatLngs(latLngs);
        previewLineRef.current.setStyle({
          dashArray: stats.isRoadRoute ? undefined : '8, 8',
        });
      } else {
        previewLineRef.current = L.polyline(latLngs, {
          color: '#059669',
          weight: 4.5,
          opacity: 0.85,
          lineJoin: 'round',
          lineCap: 'round',
          dashArray: stats.isRoadRoute ? undefined : '8, 8',
        }).addTo(mapRef.current);
      }
    });

    return () => controller.abort();
  }, [open, selectedGig, coordsMap, userCoords]);

  // Center map gently when switching selected gig via Prev/Next
  const focusGigOnMap = (gig: GigListing) => {
    setSelectedGigId(gig.id);
    setDetailsExpanded(false);
    const coord = coordsMap[gig.id];
    const map = mapRef.current;
    if (map && coord) {
      map.flyTo([coord.lat, coord.lng], Math.max(map.getZoom(), 14), { duration: 0.55 });
      markersRef.current.get(gig.id)?.openPopup();
    }
  };

  if (!open) return null;

  const selectedIndex = selectedGig ? gigs.findIndex((g) => g.id === selectedGig.id) : -1;
  const selectedCoord = selectedGig ? coordsMap[selectedGig.id] : null;
  const isOwner = selectedGig ? selectedGig.userId === userId : false;
  const myRequest = selectedGig
    ? requests.find((r) => r.gigId === selectedGig.id && r.buyerId === userId) || null
    : null;
  const canApplyAgain =
    !myRequest ||
    myRequest.status === 'rejected' ||
    myRequest.status === 'cancelled' ||
    (myRequest.status === 'approved' &&
      Boolean(myRequest.ratedAt || myRequest.gigCompleted));
  const safeWebsite = selectedGig ? normalizeSafeWebsiteHref(selectedGig.website) : null;
  const pinnedCount = gigs.filter((g) => Boolean(coordsMap[g.id])).length;

  const handleFitAll = () => {
    const map = mapRef.current;
    if (!map) return;
    const pts: [number, number][] = [];
    for (const gig of gigs) {
      const c = coordsMap[gig.id];
      if (c) pts.push([c.lat, c.lng]);
    }
    if (userCoords) pts.push([userCoords.lat, userCoords.lng]);
    if (pts.length === 1) {
      map.setView(pts[0], 15);
    } else if (pts.length > 1) {
      map.fitBounds(L.latLngBounds(pts), { padding: [70, 90] });
    }
  };

  const handleCenterUser = () => {
    requestUserLocation();
    const map = mapRef.current;
    if (map && userCoords) {
      map.flyTo([userCoords.lat, userCoords.lng], 15, { duration: 0.5 });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GiG posts map"
      className="fixed inset-0 z-50 flex flex-col bg-slate-100"
    >
      <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

      {/* Top floating header */}
      <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4">
        <div className="pointer-events-auto flex min-w-0 max-w-md items-center gap-2.5 rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <MapPin className="h-4 w-4" strokeWidth={2.3} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-wide text-emerald-700 uppercase">
              GiG Posts on Map
            </p>
            <p className="text-xs font-bold text-slate-900">
              {geocoding && pinnedCount === 0
                ? 'Locating GiG posts…'
                : `${pinnedCount} of ${gigs.length} GiG${gigs.length === 1 ? '' : 's'} pinned`}
            </p>
          </div>
          {geocoding && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600" />}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close GiGs map"
          title="Close map"
          className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-slate-900 active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Bottom controls + Selected GiG Post Card */}
      <div className="pointer-events-none relative z-20 mt-auto flex flex-col gap-3 p-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:p-4">
        <div className="flex items-end justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCenterUser}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur-md transition hover:bg-white"
            >
              <LocateFixed className={`h-3.5 w-3.5 text-blue-600 ${locatingUser ? 'animate-pulse' : ''}`} />
              <span>My location</span>
            </button>
            <button
              type="button"
              onClick={handleFitAll}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur-md transition hover:bg-white"
            >
              <Compass className="h-3.5 w-3.5 text-emerald-700" />
              <span>Fit all</span>
            </button>
          </div>

          <div className="pointer-events-auto flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Zoom in"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-emerald-700 active:scale-95"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Zoom out"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-emerald-700 active:scale-95"
            >
              <Minus className="h-4 w-4" strokeWidth={2.4} />
            </button>
          </div>
        </div>

        {selectedGig && (
          <div className="pointer-events-auto mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Wrench className="h-4 w-4" strokeWidth={2.2} />
                  {Boolean(selectedGig.userId && onlineUsers[selectedGig.userId]) && (
                    <span
                      aria-label="Online"
                      className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display break-words text-sm font-bold leading-snug text-slate-900">
                    {selectedGig.title}
                  </h3>
                  <p className="mt-0.5 break-words text-[11px] text-slate-500">
                    {[selectedGig.posterName, selectedGig.category, selectedGig.location]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>

              {gigs.length > 1 && (
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label="Previous GiG"
                    onClick={() => {
                      const prevIdx = (selectedIndex - 1 + gigs.length) % gigs.length;
                      focusGigOnMap(gigs[prevIdx]);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[32px] text-center text-[10px] font-semibold text-slate-500">
                    {selectedIndex + 1}/{gigs.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Next GiG"
                    onClick={() => {
                      const nextIdx = (selectedIndex + 1) % gigs.length;
                      focusGigOnMap(gigs[nextIdx]);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold tabular-nums text-emerald-700">
                {formatCurrencyText(selectedGig.pay, userCurrency, selectedGig.currencyCode) ||
                  'Pay negotiable'}
              </span>
              {previewRoute && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                  <Navigation className="h-3 w-3 text-emerald-700" />
                  <span>
                    {previewRoute.durationMin} min · {previewRoute.distanceKm.toFixed(1)} km away
                  </span>
                </span>
              )}
              {!selectedCoord && !geocoding && (
                <span className="text-[10px] text-amber-700">
                  Exact map pin unavailable for this location text
                </span>
              )}
            </div>

            {detailsExpanded && (
              <div className="mt-2.5 max-h-40 space-y-2 overflow-y-auto border-t border-slate-100 pt-2.5 text-xs text-slate-700">
                <p className="whitespace-pre-line break-words leading-relaxed">
                  {maskSensitivePrivateText(selectedGig.description)}
                </p>
                {(selectedGig.phone || selectedGig.email || selectedGig.hours || selectedGig.website) && (
                  <div className="space-y-1.5 border-t border-slate-100 pt-2 text-[11px]">
                    {selectedGig.phone && (
                      <a
                        href={`tel:${selectedGig.phone.replace(/[^\d+]/g, '')}`}
                        className="flex items-center gap-1.5 text-slate-700 hover:text-emerald-700 hover:underline"
                      >
                        <Phone className="h-3 w-3 text-slate-400" />
                        <span>{selectedGig.phone}</span>
                      </a>
                    )}
                    {selectedGig.email && (
                      <a
                        href={`mailto:${selectedGig.email}`}
                        className="flex items-center gap-1.5 text-slate-700 hover:text-emerald-700 hover:underline"
                      >
                        <Mail className="h-3 w-3 text-slate-400" />
                        <span className="break-all">{selectedGig.email}</span>
                      </a>
                    )}
                    {selectedGig.hours && (
                      <p className="flex items-center gap-1.5 text-slate-600">
                        <Clock className="h-3 w-3 text-slate-400" />
                        <span>{selectedGig.hours}</span>
                      </p>
                    )}
                    {selectedGig.website && (
                      <div className="flex items-center gap-1.5">
                        <Globe className="h-3 w-3 text-slate-400" />
                        {safeWebsite ? (
                          <a
                            href={safeWebsite}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="break-all text-emerald-700 hover:underline"
                          >
                            {selectedGig.website.replace(/^https?:\/\//i, '')}
                          </a>
                        ) : (
                          <span>{selectedGig.website}</span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDetailsExpanded((prev) => !prev)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <span>{detailsExpanded ? 'Hide details' : 'View details'}</span>
                {detailsExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {!isOwner &&
                (canApplyAgain ? (
                  <button
                    type="button"
                    onClick={() => onApplyGig(selectedGig)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{myRequest ? 'Apply again' : 'Apply for GiG'}</span>
                  </button>
                ) : myRequest?.status === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => onInspectWaiting?.(myRequest, selectedGig)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-semibold text-emerald-700"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Pending approval</span>
                  </button>
                ) : (
                  <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-4 text-xs font-semibold text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    <span>Approved</span>
                  </span>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
