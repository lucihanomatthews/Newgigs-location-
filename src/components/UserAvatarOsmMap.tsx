import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Crosshair,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { SelectedLocation } from './GigTradeLocationPopup';

interface MapSearchSuggestion {
  placeId: string;
  title: string;
  subtitle: string;
  fullLabel: string;
  lat: number;
  lng: number;
}

export interface NavigationTarget {
  lat: number;
  lng: number;
  label: string;
  ownerName: string;
  ownerPhotoURL?: string;
  gigTitle: string;
}

export interface CasualGigMarkerItem {
  id: string;
  ownerId?: string;
  title: string;
  description?: string;
  rawPrice?: string;
  price?: number;
  currency?: string;
  priceLabel?: string;
  locationLabel?: string;
  lat: number;
  lng: number;
  ownerName: string;
  ownerPhotoURL?: string;
  category: string;
}

interface UserAvatarOsmMapProps {
  trade: string;
  initialLocation: SelectedLocation;
  userName: string;
  userPhotoURL?: string;
  currentUserId?: string;
  canManageGigs?: boolean;
  isMinimized?: boolean;
  onMinimize?: () => void;
  onChangeTrade: () => void;
  onClose?: () => void;
  hideBottomPill?: boolean;
  focusTarget?: { lat: number; lng: number; label: string; nonce: number } | null;
  navigationTarget?: NavigationTarget | null;
  onStopNavigation?: () => void;
  casualGigs?: CasualGigMarkerItem[];
  onSelectGig?: (gig: CasualGigMarkerItem) => void;
  onEditGig?: (gig: CasualGigMarkerItem) => void;
  onDeleteGig?: (gigId: string) => Promise<void> | void;
}

function isSafeImageUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'U').slice(0, 2).toUpperCase();
}

function buildAvatarMarkerIcon(
  name: string,
  rawPhotoUrl: string | undefined,
  accentColor: string,
  showPulse: boolean
): L.DivIcon {
  const safePhoto = isSafeImageUrl(rawPhotoUrl);
  const root = document.createElement('div');
  root.style.position = 'relative';
  root.style.width = '56px';
  root.style.height = '64px';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.alignItems = 'center';

  if (showPulse) {
    const pulse = document.createElement('span');
    pulse.className = 'user-pin-pulse';
    pulse.style.position = 'absolute';
    pulse.style.top = '6px';
    pulse.style.width = '36px';
    pulse.style.height = '36px';
    pulse.style.borderRadius = '9999px';
    pulse.style.background = accentColor;
    root.appendChild(pulse);
  }

  const circle = document.createElement('div');
  circle.style.position = 'relative';
  circle.style.width = '48px';
  circle.style.height = '48px';
  circle.style.borderRadius = '9999px';
  circle.style.overflow = 'hidden';
  circle.style.border = `3px solid ${accentColor === '#0f172a' ? '#0f172a' : '#ffffff'}`;
  circle.style.boxShadow = '0 6px 16px rgba(15, 23, 42, 0.35)';
  circle.style.background = '#0f172a';
  circle.style.display = 'flex';
  circle.style.alignItems = 'center';
  circle.style.justifyContent = 'center';
  circle.style.color = '#ffffff';
  circle.style.fontWeight = '700';
  circle.style.fontSize = '15px';

  const renderFallbackInitials = () => {
    circle.textContent = getInitials(name);
  };

  if (safePhoto) {
    const img = document.createElement('img');
    img.src = safePhoto;
    img.alt = name;
    img.referrerPolicy = 'no-referrer';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    img.onerror = () => {
      img.remove();
      renderFallbackInitials();
    };
    circle.appendChild(img);
  } else {
    renderFallbackInitials();
  }

  root.appendChild(circle);

  const tip = document.createElement('div');
  tip.style.width = '0';
  tip.style.height = '0';
  tip.style.marginTop = '-2px';
  tip.style.borderLeft = '7px solid transparent';
  tip.style.borderRight = '7px solid transparent';
  tip.style.borderTop = `10px solid ${accentColor === '#0f172a' ? '#0f172a' : '#ffffff'}`;
  tip.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.25))';
  root.appendChild(tip);

  return L.divIcon({
    className: '',
    html: root,
    iconSize: [56, 64],
    iconAnchor: [28, 60],
  });
}

function formatRouteDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatRouteDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

const STREET_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const SATELLITE_TILE_URL =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

