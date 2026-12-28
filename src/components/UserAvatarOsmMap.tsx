import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronUp,
  CornerUpRight,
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
import { formatStartSchedule } from './HireScheduleModal';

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
  startDate?: string;
  startTime?: string;
}

interface RouteDirectionStep {
  instruction: string;
  distanceLabel: string;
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

export interface MapUserMarkerItem {
  id: string;
  name: string;
  photoURL?: string;
  lat: number;
  lng: number;
  locationLabel?: string;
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
  bottomPillOffset?: boolean;
  focusTarget?: { lat: number; lng: number; label: string; nonce: number } | null;
  navigationTarget?: NavigationTarget | null;
  onStopNavigation?: () => void;
  casualGigs?: CasualGigMarkerItem[];
  otherUsers?: MapUserMarkerItem[];
  radiusMiles?: number;
  onChangeRadiusMiles?: (miles: number) => void;
  onExactLocationDetected?: (loc: SelectedLocation) => void;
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

function formatManeuverInstruction(step: any, destName: string): string {
  const type = String(step?.maneuver?.type || '').toLowerCase();
  const modifier = String(step?.maneuver?.modifier || '').replace(/-/g, ' ').trim();
  const road = typeof step?.name === 'string' && step.name.trim() ? step.name.trim() : '';
  const onto = road ? ` onto ${road}` : '';
  const onRoad = road ? ` on ${road}` : '';

  if (type === 'arrive') {
    return `Arrive at ${destName || 'business location'}`;
  }
  if (type === 'depart') {
    return `Head ${modifier || 'forward'}${onRoad}`;
  }
  if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn') {
    const exitNum = step?.maneuver?.exit;
    return exitNum
      ? `At roundabout, take exit ${exitNum}${onto}`
      : `Enter roundabout${onto}`;
  }
  if (type === 'merge') {
    return `Merge ${modifier || ''}${onto}`.trim();
  }
  if (type === 'off ramp' || type === 'on ramp') {
    return `Take ramp ${modifier || ''}${onto}`.trim();
  }
  if (type === 'fork') {
    return `Keep ${modifier || 'straight'}${onto}`;
  }
  if (type === 'continue' || type === 'new name') {
    return `Continue${onto}`;
  }
  if (type === 'end of road' || type === 'turn') {
    return `Turn ${modifier || 'ahead'}${onto}`;
  }
  return `${modifier ? `Head ${modifier}` : 'Continue'}${onto}`;
}

function approxDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getGigCircleDiameter(zoom: number): number {
  if (!Number.isFinite(zoom)) return 32;
  if (zoom <= 7) return 8;
  if (zoom >= 17) return 44;
  const t = (zoom - 7) / 10;
  return Math.round(8 + Math.pow(t, 1.35) * 36);
}

function buildGigCircleIcon(gig: CasualGigMarkerItem, diameter: number): L.DivIcon {
  const priceStr = (gig.priceLabel || (gig.price ? `${gig.currency || '$'}${gig.price}` : '')).trim();
  const compactPrice = priceStr.replace(/\s+/g, '');
  const showPrice = diameter >= 28 && compactPrice.length > 0;
  const showInitials = !showPrice && diameter >= 22;
  const borderWidth = diameter >= 28 ? 2.5 : diameter >= 16 ? 2 : 1.5;
  const glowBlur = Math.max(8, Math.round(diameter * 0.45));
  const glowSpread = Math.max(2, Math.round(diameter * 0.12));

  let innerHtml = '';
  let iconWidth = diameter;
  if (showPrice) {
    const fontSize = diameter >= 38 ? 11 : 10;
    iconWidth = Math.max(diameter, Math.round(compactPrice.length * (fontSize * 0.68) + 16));
    innerHtml = `<span style="font-weight:800; font-size:${fontSize}px; line-height:1; color:#065f46; white-space:nowrap;">${escapeHtml(compactPrice)}</span>`;
  } else if (showInitials) {
    innerHtml = `<span style="font-weight:800; font-size:9px; line-height:1; color:#065f46;">${escapeHtml(
      getInitials(gig.title || gig.ownerName)
    )}</span>`;
  } else if (diameter >= 14) {
    const dotSize = Math.max(4, Math.round(diameter * 0.4));
    innerHtml = `<span style="width:${dotSize}px; height:${dotSize}px; border-radius:9999px; background:#10b981; display:block;"></span>`;
  }

  const bg = diameter < 14 ? '#10b981' : '#ffffff';
  const borderColor = diameter < 14 ? '#ecfdf5' : '#10b981';

  const html = `
    <div
      class="gig-circle-glow"
      style="width:${iconWidth}px; height:${diameter}px; padding:0 ${showPrice ? 6 : 0}px; border-radius:9999px; background:${bg}; border:${borderWidth}px solid ${borderColor}; box-shadow:0 0 ${glowBlur}px ${glowSpread}px rgba(16,185,129,0.75); display:flex; align-items:center; justify-content:center; cursor:pointer; pointer-events:auto;"
    >${innerHtml}</div>
  `;

  return L.divIcon({
    className: '',
    html,
    iconSize: [iconWidth, diameter],
    iconAnchor: [iconWidth / 2, diameter / 2],
  });
}

function resolveNonTouchingPositions(
  anchors: Array<{ x: number; y: number }>,
  minDist: number
): Array<{ x: number; y: number }> {
  const pts = anchors.map((p) => ({ x: p.x, y: p.y }));
  const n = pts.length;
  if (n <= 1) return pts;

  for (let iter = 0; iter < 48; iter++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let dx = pts[j].x - pts[i].x;
        let dy = pts[j].y - pts[i].y;
        let dist = Math.hypot(dx, dy);
        if (dist < 0.001) {
          const angle = (i * 2.39996 + j * 1.1) % (Math.PI * 2);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          dist = 1;
        }
        if (dist < minDist) {
          const push = (minDist - dist) / 2 + 0.25;
          const nx = dx / dist;
          const ny = dy / dist;
          pts[i].x -= nx * push;
          pts[i].y -= ny * push;
          pts[j].x += nx * push;
          pts[j].y += ny * push;
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
  return pts;
}

async function reverseGeocodeExactCoords(
  lat: number,
  lng: number
): Promise<{ label: string; countryCode?: string }> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('Reverse geocode failed');
    const data = await res.json();
    const addr = data?.address || {};
    const parts = [
      addr.road || addr.neighbourhood || addr.suburb,
      addr.city || addr.town || addr.village || addr.county,
      addr.country,
    ].filter(Boolean);
    const label =
      parts.join(', ') ||
      (typeof data?.display_name === 'string' &&
        data.display_name.split(',').slice(0, 3).join(',').trim()) ||
      `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    const countryCode =
      typeof addr.country_code === 'string' ? addr.country_code.toUpperCase() : undefined;
    return { label, countryCode };
  } catch {
    return { label: `${lat.toFixed(5)}, ${lng.toFixed(5)}` };
  }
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
  onClose,
  hideBottomPill = false,
  bottomPillOffset = false,
  focusTarget = null,
  navigationTarget = null,
  onStopNavigation,
  casualGigs = [],
  otherUsers = [],
  radiusMiles = 10,
  onChangeRadiusMiles,
  onExactLocationDetected,
  onSelectGig,
  onEditGig,
  onDeleteGig,
}: UserAvatarOsmMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const radiusCircleRef = useRef<L.Circle | null>(null);
  const exactDotRef = useRef<L.CircleMarker | null>(null);
  const gigMarkerRef = useRef<L.CircleMarker | null>(null);
  const navMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const gigMarkersGroupRef = useRef<L.LayerGroup | null>(null);
  const usersMarkersGroupRef = useRef<L.LayerGroup | null>(null);
  const onSelectGigRef = useRef(onSelectGig);
  onSelectGigRef.current = onSelectGig;
  const onExactLocationDetectedRef = useRef(onExactLocationDetected);
  onExactLocationDetectedRef.current = onExactLocationDetected;

  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const currentTileStyleRef = useRef<'street' | 'satellite'>('street');
  const [pillImgFailed, setPillImgFailed] = useState(false);
  const [selectedOwnMapGig, setSelectedOwnMapGig] = useState<CasualGigMarkerItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingGigId, setDeletingGigId] = useState<string | null>(null);
  const [recentering, setRecentering] = useState(false);
  const [liveAccuracyMeters, setLiveAccuracyMeters] = useState<number | null>(null);
  const [displayLocation, setDisplayLocation] = useState<SelectedLocation>(initialLocation);
  const [radiusOpen, setRadiusOpen] = useState(false);
  const [mapMilesDraft, setMapMilesDraft] = useState<string>(String(radiusMiles));

  useEffect(() => {
    setMapMilesDraft(String(radiusMiles));
  }, [radiusMiles]);

  const canManageRef = useRef({ canManageGigs, currentUserId });
  canManageRef.current = { canManageGigs, currentUserId };
  const focusTargetRef = useRef(focusTarget);
  focusTargetRef.current = focusTarget;
  const navigationTargetRef = useRef(navigationTarget);
  navigationTargetRef.current = navigationTarget;
  const hasGpsFixRef = useRef(false);
  const lastReverseGeocodeRef = useRef<{ lat: number; lng: number } | null>(null);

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
    steps: RouteDirectionStep[];
  } | null>(null);
  const [directionsExpanded, setDirectionsExpanded] = useState(false);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [navOriginCoords, setNavOriginCoords] = useState<{ lat: number; lng: number } | null>(null);
  const lastRoutedOriginRef = useRef<{ lat: number; lng: number; targetKey: string } | null>(null);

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

  // Initialize Leaflet map with user's exact location marker, accuracy ring & coordinate dot
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const startLoc = lockedLocationRef.current;
    const map = L.map(el, {
      center: [startLoc.lat, startLoc.lng],
      zoom: 16,
      zoomControl: false,
      attributionControl: false,
    });

    const tile = L.tileLayer(STREET_TILE_URL, {
      maxZoom: 19,
      updateWhenIdle: false,
      updateWhenZooming: false,
      keepBuffer: 2,
    }).addTo(map);
    tileLayerRef.current = tile;
    currentTileStyleRef.current = 'street';

    const accuracyCircle = L.circle([startLoc.lat, startLoc.lng], {
      radius: 35,
      color: '#10b981',
      weight: 1.5,
      fillColor: '#10b981',
      fillOpacity: 0.12,
      interactive: false,
    }).addTo(map);
    accuracyCircleRef.current = accuracyCircle;

    const exactDot = L.circleMarker([startLoc.lat, startLoc.lng], {
      radius: 5.5,
      color: '#ffffff',
      weight: 2.5,
      fillColor: '#059669',
      fillOpacity: 1,
      interactive: false,
    }).addTo(map);
    exactDotRef.current = exactDot;

    const marker = L.marker([startLoc.lat, startLoc.lng], {
      icon: buildAvatarMarkerIcon(
        userInfoRef.current.name,
        userInfoRef.current.photoURL,
        '#10b981',
        true
      ),
      zIndexOffset: 500,
    }).addTo(map);
    marker.bindTooltip(
      `${userInfoRef.current.name || 'You'} · ${startLoc.lat.toFixed(5)}, ${startLoc.lng.toFixed(5)}`,
      {
        direction: 'top',
        offset: [0, -58],
      }
    );
    markerRef.current = marker;

    const radiusCircle = L.circle([startLoc.lat, startLoc.lng], {
      radius: radiusMiles * 1609.344,
      color: '#10b981',
      weight: 1.5,
      dashArray: '6 6',
      fillColor: '#10b981',
      fillOpacity: 0.05,
      interactive: false,
    }).addTo(map);
    radiusCircleRef.current = radiusCircle;

    mapRef.current = map;
    const raf = requestAnimationFrame(() => map.invalidateSize(false));

    return () => {
      cancelAnimationFrame(raf);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markerRef.current = null;
      accuracyCircleRef.current = null;
      radiusCircleRef.current = null;
      exactDotRef.current = null;
      gigMarkerRef.current = null;
      navMarkerRef.current = null;
      routeLineRef.current = null;
      gigMarkersGroupRef.current = null;
      usersMarkersGroupRef.current = null;
    };
  }, []);

  // Keep visible search radius circle aligned with user's exact location and chosen miles
  useEffect(() => {
    const circle = radiusCircleRef.current;
    if (!circle) return;
    circle.setLatLng([displayLocation.lat, displayLocation.lng]);
    circle.setRadius(radiusMiles * 1609.344);
    circle.setStyle({
      opacity: navigationTarget ? 0 : 0.75,
      fillOpacity: navigationTarget ? 0 : 0.05,
    });
  }, [displayLocation.lat, displayLocation.lng, radiusMiles, navigationTarget]);

  // Sync marker position if initialLocation changes from parent
  useEffect(() => {
    const prev = lockedLocationRef.current;
    const coordsChanged =
      Math.abs(prev.lat - initialLocation.lat) > 1e-6 ||
      Math.abs(prev.lng - initialLocation.lng) > 1e-6;
    const labelChanged = prev.label !== initialLocation.label;
    if (!coordsChanged && !labelChanged) return;

    lockedLocationRef.current = initialLocation;
    setDisplayLocation(initialLocation);
    markerRef.current?.setLatLng([initialLocation.lat, initialLocation.lng]);
    markerRef.current?.setTooltipContent(
      `${userInfoRef.current.name || 'You'} · ${initialLocation.lat.toFixed(5)}, ${initialLocation.lng.toFixed(5)}`
    );
    exactDotRef.current?.setLatLng([initialLocation.lat, initialLocation.lng]);
    accuracyCircleRef.current?.setLatLng([initialLocation.lat, initialLocation.lng]);
  }, [initialLocation.lat, initialLocation.lng, initialLocation.label, initialLocation.countryCode]);

  // Live high-accuracy device GPS tracking so the user's exact location is plotted on the map
  useEffect(() => {
    if (isMinimized) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    let cancelled = false;

    const handleCoords = async (lat: number, lng: number, accuracy?: number, shouldCenter?: boolean) => {
      if (cancelled || !Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const updatedBase: SelectedLocation = {
        ...lockedLocationRef.current,
        lat,
        lng,
      };
      lockedLocationRef.current = updatedBase;
      setDisplayLocation(updatedBase);

      markerRef.current?.setLatLng([lat, lng]);
      markerRef.current?.setTooltipContent(
        `${userInfoRef.current.name || 'You'} · ${lat.toFixed(5)}, ${lng.toFixed(5)}`
      );
      exactDotRef.current?.setLatLng([lat, lng]);
      exactDotRef.current?.bringToFront();
      accuracyCircleRef.current?.setLatLng([lat, lng]);
      if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0) {
        accuracyCircleRef.current?.setRadius(Math.max(8, Math.min(accuracy, 200)));
        setLiveAccuracyMeters(Math.round(accuracy));
      }

      if (shouldCenter && mapRef.current && !focusTargetRef.current && !navigationTargetRef.current) {
        mapRef.current.setView([lat, lng], Math.max(mapRef.current.getZoom(), 16), {
          animate: true,
        });
      }

      const lastGeo = lastReverseGeocodeRef.current;
      const movedEnough =
        !lastGeo || approxDistanceMeters(lastGeo.lat, lastGeo.lng, lat, lng) > 50;

      if (movedEnough) {
        lastReverseGeocodeRef.current = { lat, lng };
        const resolved = await reverseGeocodeExactCoords(lat, lng);
        if (cancelled) return;
        const enriched: SelectedLocation = {
          lat,
          lng,
          label: resolved.label,
          countryCode: resolved.countryCode ?? lockedLocationRef.current.countryCode,
        };
        lockedLocationRef.current = enriched;
        setDisplayLocation(enriched);
        onExactLocationDetectedRef.current?.(enriched);
      } else {
        onExactLocationDetectedRef.current?.(updatedBase);
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const isFirst = !hasGpsFixRef.current;
        hasGpsFixRef.current = true;
        void handleCoords(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.accuracy,
          isFirst
        );
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 60000, timeout: 10000 }
    );

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const isFirst = !hasGpsFixRef.current;
        hasGpsFixRef.current = true;
        void handleCoords(
          pos.coords.latitude,
          pos.coords.longitude,
          pos.coords.accuracy,
          isFirst
        );
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 15000 }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [isMinimized]);

  // Switch between street and satellite tiles (skip redundant recreation on initial mount)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (currentTileStyleRef.current === mapStyle && tileLayerRef.current) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
      tileLayerRef.current = null;
    }
    const nextUrl = mapStyle === 'satellite' ? SATELLITE_TILE_URL : STREET_TILE_URL;
    tileLayerRef.current = L.tileLayer(nextUrl, {
      maxZoom: 19,
      updateWhenIdle: false,
      updateWhenZooming: false,
      keepBuffer: 2,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
    currentTileStyleRef.current = mapStyle;
  }, [mapStyle]);

  // Sync navigation origin when navigationTarget starts or live exact GPS updates meaningfully (>25m)
  useEffect(() => {
    if (!navigationTarget) {
      setNavOriginCoords(null);
      setDirectionsExpanded(false);
      lastRoutedOriginRef.current = null;
      return;
    }
    const targetKey = `${navigationTarget.lat.toFixed(5)},${navigationTarget.lng.toFixed(5)}`;
    const curLat = displayLocation.lat;
    const curLng = displayLocation.lng;
    const prev = lastRoutedOriginRef.current;
    if (
      !prev ||
      prev.targetKey !== targetKey ||
      approxDistanceMeters(prev.lat, prev.lng, curLat, curLng) > 25
    ) {
      lastRoutedOriginRef.current = { lat: curLat, lng: curLng, targetKey };
      setNavOriginCoords({ lat: curLat, lng: curLng });
    }
  }, [navigationTarget, displayLocation.lat, displayLocation.lng]);

  // Draw live road navigation route & turn-by-turn directions from user's exact location to business location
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

    if (!navigationTarget || !navOriginCoords) {
      setRouteSummary(null);
      setRoutingBusy(false);
      return;
    }

    let cancelled = false;
    const startLoc = navOriginCoords;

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
    map.fitBounds(bounds, { padding: [70, 110], maxZoom: 16, animate: true });

    const fetchRoute = async () => {
      setRoutingBusy(true);
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${startLoc.lng},${startLoc.lat};${navigationTarget.lng},${navigationTarget.lat}?overview=full&geometries=geojson&steps=true`;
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
          map.fitBounds(line.getBounds(), { padding: [70, 110], maxZoom: 16, animate: true });

          const rawSteps = Array.isArray(route?.legs?.[0]?.steps) ? route.legs[0].steps : [];
          const parsedSteps: RouteDirectionStep[] = rawSteps.map((s: any) => ({
            instruction: formatManeuverInstruction(s, navigationTarget.ownerName),
            distanceLabel: formatRouteDistance(Number(s?.distance)),
          }));

          setRouteSummary({
            distanceLabel: formatRouteDistance(Number(route.distance)),
            durationLabel: formatRouteDuration(Number(route.duration)),
            steps: parsedSteps,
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
      setRouteSummary({
        distanceLabel: formatRouteDistance(
          approxDistanceMeters(startLoc.lat, startLoc.lng, navigationTarget.lat, navigationTarget.lng)
        ),
        durationLabel: '',
        steps: [
          {
            instruction: `Head toward ${navigationTarget.label || navigationTarget.ownerName}`,
            distanceLabel: '',
          },
        ],
      });
    };

    void fetchRoute().finally(() => {
      if (!cancelled) setRoutingBusy(false);
    });

    return () => {
      cancelled = true;
    };
  }, [navigationTarget, navOriginCoords]);

  // Pan & zoom to a selected gig location without moving the user's locked avatar pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget || navigationTarget) return;
    if (gigMarkerRef.current) {
      gigMarkerRef.current.remove();
      gigMarkerRef.current = null;
    }
    const dot = L.circleMarker([focusTarget.lat, focusTarget.lng], {
      radius: 26,
      color: '#10b981',
      weight: 2.5,
      fillColor: '#10b981',
      fillOpacity: 0.16,
      interactive: false,
    }).addTo(map);
    dot.bindTooltip(focusTarget.label, { direction: 'bottom', offset: [0, 18] }).openTooltip();
    gigMarkerRef.current = dot;
    map.invalidateSize();
    map.setView([focusTarget.lat, focusTarget.lng], 16, { animate: true });
  }, [focusTarget?.nonce, navigationTarget]);

  // Render available casual gigs as circles with a green glowing highlight,
  // shrinking when zooming out and spaced so markers never touch each other.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (gigMarkersGroupRef.current) {
      gigMarkersGroupRef.current.remove();
      gigMarkersGroupRef.current = null;
    }

    const validGigs = Array.isArray(casualGigs)
      ? casualGigs.filter(
          (g) => Number.isFinite(g.lat) && Number.isFinite(g.lng) && (g.lat !== 0 || g.lng !== 0)
        )
      : [];
    if (validGigs.length === 0) return;

    const group = L.layerGroup().addTo(map);
    gigMarkersGroupRef.current = group;

    const markers: Array<{ gig: CasualGigMarkerItem; marker: L.Marker }> = [];

    const initialZoom = map.getZoom();
    let lastDiameter = getGigCircleDiameter(initialZoom);
    const minGapPxInit = Math.max(8, Math.round(lastDiameter * 0.35));
    const projectedInit = validGigs.map((gig) => {
      const pt = map.project([gig.lat, gig.lng], initialZoom);
      return { x: pt.x, y: pt.y };
    });
    const nonTouchingInit = resolveNonTouchingPositions(
      projectedInit,
      lastDiameter + minGapPxInit
    );

    for (let i = 0; i < validGigs.length; i++) {
      const gig = validGigs[i];
      const pos = nonTouchingInit[i];
      const adjustedLatLng = map.unproject(L.point(pos.x, pos.y), initialZoom);
      const priceStr = gig.priceLabel || (gig.price ? `${gig.currency || '$'}${gig.price}` : '');
      const m = L.marker(adjustedLatLng, {
        icon: buildGigCircleIcon(gig, lastDiameter),
        zIndexOffset: 320,
      });
      m.bindTooltip(
        priceStr ? `${gig.title} (${priceStr}) by ${gig.ownerName}` : `${gig.title} by ${gig.ownerName}`,
        { direction: 'top', offset: [0, -Math.round(lastDiameter / 2) - 6] }
      );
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
      markers.push({ gig, marker: m });
    }

    const syncGigCircles = () => {
      const zoom = map.getZoom();
      const diameter = getGigCircleDiameter(zoom);
      const diameterChanged = diameter !== lastDiameter;
      lastDiameter = diameter;
      const minGapPx = Math.max(8, Math.round(diameter * 0.35));
      const minCenterDist = diameter + minGapPx;

      const projected = markers.map(({ gig }) => {
        const pt = map.project([gig.lat, gig.lng], zoom);
        return { x: pt.x, y: pt.y };
      });
      const nonTouching = resolveNonTouchingPositions(projected, minCenterDist);

      for (let i = 0; i < markers.length; i++) {
        const { gig, marker } = markers[i];
        const pos = nonTouching[i];
        const adjustedLatLng = map.unproject(L.point(pos.x, pos.y), zoom);
        marker.setLatLng(adjustedLatLng);
        if (diameterChanged) {
          marker.setIcon(buildGigCircleIcon(gig, diameter));
          const tooltip = marker.getTooltip();
          if (tooltip) {
            tooltip.options.offset = L.point(0, -Math.round(diameter / 2) - 6);
          }
        }
      }
    };

    map.on('zoomend', syncGigCircles);

    return () => {
      map.off('zoomend', syncGigCircles);
      if (gigMarkersGroupRef.current) {
        gigMarkersGroupRef.current.remove();
        gigMarkersGroupRef.current = null;
      }
    };
  }, [casualGigs]);

  // Plot other active users at their exact coordinates on the map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (usersMarkersGroupRef.current) {
      usersMarkersGroupRef.current.remove();
      usersMarkersGroupRef.current = null;
    }
    if (!Array.isArray(otherUsers) || otherUsers.length === 0) return;

    const group = L.layerGroup();
    for (const u of otherUsers) {
      if (!Number.isFinite(u.lat) || !Number.isFinite(u.lng) || (u.lat === 0 && u.lng === 0)) continue;
      const exactUserDot = L.circleMarker([u.lat, u.lng], {
        radius: 4.5,
        color: '#ffffff',
        weight: 2,
        fillColor: '#0f172a',
        fillOpacity: 1,
        interactive: false,
      });
      const userPin = L.marker([u.lat, u.lng], {
        icon: buildAvatarMarkerIcon(u.name, u.photoURL, '#0f172a', false),
        zIndexOffset: 250,
      });
      const tipText = u.locationLabel
        ? `${u.name} · ${u.locationLabel} (${u.lat.toFixed(5)}, ${u.lng.toFixed(5)})`
        : `${u.name} · ${u.lat.toFixed(5)}, ${u.lng.toFixed(5)}`;
      userPin.bindTooltip(tipText, { direction: 'top', offset: [0, -58] });
      group.addLayer(exactUserDot);
      group.addLayer(userPin);
    }
    group.addTo(map);
    usersMarkersGroupRef.current = group;

    return () => {
      if (usersMarkersGroupRef.current) {
        usersMarkersGroupRef.current.remove();
        usersMarkersGroupRef.current = null;
      }
    };
  }, [otherUsers]);

  // Re-invalidate map size immediately when restored from minimized state
  useEffect(() => {
    if (!isMinimized && mapRef.current) {
      const raf = requestAnimationFrame(() => mapRef.current?.invalidateSize(false));
      return () => cancelAnimationFrame(raf);
    }
  }, [isMinimized]);

  // Update avatar icon if photo finishes loading from Supabase
  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setIcon(
        buildAvatarMarkerIcon(userName, userPhotoURL, '#10b981', true)
      );
      const cur = lockedLocationRef.current;
      markerRef.current.setTooltipContent(
        `${userName || 'You'} · ${cur.lat.toFixed(5)}, ${cur.lng.toFixed(5)}`
      );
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
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setRecentering(true);
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const accuracy = pos.coords.accuracy;
          hasGpsFixRef.current = true;
          markerRef.current?.setLatLng([lat, lng]);
          markerRef.current?.setTooltipContent(
            `${userInfoRef.current.name || 'You'} · ${lat.toFixed(5)}, ${lng.toFixed(5)}`
          );
          exactDotRef.current?.setLatLng([lat, lng]);
          exactDotRef.current?.bringToFront();
          accuracyCircleRef.current?.setLatLng([lat, lng]);
          if (typeof accuracy === 'number' && Number.isFinite(accuracy) && accuracy > 0) {
            accuracyCircleRef.current?.setRadius(Math.max(8, Math.min(accuracy, 200)));
            setLiveAccuracyMeters(Math.round(accuracy));
          }
          mapRef.current?.setView([lat, lng], 17, { animate: true });

          const resolved = await reverseGeocodeExactCoords(lat, lng);
          lastReverseGeocodeRef.current = { lat, lng };
          const exactLoc: SelectedLocation = {
            lat,
            lng,
            label: resolved.label,
            countryCode: resolved.countryCode ?? lockedLocationRef.current.countryCode,
          };
          lockedLocationRef.current = exactLoc;
          setDisplayLocation(exactLoc);
          onExactLocationDetectedRef.current?.(exactLoc);
          setRecentering(false);
        },
        () => {
          setRecentering(false);
          mapRef.current?.setView([startLoc.lat, startLoc.lng], 16, { animate: true });
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 10000 }
      );
      return;
    }

    mapRef.current?.setView([startLoc.lat, startLoc.lng], 16, { animate: true });
  };

  return (
    <div
      role="dialog"
      aria-modal={!isMinimized}
      aria-hidden={isMinimized}
      aria-label="Location map view"
      className={`fixed inset-0 z-30 flex flex-col bg-slate-200 ${
        isMinimized ? 'invisible pointer-events-none' : 'visible'
      }`}
    >
      {/* Full-bleed Map Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={containerRef} className="h-full w-full" />

        {/* Centered Search Bar at top of the map */}
        <div className="pointer-events-none absolute top-3 right-3 left-3 z-[460] flex justify-center">
          <div className="pointer-events-auto relative w-full max-w-md">
            <div className="flex items-center gap-2">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Back to home screen"
                  title="Back to home"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md transition hover:bg-slate-50 active:scale-95"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
              )}
              <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-slate-200 bg-white/95 px-4 shadow-md">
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
            </div>

            {searchResults.length > 0 && (
              <div className="mt-1.5 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                {searchResults.map((item) => (
                  <button
                    key={item.placeId}
                    type="button"
                    onClick={() => handleSelectSearchResult(item)}
                    className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-slate-50"
                  >
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-black" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold break-words text-slate-900">{item.title}</p>
                      {item.subtitle && (
                        <p className="text-[11px] break-words text-slate-500">{item.subtitle}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {!navigationTarget && onChangeRadiusMiles && (
              <div className="mt-2 flex flex-col items-start">
                <button
                  type="button"
                  onClick={() => setRadiusOpen((prev) => !prev)}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-1 text-left text-[11px] font-bold text-slate-800 shadow-sm transition hover:border-emerald-400"
                >
                  <MapPin className="h-3 w-3 shrink-0 text-emerald-600" />
                  <span className="leading-tight break-words tabular-nums">
                    Within {radiusMiles} mi · {casualGigs.length} {casualGigs.length === 1 ? 'gig' : 'gigs'}
                  </span>
                </button>

                {radiusOpen && (
                  <div className="mt-1.5 w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-900">
                        Nearby gig distance (miles)
                      </span>
                      <button
                        type="button"
                        onClick={() => setRadiusOpen(false)}
                        aria-label="Close radius selector"
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-1">
                      {[1, 5, 10, 25, 50].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            onChangeRadiusMiles(m);
                            setRadiusOpen(false);
                          }}
                          className={`flex-1 rounded-lg py-1 text-[11px] font-semibold transition tabular-nums ${
                            radiusMiles === m
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {m} mi
                        </button>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const parsed = parseFloat(mapMilesDraft);
                        if (Number.isFinite(parsed) && parsed > 0) {
                          const clamped = Math.min(500, Math.max(0.5, Math.round(parsed * 10) / 10));
                          onChangeRadiusMiles(clamped);
                          setMapMilesDraft(String(clamped));
                          setRadiusOpen(false);
                        }
                      }}
                      className="mt-2 flex items-center gap-1.5"
                    >
                      <input
                        type="number"
                        min={0.5}
                        max={500}
                        step="any"
                        aria-label="Custom radius in miles"
                        value={mapMilesDraft}
                        onChange={(e) => setMapMilesDraft(e.target.value)}
                        placeholder="Custom miles"
                        className="h-8 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-black focus:bg-white tabular-nums"
                      />
                      <button
                        type="submit"
                        className="h-8 rounded-lg bg-slate-900 px-3 text-[11px] font-bold text-white hover:bg-black"
                      >
                        Apply mi
                      </button>
                    </form>
                  </div>
                )}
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
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md transition hover:bg-slate-50 active:scale-95"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md transition hover:bg-slate-50 active:scale-95"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md transition hover:bg-slate-50 active:scale-95"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMapStyle((prev) => (prev === 'street' ? 'satellite' : 'street'))}
            aria-label={mapStyle === 'satellite' ? 'Switch to street map' : 'Switch to satellite view'}
            title={mapStyle === 'satellite' ? 'Switch to street map' : 'Switch to satellite view'}
            className={`flex h-10 w-10 items-center justify-center rounded-full border shadow-md transition active:scale-95 ${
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
            aria-label="Center on my exact location"
            title="Center on my exact location"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-black shadow-md transition hover:bg-slate-50 active:scale-95"
          >
            {recentering ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Crosshair className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Active Road Navigation Card (from exact GPS location to business location) */}
        {navigationTarget && (() => {
          const scheduleText = formatStartSchedule(
            navigationTarget.startDate,
            navigationTarget.startTime
          );
          const steps = routeSummary?.steps || [];
          const nextStep = steps[0];
          return (
            <div className="pointer-events-none absolute right-3 bottom-12 left-3 z-[460] flex justify-center">
              <div className="pointer-events-auto w-full max-w-md overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-xl">
                <div className="flex items-start gap-3 p-3">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    {routingBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Navigation className="h-4 w-4" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-snug font-bold break-words text-slate-900">
                      Road Directions to {navigationTarget.ownerName}
                    </p>
                    <p className="text-[11px] leading-snug break-words text-slate-600 tabular-nums">
                      {routeSummary
                        ? `${[routeSummary.distanceLabel, routeSummary.durationLabel].filter(Boolean).join(' · ')} · ${navigationTarget.label}`
                        : `Calculating route from your exact location · ${navigationTarget.label}`}
                    </p>
                    {scheduleText && (
                      <p className="mt-0.5 flex items-start gap-1 text-[11px] leading-snug font-semibold text-emerald-700 tabular-nums">
                        <Calendar className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="break-words">Starts {scheduleText}</span>
                      </p>
                    )}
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

                {nextStep && (
                  <div className="border-t border-slate-100 bg-slate-50/80 px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-start gap-1.5 text-[11px] font-semibold text-slate-800">
                        <CornerUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span className="leading-snug break-words">{nextStep.instruction}</span>
                        {nextStep.distanceLabel && (
                          <span className="shrink-0 text-slate-500 tabular-nums">
                            ({nextStep.distanceLabel})
                          </span>
                        )}
                      </div>
                      {steps.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDirectionsExpanded((prev) => !prev)}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <span>{directionsExpanded ? 'Hide' : `Steps (${steps.length})`}</span>
                          {directionsExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronUp className="h-3 w-3" />
                          )}
                        </button>
                      )}
                    </div>

                    {directionsExpanded && steps.length > 0 && (
                      <ol className="mt-2 max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                        {steps.map((st, idx) => (
                          <li
                            key={`${idx}_${st.instruction}`}
                            className="flex items-baseline justify-between gap-2 py-1.5 text-[11px]"
                          >
                            <span className="text-slate-800">
                              <span className="mr-1.5 font-semibold text-slate-400 tabular-nums">
                                {idx + 1}.
                              </span>
                              {st.instruction}
                            </span>
                            {st.distanceLabel && (
                              <span className="shrink-0 font-medium text-slate-500 tabular-nums">
                                {st.distanceLabel}
                              </span>
                            )}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Own Business Gig Post Card on the Map (Edit or Delete directly from map) */}
        {selectedOwnMapGig && !navigationTarget && (
          <div className="pointer-events-none absolute right-3 bottom-24 left-3 z-[465] flex justify-center">
            <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-snug font-bold break-words text-slate-900">
                    {selectedOwnMapGig.title}
                  </p>
                  <p className="text-[11px] leading-snug break-words text-slate-500">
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
                {onSelectGig && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedOwnMapGig;
                      setSelectedOwnMapGig(null);
                      setConfirmDeleteId(null);
                      onSelectGig(target);
                    }}
                    className="inline-flex h-8 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 hover:bg-slate-50"
                  >
                    View
                  </button>
                )}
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

        {/* Bottom Locked Location Info Pill */}
        {!navigationTarget && !hideBottomPill && !selectedOwnMapGig && (
          <div
            className={`pointer-events-none absolute right-3 left-3 z-[450] flex justify-center ${
              bottomPillOffset ? 'bottom-32' : 'bottom-12'
            }`}
          >
            <div className="pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-lg">
              <div className="mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-900 text-white">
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold break-words text-slate-900">{userName}</p>
                  {liveAccuracyMeters !== null && (
                    <span className="shrink-0 text-[10px] font-semibold text-emerald-700">
                      ±{liveAccuracyMeters}m
                    </span>
                  )}
                </div>
                <p className="flex items-start gap-1 text-[11px] leading-snug text-slate-500">
                  <Lock className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                  <span className="break-words">{displayLocation.label}</span>
                </p>
                <p className="font-mono text-[10px] break-all text-slate-400">
                  {displayLocation.lat.toFixed(5)}, {displayLocation.lng.toFixed(5)}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