export function UserAvatarOsmMap({
  trade,
  initialLocation,
  userName,
  userPhotoURL,
  currentUserId = '',
  canManageGigs = false,
  isMinimized = false,
  onChangeTrade,
  hideBottomPill = false,
  focusTarget = null,
  navigationTarget = null,
  onStopNavigation,
  casualGigs = [],
  onSelectGig,
  onEditGig,
  onDeleteGig,
}: UserAvatarOsmMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const gigMarkerRef = useRef<L.CircleMarker | null>(null);
  const navMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const gigMarkersGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectGigRef = useRef(onSelectGig);
  onSelectGigRef.current = onSelectGig;

  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const [pillImgFailed, setPillImgFailed] = useState(false);
  const [selectedOwnMapGig, setSelectedOwnMapGig] = useState<CasualGigMarkerItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingGigId, setDeletingGigId] = useState<string | null>(null);

  const canManageRef = useRef({ canManageGigs, currentUserId });
  canManageRef.current = { canManageGigs, currentUserId };

  useEffect(() => {
    if (!selectedOwnMapGig) return;
    const latest = casualGigs.find((g) => g.id === selectedOwnMapGig.id);
    if (!latest) {
      setSelectedOwnMapGig(null);
      setConfirmDeleteId(null);
    } else if (latest !== selectedOwnMapGig) {
      setSelectedOwnMapGig(latest);
    }
  }, [casualGigs, selectedOwnMapGig]);

  // Navigation route state
  const [routeSummary, setRouteSummary] = useState<{
    distanceLabel: string;
    durationLabel: string;
  } | null>(null);
  const [routingBusy, setRoutingBusy] = useState(false);

  // Top map search bar state (browse/pan only — keeps user's locked location unchanged)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<MapSearchSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);

  const userInfoRef = useRef({ name: userName, photoURL: userPhotoURL });
  userInfoRef.current = { name: userName, photoURL: userPhotoURL };
  const lockedLocationRef = useRef(initialLocation);

  useEffect(() => {
    setPillImgFailed(false);
  }, [userPhotoURL]);

  // Live place search at top of the map (browse/view only, does not move locked user location)
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      if (searchAbortRef.current) searchAbortRef.current.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      setSearching(true);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(
          clean
        )}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!Array.isArray(data)) {
          setSearchResults([]);
          return;
        }
        const mapped: MapSearchSuggestion[] = data
          .map((item: any, idx: number): MapSearchSuggestion | null => {
            const lat = Number(item?.lat);
            const lng = Number(item?.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const display = typeof item?.display_name === 'string' ? item.display_name : '';
            const parts = display
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean);
            const title = (typeof item?.name === 'string' && item.name.trim()) || parts[0] || clean;
            const subtitle = parts.slice(1, 4).join(', ');
            return {
              placeId: String(item?.place_id || `${lat}_${lng}_${idx}`),
              title,
              subtitle,
              fullLabel: parts.slice(0, 3).join(', ') || display || clean,
              lat,
              lng,
            };
          })
          .filter((x: MapSearchSuggestion | null): x is MapSearchSuggestion => x !== null);
        setSearchResults(mapped);
      } catch {}
      finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    return () => {
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, []);

  // Initialize Leaflet map with user's locked location marker
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const startLoc = lockedLocationRef.current;
    const map = L.map(el, {
      center: [startLoc.lat, startLoc.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    const tile = L.tileLayer(STREET_TILE_URL, { maxZoom: 19 }).addTo(map);
    tileLayerRef.current = tile;

    const marker = L.marker([startLoc.lat, startLoc.lng], {
      icon: buildAvatarMarkerIcon(
        userInfoRef.current.name,
        userInfoRef.current.photoURL,
        '#10b981',
        true
      ),
    }).addTo(map);
    marker.bindTooltip(`${userInfoRef.current.name || 'You'} (Locked)`, {
      direction: 'top',
      offset: [0, -58],
    });
    markerRef.current = marker;

    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 120);

    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerRef.current = null;
      gigMarkerRef.current = null;
      navMarkerRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  // Switch between street and satellite tiles
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    const nextUrl = mapStyle === 'satellite' ? SATELLITE_TILE_URL : STREET_TILE_URL;
    tileLayerRef.current = L.tileLayer(nextUrl, { maxZoom: 19 }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [mapStyle]);

  // Draw live road navigation route when gig owner accepts request
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }
    if (navMarkerRef.current) {
      navMarkerRef.current.remove();
      navMarkerRef.current = null;
    }
    setRouteSummary(null);

    if (!navigationTarget) {
      setRoutingBusy(false);
      return;
    }

    let cancelled = false;
    const startLoc = lockedLocationRef.current;

    const destMarker = L.marker([navigationTarget.lat, navigationTarget.lng], {
      icon: buildAvatarMarkerIcon(
        navigationTarget.ownerName,
        navigationTarget.ownerPhotoURL,
        '#0f172a',
        false
      ),
    }).addTo(map);
    destMarker.bindTooltip(`${navigationTarget.ownerName} · ${navigationTarget.label}`, {
      direction: 'top',
      offset: [0, -58],
    });
    navMarkerRef.current = destMarker;

    const bounds = L.latLngBounds([
      [startLoc.lat, startLoc.lng],
      [navigationTarget.lat, navigationTarget.lng],
    ]);
    map.fitBounds(bounds, { padding: [70, 90], maxZoom: 16, animate: true });

    const fetchRoute = async () => {
      setRoutingBusy(true);
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${startLoc.lng},${startLoc.lat};${navigationTarget.lng},${navigationTarget.lat}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Route fetch failed');
        const data = await res.json();
        if (cancelled) return;
        const route = data?.routes?.[0];
        const coords = route?.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length > 1) {
          const latLngs: [number, number][] = coords.map((pt: [number, number]) => [pt[1], pt[0]]);
          const line = L.polyline(latLngs, {
            color: '#059669',
            weight: 6,
            opacity: 0.92,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);
          routeLineRef.current = line;
          map.fitBounds(line.getBounds(), { padding: [70, 90], maxZoom: 16, animate: true });
          setRouteSummary({
            distanceLabel: formatRouteDistance(Number(route.distance)),
            durationLabel: formatRouteDuration(Number(route.duration)),
          });
          return;
        }
      } catch {}

      if (cancelled) return;
      // Fallback straight guide line if OSRM is temporarily unreachable
      const fallbackLine = L.polyline(
        [
          [startLoc.lat, startLoc.lng],
          [navigationTarget.lat, navigationTarget.lng],
        ],
        {
          color: '#059669',
          weight: 4,
          dashArray: '8 8',
          opacity: 0.85,
        }
      ).addTo(map);
      routeLineRef.current = fallbackLine;
    };

    void fetchRoute().finally(() => {
      if (!cancelled) setRoutingBusy(false);
    });

    return () => {
      cancelled = true;
    };
  }, [navigationTarget]);

  // Pan & zoom to a selected gig location without moving the user's locked avatar pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget || navigationTarget) return;
    if (gigMarkerRef.current) {
      gigMarkerRef.current.remove();
      gigMarkerRef.current = null;
    }
    const dot = L.circleMarker([focusTarget.lat, focusTarget.lng], {
      radius: 13,
      color: '#10b981',
      weight: 3,
      fillColor: '#10b981',
      fillOpacity: 0.22,
    }).addTo(map);
    dot.bindTooltip(focusTarget.label, { direction: 'bottom', offset: [0, 12] }).openTooltip();
    gigMarkerRef.current = dot;
    map.invalidateSize();
    map.setView([focusTarget.lat, focusTarget.lng], 16, { animate: true });
  }, [focusTarget?.nonce, navigationTarget]);

  // Render available casual gigs at their exact coordinates on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (gigMarkersGroupRef.current) {
      gigMarkersGroupRef.current.remove();
      gigMarkersGroupRef.current = null;
    }
    if (!Array.isArray(casualGigs) || casualGigs.length === 0) return;

    const group = L.layerGroup();
    for (const gig of casualGigs) {
      if (!Number.isFinite(gig.lat) || !Number.isFinite(gig.lng) || (gig.lat === 0 && gig.lng === 0)) continue;
      const priceStr = gig.priceLabel || (gig.price ? `${gig.currency || '$'}${gig.price}` : '');
      const labelHtml = priceStr ? `${escapeHtml(priceStr)} · ${escapeHtml(gig.title)}` : escapeHtml(gig.title);
      const html = `
        <div style="position:relative; transform:translate(-50%, -100%); display:inline-flex; flex-direction:column; align-items:center; pointer-events:auto; cursor:pointer;">
          <div style="background:#ffffff; color:#0f172a; border:1.5px solid #0f172a; padding:4px 10px; border-radius:9999px; font-weight:700; font-size:11px; box-shadow:0 4px 14px rgba(15,23,42,0.22); white-space:nowrap; display:flex; align-items:center; gap:6px;">
            <span style="width:7px; height:7px; border-radius:50%; background:#10b981; display:inline-block; flex-shrink:0;"></span>
            <span>${labelHtml}</span>
          </div>
          <div style="width:0; height:0; border-left:5px solid transparent; border-right:5px solid transparent; border-top:6px solid #0f172a; margin-top:-1px;"></div>
          <div style="width:8px; height:8px; border-radius:50%; background:#10b981; border:2px solid #ffffff; box-shadow:0 1px 4px rgba(0,0,0,0.35); margin-top:-2px;"></div>
        </div>
      `;
      const icon = L.divIcon({
        className: '',
        html,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      const m = L.marker([gig.lat, gig.lng], { icon });
      m.bindTooltip(priceStr ? `${gig.title} (${priceStr}) by ${gig.ownerName}` : `${gig.title} by ${gig.ownerName}`, { direction: 'top', offset: [0, -34] });
      m.on('click', () => {
        const { canManageGigs: canManage, currentUserId: uid } = canManageRef.current;
        if (canManage && gig.ownerId && uid && gig.ownerId === uid) {
          setConfirmDeleteId(null);
          setSelectedOwnMapGig(gig);
          map.setView([gig.lat, gig.lng], Math.max(map.getZoom(), 15), { animate: true });
          return;
        }
        setSelectedOwnMapGig(null);
        if (onSelectGigRef.current) onSelectGigRef.current(gig);
      });
      group.addLayer(m);
    }
    group.addTo(map);
    gigMarkersGroupRef.current = group;

    return () => {
      if (gigMarkersGroupRef.current) {
        gigMarkersGroupRef.current.remove();
        gigMarkersGroupRef.current = null;
      }
    };
  }, [casualGigs]);

  // Re-invalidate map size when restored from minimized state
  useEffect(() => {
    if (!isMinimized && mapRef.current) {
      const t = setTimeout(() => mapRef.current?.invalidateSize(), 80);
      return () => clearTimeout(t);
    }
  }, [isMinimized]);

  // Update avatar icon if photo finishes loading from Supabase
  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setIcon(
        buildAvatarMarkerIcon(userName, userPhotoURL, '#10b981', true)
      );
      markerRef.current.setTooltipContent(`${userName || 'You'} (Locked)`);
    }
  }, [userName, userPhotoURL]);

  // Browse/pan map when searching (never moves user's locked location)
  const handleSelectSearchResult = (item: MapSearchSuggestion) => {
    setSearchQuery('');
    setSearchResults([]);
    mapRef.current?.setView([item.lat, item.lng], 15, { animate: true });
  };

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleRecenter = () => {
    const startLoc = lockedLocationRef.current;
    if (routeLineRef.current && mapRef.current) {
      mapRef.current.fitBounds(routeLineRef.current.getBounds(), {
        padding: [70, 90],
        maxZoom: 16,
        animate: true,
      });
    } else {
      mapRef.current?.setView([startLoc.lat, startLoc.lng], 15, { animate: true });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal={!isMinimized}
      aria-hidden={isMinimized}
      aria-label="Location map view"
      className={`fixed inset-x-0 top-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-30 flex flex-col bg-slate-200 transition-opacity ${
        isMinimized ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Full-bleed Map Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={containerRef} className="h-full w-full" />

        {/* Centered Search Bar at top of the map */}
        <div className="pointer-events-none absolute top-3 right-3 left-3 z-[460] flex justify-center">
          <div className="pointer-events-auto relative w-full max-w-md">
            <div className="flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-4 shadow-md backdrop-blur-md">
              <Search className="h-4 w-4 shrink-0 text-black" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Browse map · ${trade || 'GiGs'}`}
                aria-label="Search map area"
                className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none"
              />
              {searching && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-500" />}
              {searchQuery && !searching && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  aria-label="Clear search"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {searchResults.length > 0 && (
              <div className="mt-1.5 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white/98 shadow-xl backdrop-blur-md">
                {searchResults.map((item) => (
                  <button
                    key={item.placeId}
                    type="button"
                    onClick={() => handleSelectSearchResult(item)}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-black" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                      {item.subtitle && (
                        <p className="truncate text-[11px] text-slate-500">{item.subtitle}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Separated circular control bubbles on the right side of the map */}
        <div className="absolute top-20 right-3 z-[450] flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onChangeTrade}
            aria-label="Change gig trade"
            title="Change gig trade"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md backdrop-blur-md transition hover:bg-slate-50 active:scale-95"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md backdrop-blur-md transition hover:bg-slate-50 active:scale-95"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md backdrop-blur-md transition hover:bg-slate-50 active:scale-95"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMapStyle((prev) => (prev === 'street' ? 'satellite' : 'street'))}
            aria-label={mapStyle === 'satellite' ? 'Switch to street map' : 'Switch to satellite view'}
            title={mapStyle === 'satellite' ? 'Switch to street map' : 'Switch to satellite view'}
            className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-md backdrop-blur-md transition active:scale-95 ${
              mapStyle === 'satellite'
                ? 'border-black bg-black text-white hover:bg-slate-800'
                : 'border-slate-200 bg-white/95 text-black hover:bg-slate-50'
            }`}
          >
            <Layers className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Center on my location"
            title="Center on my location"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md backdrop-blur-md transition hover:bg-slate-50 active:scale-95"
          >
            <Crosshair className="h-4 w-4" />
          </button>
        </div>

        {/* Active Navigation Card (shown after gig owner accepts request) */}
        {navigationTarget && (
          <div className="pointer-events-none absolute right-3 bottom-8 left-3 z-[460] flex justify-center">
            <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-emerald-200 bg-white/98 p-3 shadow-xl backdrop-blur-md">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                {routingBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Navigation className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-900">
                  Navigating to {navigationTarget.ownerName}
                </p>
                <p className="truncate text-[11px] text-slate-600">
                  {routeSummary
                    ? `${routeSummary.distanceLabel} · ${routeSummary.durationLabel} · ${navigationTarget.label}`
                    : navigationTarget.label}
                </p>
              </div>
              {onStopNavigation && (
                <button
                  type="button"
                  onClick={onStopNavigation}
                  className="shrink-0 rounded-xl bg-black px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                >
                  End
                </button>
              )}
            </div>
          </div>
        )}

        {/* Own Business Gig Post Card on the Map (Edit or Delete directly from map) */}
        {selectedOwnMapGig && !navigationTarget && (
          <div className="pointer-events-none absolute right-3 bottom-20 left-3 z-[465] flex justify-center">
            <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-900">
                    {selectedOwnMapGig.title}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {selectedOwnMapGig.category}
                    {selectedOwnMapGig.priceLabel ? ` · ${selectedOwnMapGig.priceLabel}` : ''}
                    {selectedOwnMapGig.locationLabel ? ` · ${selectedOwnMapGig.locationLabel}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOwnMapGig(null);
                    setConfirmDeleteId(null);
                  }}
                  aria-label="Close gig card"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2">
                {onEditGig && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedOwnMapGig;
                      setSelectedOwnMapGig(null);
                      setConfirmDeleteId(null);
                      onEditGig(target);
                    }}
                    className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl bg-black px-3 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit post
                  </button>
                )}
                {onDeleteGig && (
                  confirmDeleteId === selectedOwnMapGig.id ? (
                    <button
                      type="button"
                      disabled={deletingGigId === selectedOwnMapGig.id}
                      onClick={async () => {
                        setDeletingGigId(selectedOwnMapGig.id);
                        try {
                          await onDeleteGig(selectedOwnMapGig.id);
                          setSelectedOwnMapGig(null);
                          setConfirmDeleteId(null);
                        } finally {
                          setDeletingGigId(null);
                        }
                      }}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {deletingGigId === selectedOwnMapGig.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Confirm delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedOwnMapGig.id)}
                      className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        )}

        {/* Bottom Locked Location Info Pill (hidden when Nearby Gigs or Navigation card is visible) */}
        {!navigationTarget && !hideBottomPill && !selectedOwnMapGig && (
          <div className="pointer-events-none absolute right-3 bottom-8 left-3 z-[450] flex justify-center">
            <div className="pointer-events-auto flex w-full max-w-sm items-center gap-2.5 rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-white">
                {isSafeImageUrl(userPhotoURL) && !pillImgFailed ? (
                  <img
                    src={isSafeImageUrl(userPhotoURL)!}
                    alt={userName}
                    referrerPolicy="no-referrer"
                    onError={() => setPillImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-xs font-bold">
                    {getInitials(userName)}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-900">{userName}</p>
                <p className="flex items-center gap-1 truncate text-[11px] text-slate-500">
                  <Lock className="h-3 w-3 shrink-0 text-emerald-600" />
                  <span className="truncate">{initialLocation.label}</span>
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
