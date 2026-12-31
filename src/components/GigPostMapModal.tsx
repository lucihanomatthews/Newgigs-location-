import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  Globe,
  ListOrdered,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  Minus,
  Navigation,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Send,
  Volume2,
  VolumeX,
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
import {
  buildLocationCandidates,
  fetchRoadDirections,
  findActiveStepIndex,
  formatEtaTimeLabel,
  formatKilosLabel,
  formatStepDistance,
  formatTravelTimeLabel,
  geocodeLocationCandidate,
  haversineKm,
  speakNavigationText,
  type RoadDirectionStep,
  type RoadLatLng,
  type RoadRouteSummary,
} from '../lib/roadNavigation';

interface GigPostMapModalProps {
  open: boolean;
  gigs: GigListing[];
  initialGigId?: string | null;
  autoNavigate?: boolean;
  userId: string;
  requests: GigApplicationRequest[];
  onlineUsers?: Record<string, boolean>;
  onClose: () => void;
  onApplyGig: (gig: GigListing) => void;
  onInspectWaiting?: (req: GigApplicationRequest, gig: GigListing) => void;
}

const ARRIVAL_RADIUS_KM = 0.06; // 60 meters

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderTurnIcon(maneuverType: string, modifier: string, className = 'h-4 w-4') {
  if (maneuverType === 'arrive') {
    return <Flag className={className} strokeWidth={2.3} />;
  }
  if (
    maneuverType === 'roundabout' ||
    maneuverType === 'rotary' ||
    maneuverType === 'roundabout turn' ||
    maneuverType === 'exit roundabout' ||
    maneuverType === 'exit rotary'
  ) {
    return <RotateCw className={className} strokeWidth={2.3} />;
  }
  if (modifier === 'uturn') {
    return <RotateCcw className={className} strokeWidth={2.3} />;
  }
  if (modifier.includes('left')) {
    return <CornerUpLeft className={className} strokeWidth={2.3} />;
  }
  if (modifier.includes('right')) {
    return <CornerUpRight className={className} strokeWidth={2.3} />;
  }
  if (maneuverType === 'depart') {
    return <Navigation className={className} strokeWidth={2.3} />;
  }
  return <ArrowUp className={className} strokeWidth={2.3} />;
}

async function resolveGigCoords(
  gig: GigListing,
  signal: AbortSignal
): Promise<RoadLatLng | null> {
  if (typeof gig.lat === 'number' && typeof gig.lng === 'number') {
    return { lat: gig.lat, lng: gig.lng };
  }
  const candidates = buildLocationCandidates(gig.address, gig.location);
  for (const candidate of candidates) {
    if (signal.aborted) return null;
    const found = await geocodeLocationCandidate(candidate, signal);
    if (found) return found;
  }
  return null;
}

function makeGigPinIcon(selected: boolean, isCustomPin = false): L.DivIcon {
  const size = selected ? 36 : 28;
  const bg = selected ? (isCustomPin ? '#047857' : '#059669') : '#0f172a';
  const border = selected ? '#ffffff' : '#10b981';
  const ring = selected
    ? '<span class="user-pin-pulse" style="position:absolute;inset:-6px;border-radius:9999px;background:#10b981;opacity:0.45;"></span>'
    : '';
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
      ${ring}
      <div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid ${border};box-shadow:0 4px 12px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:${selected ? 13 : 11}px;font-weight:800;">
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
  autoNavigate = false,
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
  const routeCasingRef = useRef<L.Polyline | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const routeBadgeMarkerRef = useRef<L.Marker | null>(null);
  const stepFocusMarkerRef = useRef<L.CircleMarker | null>(null);
  const fittedRef = useRef(false);
  const lastRoutedFromRef = useRef<RoadLatLng | null>(null);
  const lastRoutedToRef = useRef<RoadLatLng | null>(null);
  const lastRoutedGigIdRef = useRef<string | null>(null);
  const spokenStartRef = useRef(false);
  const spokenArrivedRef = useRef(false);
  const lastSpokenStepRef = useRef<string>('');

  const [coordsMap, setCoordsMap] = useState<Record<string, RoadLatLng>>({});
  const [customPins, setCustomPins] = useState<Record<string, RoadLatLng>>({});
  const [geocoding, setGeocoding] = useState(false);
  const [userCoords, setUserCoords] = useState<RoadLatLng | null>(null);
  const [locatingUser, setLocatingUser] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [selectedGigId, setSelectedGigId] = useState<string | null>(
    initialGigId || gigs[0]?.id || null
  );
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [followUser, setFollowUser] = useState(false);
  const [pickPinMode, setPickPinMode] = useState(false);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [selectedStepIdx, setSelectedStepIdx] = useState<number | null>(null);
  const [routingNow, setRoutingNow] = useState(false);
  const [routeAttemptKey, setRouteAttemptKey] = useState(0);
  const [arrived, setArrived] = useState(false);
  const [routeSummary, setRouteSummary] = useState<RoadRouteSummary | null>(null);

  const pickPinModeRef = useRef(false);
  const selectedGigIdRef = useRef<string | null>(selectedGigId);
  const navigatingRef = useRef(false);
  const voiceMutedRef = useRef(false);

  useEffect(() => {
    pickPinModeRef.current = pickPinMode;
  }, [pickPinMode]);

  useEffect(() => {
    selectedGigIdRef.current = selectedGigId;
  }, [selectedGigId]);

  useEffect(() => {
    navigatingRef.current = navigating;
  }, [navigating]);

  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
  }, [voiceMuted]);

  // Preload speech synthesis voices cleanly
  useEffect(() => {
    if (!open || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const warm = () => {
      window.speechSynthesis.getVoices();
    };
    warm();
    window.speechSynthesis.addEventListener?.('voiceschanged', warm);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', warm);
    };
  }, [open]);

  // Reset modal navigation state whenever opened
  useEffect(() => {
    if (!open) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    const targetId = initialGigId || gigs[0]?.id || null;
    setSelectedGigId(targetId);
    setDetailsExpanded(false);
    setDirectionsOpen(false);
    setSelectedStepIdx(null);
    setPickPinMode(false);
    setArrived(false);
    setNavigating(Boolean(autoNavigate));
    setFollowUser(Boolean(autoNavigate));
    fittedRef.current = false;
    spokenStartRef.current = false;
    spokenArrivedRef.current = false;
    lastSpokenStepRef.current = '';
    lastRoutedFromRef.current = null;
    lastRoutedToRef.current = null;
    lastRoutedGigIdRef.current = null;
  }, [open, initialGigId, autoNavigate, gigs]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickPinModeRef.current) {
          setPickPinMode(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const applyGpsPosition = useCallback((pos: GeolocationPosition) => {
    setLocatingUser(false);
    setGpsError(null);
    setUserCoords({
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
    });
  }, []);

  const requestUserLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Location services are unavailable on this device.');
      return;
    }
    setLocatingUser(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => applyGpsPosition(pos),
      (err) => {
        setLocatingUser(false);
        setGpsError(
          err?.code === 1
            ? 'Allow location access to navigate from your exact position.'
            : 'Could not lock exact GPS yet. Tap retry to try again.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  }, [applyGpsPosition]);

  // Continuous live GPS watching while map is open so user/service moves in real time
  useEffect(() => {
    if (!open) return;
    if (!navigator.geolocation) {
      setGpsError('Location services are unavailable on this device.');
      return;
    }
    requestUserLocation();

    const watchId = navigator.geolocation.watchPosition(
      (pos) => applyGpsPosition(pos),
      () => {
        // Keep existing GPS or error message without spamming
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 1500 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [open, requestUserLocation, applyGpsPosition]);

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

  const effectiveCoordsMap = useMemo(() => {
    return { ...coordsMap, ...customPins };
  }, [coordsMap, customPins]);

  // Initialize Leaflet map
  useEffect(() => {
    if (!open) return;
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const firstCoord =
      (initialGigId && effectiveCoordsMap[initialGigId]) ||
      Object.values(effectiveCoordsMap)[0] ||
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

    map.on('dragstart', () => {
      setFollowUser(false);
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (!pickPinModeRef.current) return;
      const targetGigId = selectedGigIdRef.current;
      if (!targetGigId) return;
      const nextPin: RoadLatLng = { lat: ev.latlng.lat, lng: ev.latlng.lng };
      setCustomPins((prev) => ({ ...prev, [targetGigId]: nextPin }));
      setPickPinMode(false);
      setArrived(false);
      spokenArrivedRef.current = false;
      lastRoutedToRef.current = null;
      setRouteAttemptKey((k) => k + 1);
    });

    mapRef.current = map;
    window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current.clear();
      userMarkerRef.current = null;
      routeCasingRef.current = null;
      routeLineRef.current = null;
      routeBadgeMarkerRef.current = null;
      stepFocusMarkerRef.current = null;
      fittedRef.current = false;
      lastRoutedFromRef.current = null;
      lastRoutedToRef.current = null;
      lastRoutedGigIdRef.current = null;
    };
  }, [open]);

  // Update crosshair cursor while setting a custom pin on the map
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;
    container.style.cursor = pickPinMode ? 'crosshair' : '';
  }, [pickPinMode]);

  const selectedGig = useMemo(
    () => gigs.find((g) => g.id === selectedGigId) || gigs[0] || null,
    [gigs, selectedGigId]
  );

  // Render GiG markers & user marker
  useEffect(() => {
    const map = mapRef.current;
    if (!open || !map) return;

    const validIds = new Set<string>();
    for (const gig of gigs) {
      const coord = effectiveCoordsMap[gig.id];
      if (!coord) continue;
      validIds.add(gig.id);
      const isSelected = gig.id === selectedGig?.id;
      const isCustom = Boolean(customPins[gig.id]);
      const formattedPay = formatCurrencyText(gig.pay, userCurrency, gig.currencyCode);
      const popupHtml = `<strong>${escapeHtml(gig.title)}</strong>${
        formattedPay
          ? `<br/><span style="color:#047857;font-weight:700;">${escapeHtml(formattedPay)}</span>`
          : ''
      }${gig.location ? `<br/><span style="color:#475569;">${escapeHtml(gig.location)}</span>` : ''}${
        isCustom
          ? '<br/><span style="color:#047857;font-size:11px;font-weight:600;">Custom pin location</span>'
          : ''
      }`;

      const existing = markersRef.current.get(gig.id);
      if (existing) {
        existing.setLatLng([coord.lat, coord.lng]);
        existing.setIcon(makeGigPinIcon(isSelected, isCustom));
        existing.setZIndexOffset(isSelected ? 500 : 100);
        existing.setPopupContent(popupHtml);
      } else {
        const marker = L.marker([coord.lat, coord.lng], {
          icon: makeGigPinIcon(isSelected, isCustom),
          zIndexOffset: isSelected ? 500 : 100,
        })
          .bindPopup(popupHtml)
          .addTo(map);

        marker.on('click', () => {
          if (pickPinModeRef.current) return;
          setSelectedGigId(gig.id);
          setDetailsExpanded(false);
          setSelectedStepIdx(null);
          setArrived(false);
          spokenArrivedRef.current = false;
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
          zIndexOffset: 400,
        })
          .bindPopup('Your exact location (Start)')
          .addTo(map);
      }

      if (followUser && navigating) {
        map.panTo([userCoords.lat, userCoords.lng], { animate: true, duration: 0.55 });
      }
    }

    if (!fittedRef.current) {
      const points: [number, number][] = [];
      if (selectedGig && effectiveCoordsMap[selectedGig.id]) {
        const c = effectiveCoordsMap[selectedGig.id];
        points.push([c.lat, c.lng]);
      } else {
        for (const id of validIds) {
          const c = effectiveCoordsMap[id];
          if (c) points.push([c.lat, c.lng]);
        }
      }
      if (userCoords && points.length > 0 && (initialGigId || navigating)) {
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
  }, [
    open,
    gigs,
    effectiveCoordsMap,
    customPins,
    selectedGig,
    userCoords,
    userCurrency,
    initialGigId,
    followUser,
    navigating,
  ]);

  // Compute & draw exact road route + turn-by-turn steps between userCoords & selectedGig
  useEffect(() => {
    const map = mapRef.current;
    if (!open || !map) return;

    const gigCoord = selectedGig ? effectiveCoordsMap[selectedGig.id] : null;
    if (!userCoords || !gigCoord) {
      setRouteSummary(null);
      if (routeCasingRef.current) {
        routeCasingRef.current.remove();
        routeCasingRef.current = null;
      }
      if (routeLineRef.current) {
        routeLineRef.current.remove();
        routeLineRef.current = null;
      }
      if (routeBadgeMarkerRef.current) {
        routeBadgeMarkerRef.current.remove();
        routeBadgeMarkerRef.current = null;
      }
      return;
    }

    const straightKm = haversineKm(userCoords, gigCoord);
    if (navigating && straightKm <= ARRIVAL_RADIUS_KM) {
      setArrived(true);
      if (!spokenArrivedRef.current) {
        spokenArrivedRef.current = true;
        if (!voiceMutedRef.current) {
          speakNavigationText('Arrived at GiG post destination.');
        }
      }
    } else if (straightKm > ARRIVAL_RADIUS_KM + 0.03) {
      setArrived(false);
    }

    const prevFrom = lastRoutedFromRef.current;
    const prevTo = lastRoutedToRef.current;
    const sameGig = lastRoutedGigIdRef.current === selectedGig.id;
    const movedEnough =
      !prevFrom ||
      !prevTo ||
      !sameGig ||
      haversineKm(prevFrom, userCoords) >= 0.02 ||
      haversineKm(prevTo, gigCoord) >= 0.015;

    if (!movedEnough) {
      return;
    }

    lastRoutedFromRef.current = userCoords;
    lastRoutedToRef.current = gigCoord;
    lastRoutedGigIdRef.current = selectedGig.id;

    const controller = new AbortController();
    setRoutingNow(true);

    void fetchRoadDirections(userCoords, gigCoord, controller.signal).then((stats) => {
      setRoutingNow(false);
      if (controller.signal.aborted || !mapRef.current) return;

      const activeIdx = findActiveStepIndex(stats.steps, userCoords);
      const activeStepObj = stats.steps[activeIdx] || stats.steps[0];
      const computedNextStep = activeStepObj?.instruction || stats.nextStep;

      const enriched: RoadRouteSummary = {
        ...stats,
        nextStep: computedNextStep,
      };
      setRouteSummary(enriched);

      if (navigatingRef.current && !voiceMutedRef.current) {
        if (!spokenStartRef.current && stats.distanceKm > ARRIVAL_RADIUS_KM) {
          spokenStartRef.current = true;
          speakNavigationText(
            computedNextStep ? `Start navigation. ${computedNextStep}.` : 'Start navigation.'
          );
          if (computedNextStep) {
            lastSpokenStepRef.current = computedNextStep;
          }
        } else if (
          computedNextStep &&
          computedNextStep !== lastSpokenStepRef.current &&
          stats.distanceKm > ARRIVAL_RADIUS_KM
        ) {
          lastSpokenStepRef.current = computedNextStep;
          speakNavigationText(computedNextStep);
        }
      }

      const routePoints: RoadLatLng[] = [...stats.coords];
      if (haversineKm(userCoords, routePoints[0]) > 0.004) {
        routePoints.unshift(userCoords);
      }
      if (haversineKm(gigCoord, routePoints[routePoints.length - 1]) > 0.004) {
        routePoints.push(gigCoord);
      }
      const latLngs = routePoints.map((c) => [c.lat, c.lng] as [number, number]);

      if (routeCasingRef.current) {
        routeCasingRef.current.setLatLngs(latLngs);
        routeCasingRef.current.setStyle({
          opacity: stats.isRoadRoute ? 0.34 : 0.15,
        });
      } else {
        routeCasingRef.current = L.polyline(latLngs, {
          color: '#064e3b',
          weight: 9,
          opacity: stats.isRoadRoute ? 0.34 : 0.15,
          lineJoin: 'round',
          lineCap: 'round',
        }).addTo(mapRef.current);
      }

      if (routeLineRef.current) {
        routeLineRef.current.setLatLngs(latLngs);
        routeLineRef.current.setStyle({
          dashArray: stats.isRoadRoute ? undefined : '8, 8',
          weight: navigatingRef.current ? 5.5 : 4.5,
        });
      } else {
        routeLineRef.current = L.polyline(latLngs, {
          color: '#059669',
          weight: navigatingRef.current ? 5.5 : 4.5,
          opacity: 0.92,
          lineJoin: 'round',
          lineCap: 'round',
          dashArray: stats.isRoadRoute ? undefined : '8, 8',
        }).addTo(mapRef.current);
      }

      // Floating route pill badge at route midpoint
      const midPt = routePoints[Math.floor(routePoints.length / 2)] || gigCoord;
      const badgeHtml = `<div style="display:inline-flex;align-items:center;gap:6px;white-space:nowrap;border-radius:9999px;background:#0f172a;color:#ffffff;border:2px solid #10b981;padding:4px 10px;font-size:11px;font-weight:700;box-shadow:0 4px 14px rgba(15,23,42,0.35);">
        <span style="color:#6ee7b7;">${escapeHtml(formatTravelTimeLabel(stats.durationMin))}</span>
        <span style="opacity:0.45;">•</span>
        <span>${escapeHtml(formatKilosLabel(stats.distanceKm))}</span>
      </div>`;
      const badgeIcon = L.divIcon({
        className: '',
        html: badgeHtml,
        iconSize: [140, 28],
        iconAnchor: [70, 14],
      });

      if (routeBadgeMarkerRef.current) {
        routeBadgeMarkerRef.current.setLatLng([midPt.lat, midPt.lng]);
        routeBadgeMarkerRef.current.setIcon(badgeIcon);
      } else {
        routeBadgeMarkerRef.current = L.marker([midPt.lat, midPt.lng], {
          icon: badgeIcon,
          interactive: false,
          zIndexOffset: 250,
        }).addTo(mapRef.current);
      }
    });

    return () => controller.abort();
  }, [open, selectedGig, effectiveCoordsMap, userCoords, navigating, routeAttemptKey]);

  const handleStartNavigation = () => {
    if (!selectedGig) return;
    requestUserLocation();
    const coord = effectiveCoordsMap[selectedGig.id];
    if (!coord) {
      // Prompt user to tap anywhere on map if location wasn't geocoded automatically
      setPickPinMode(true);
      setNavigating(true);
      setFollowUser(false);
      return;
    }

    setNavigating(true);
    setFollowUser(true);
    setDetailsExpanded(false);
    setPickPinMode(false);
    setArrived(false);
    spokenStartRef.current = false;
    spokenArrivedRef.current = false;
    lastSpokenStepRef.current = '';
    lastRoutedFromRef.current = null;
    setRouteAttemptKey((k) => k + 1);

    const map = mapRef.current;
    if (map) {
      if (userCoords) {
        map.fitBounds(
          L.latLngBounds([
            [userCoords.lat, userCoords.lng],
            [coord.lat, coord.lng],
          ]),
          { padding: [85, 130] }
        );
      } else {
        map.flyTo([coord.lat, coord.lng], 15, { duration: 0.55 });
      }
    }
  };

  const handleStopNavigation = () => {
    setNavigating(false);
    setFollowUser(false);
    setDirectionsOpen(false);
    setPickPinMode(false);
    setSelectedStepIdx(null);
    if (stepFocusMarkerRef.current) {
      stepFocusMarkerRef.current.remove();
      stepFocusMarkerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const handleSelectStepOnMap = (step: RoadDirectionStep) => {
    const map = mapRef.current;
    if (!map) return;
    setFollowUser(false);
    setSelectedStepIdx(step.index);
    map.setView([step.location.lat, step.location.lng], Math.max(map.getZoom(), 16), {
      animate: true,
    });
    if (stepFocusMarkerRef.current) {
      stepFocusMarkerRef.current.setLatLng([step.location.lat, step.location.lng]);
    } else {
      stepFocusMarkerRef.current = L.circleMarker([step.location.lat, step.location.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: '#059669',
        fillOpacity: 0.95,
      }).addTo(map);
    }
  };

  const focusGigOnMap = (gig: GigListing) => {
    setSelectedGigId(gig.id);
    setDetailsExpanded(false);
    setSelectedStepIdx(null);
    setArrived(false);
    spokenArrivedRef.current = false;
    lastRoutedGigIdRef.current = null;
    const coord = effectiveCoordsMap[gig.id];
    const map = mapRef.current;
    if (map && coord) {
      if (navigating && userCoords) {
        map.fitBounds(
          L.latLngBounds([
            [userCoords.lat, userCoords.lng],
            [coord.lat, coord.lng],
          ]),
          { padding: [85, 130] }
        );
      } else {
        map.flyTo([coord.lat, coord.lng], Math.max(map.getZoom(), 14), { duration: 0.55 });
      }
      markersRef.current.get(gig.id)?.openPopup();
    }
  };

  const handleResetCustomPin = () => {
    if (!selectedGig) return;
    setCustomPins((prev) => {
      const next = { ...prev };
      delete next[selectedGig.id];
      return next;
    });
    lastRoutedToRef.current = null;
    setRouteAttemptKey((k) => k + 1);
  };

  if (!open) return null;

  const selectedIndex = selectedGig ? gigs.findIndex((g) => g.id === selectedGig.id) : -1;
  const selectedCoord = selectedGig ? effectiveCoordsMap[selectedGig.id] : null;
  const isCustomPin = selectedGig ? Boolean(customPins[selectedGig.id]) : false;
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
  const pinnedCount = gigs.filter((g) => Boolean(effectiveCoordsMap[g.id])).length;

  const steps = routeSummary?.steps || [];
  const activeStepIndex = steps.length > 0 ? findActiveStepIndex(steps, userCoords) : 0;
  const activeStep = steps[activeStepIndex] || steps[0] || null;
  const currentInstruction = arrived
    ? 'Arrived at GiG post destination'
    : activeStep?.instruction ||
      routeSummary?.nextStep ||
      (selectedCoord
        ? routeSummary?.isRoadRoute === false
          ? 'Follow highlighted route to GiG post'
          : 'Calculating road directions…'
        : 'Tap "Pin on map" to place the GiG destination');

  const handleFitRouteOrAll = () => {
    const map = mapRef.current;
    if (!map) return;
    setFollowUser(false);
    if (navigating && selectedCoord && userCoords) {
      map.fitBounds(
        L.latLngBounds([
          [userCoords.lat, userCoords.lng],
          [selectedCoord.lat, selectedCoord.lng],
        ]),
        { padding: [85, 130] }
      );
      return;
    }
    const pts: [number, number][] = [];
    for (const gig of gigs) {
      const c = effectiveCoordsMap[gig.id];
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
    if (navigating) {
      setFollowUser(true);
    }
    const map = mapRef.current;
    if (map && userCoords) {
      map.flyTo([userCoords.lat, userCoords.lng], 16, { duration: 0.5 });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GiG posts map and navigation"
      className="fixed inset-0 z-50 flex flex-col bg-slate-100"
    >
      <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

      {/* Top floating header OR active turn-by-turn navigation banner */}
      <div className="pointer-events-none relative z-20 flex flex-col gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4">
        {navigating ? (
          <div className="pointer-events-auto mx-auto flex w-full max-w-xl items-center justify-between gap-2.5 rounded-2xl border border-emerald-400/30 bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950 px-3.5 py-3 text-white shadow-xl backdrop-blur-md">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/20 text-emerald-300">
                {arrived ? (
                  <CheckCircle2 className="h-5 w-5" strokeWidth={2.3} />
                ) : activeStep ? (
                  renderTurnIcon(activeStep.maneuverType, activeStep.modifier, 'h-5 w-5')
                ) : (
                  <Navigation className="h-5 w-5" strokeWidth={2.3} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold tracking-wider text-emerald-300 uppercase">
                  {arrived
                    ? 'Arrived'
                    : routingNow
                      ? 'Updating road route…'
                      : 'Navigating to GiG post'}
                </p>
                <p className="mt-0.5 break-words text-sm font-bold leading-snug text-white">
                  {currentInstruction}
                </p>
                {activeStep && !arrived && activeStep.distanceM > 0 && (
                  <p className="mt-0.5 text-[11px] font-medium text-slate-300">
                    In {formatStepDistance(activeStep.distanceM)}
                    {activeStep.roadName ? ` · ${activeStep.roadName}` : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const nextMuted = !voiceMuted;
                  setVoiceMuted(nextMuted);
                  if (nextMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                }}
                aria-label={voiceMuted ? 'Unmute voice guidance' : 'Mute voice guidance'}
                title={voiceMuted ? 'Unmute voice' : 'Mute voice'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
              >
                {voiceMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close GiGs map"
                title="Close map"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2">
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
        )}

        {pickPinMode && (
          <div className="pointer-events-auto mx-auto flex w-full max-w-md items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50/95 px-3.5 py-2 text-xs font-semibold text-emerald-900 shadow-md backdrop-blur-md">
            <span className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>Tap anywhere on the map to set the GiG destination</span>
            </span>
            <button
              type="button"
              onClick={() => setPickPinMode(false)}
              className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        )}

        {gpsError && (
          <div className="pointer-events-auto mx-auto flex w-full max-w-md items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3.5 py-2 text-[11px] font-medium text-amber-900 shadow-md backdrop-blur-md">
            <span>{gpsError}</span>
            <button
              type="button"
              onClick={requestUserLocation}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
            >
              <RefreshCw className={`h-3 w-3 ${locatingUser ? 'animate-spin' : ''}`} />
              <span>Retry GPS</span>
            </button>
          </div>
        )}
      </div>

      {/* Bottom controls + Expandable Turn-by-Turn Drawer + Selected GiG Post Card */}
      <div className="pointer-events-none relative z-20 mt-auto flex flex-col gap-2.5 p-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:p-4">
        <div className="flex items-end justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCenterUser}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold shadow-md backdrop-blur-md transition ${
                followUser && navigating
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
              }`}
            >
              <LocateFixed
                className={`h-3.5 w-3.5 ${
                  followUser && navigating ? 'text-white' : 'text-blue-600'
                } ${locatingUser ? 'animate-pulse' : ''}`}
              />
              <span>{followUser && navigating ? 'Following' : 'My location'}</span>
            </button>
            <button
              type="button"
              onClick={handleFitRouteOrAll}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur-md transition hover:bg-white"
            >
              <Compass className="h-3.5 w-3.5 text-emerald-700" />
              <span>{navigating ? 'Full route' : 'Fit all'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPickPinMode((prev) => !prev)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold shadow-md backdrop-blur-md transition ${
                pickPinMode
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white'
              }`}
            >
              <MapPin
                className={`h-3.5 w-3.5 ${pickPinMode ? 'text-white' : 'text-emerald-700'}`}
              />
              <span>{pickPinMode ? 'Tap map…' : 'Pin on map'}</span>
            </button>
            {isCustomPin && (
              <button
                type="button"
                onClick={handleResetCustomPin}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-slate-200 bg-white/95 px-3 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur-md transition hover:bg-white"
              >
                <RotateCcw className="h-3 w-3 text-slate-500" />
                <span>Reset pin</span>
              </button>
            )}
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

        {/* Turn-by-turn road directions list drawer */}
        {navigating && directionsOpen && (
          <div className="pointer-events-auto mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <ListOrdered className="h-4 w-4 text-emerald-700" />
                <p className="text-xs font-bold text-slate-900">
                  Road Directions ({steps.length} steps)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectionsOpen(false)}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                Close
              </button>
            </div>
            {steps.length === 0 ? (
              <p className="p-3.5 text-xs text-slate-500">
                {routeSummary?.isRoadRoute === false
                  ? 'Showing direct path to GiG location (street step details unavailable for this area).'
                  : 'Waiting for exact GPS and GiG pin to calculate road steps…'}
              </p>
            ) : (
              <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
                {steps.map((step) => {
                  const isActive = step.index === activeStepIndex;
                  const isFocused = step.index === selectedStepIdx;
                  return (
                    <li key={step.index}>
                      <button
                        type="button"
                        onClick={() => handleSelectStepOnMap(step)}
                        className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-emerald-50/60 ${
                          isFocused
                            ? 'bg-emerald-50'
                            : isActive
                              ? 'bg-slate-50/80'
                              : ''
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                            isActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {renderTurnIcon(step.maneuverType, step.modifier, 'h-3.5 w-3.5')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold leading-snug text-slate-900">
                            {step.instruction}
                          </p>
                          {step.distanceM > 0 && (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {formatStepDistance(step.distanceM)}
                            </p>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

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

            {navigating && routeSummary ? (
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-2 text-center">
                <div>
                  <p className="text-[10px] font-medium text-slate-500 uppercase">Est. Time</p>
                  <p className="text-xs font-bold tabular-nums text-emerald-800">
                    {formatTravelTimeLabel(routeSummary.durationMin)}
                  </p>
                </div>
                <div className="border-x border-emerald-200/80">
                  <p className="text-[10px] font-medium text-slate-500 uppercase">Arrival</p>
                  <p className="text-xs font-bold tabular-nums text-slate-900">
                    {formatEtaTimeLabel(routeSummary.durationMin)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-medium text-slate-500 uppercase">Distance</p>
                  <p className="text-xs font-bold tabular-nums text-slate-900">
                    {formatKilosLabel(routeSummary.distanceKm)}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold tabular-nums text-emerald-700">
                  {formatCurrencyText(selectedGig.pay, userCurrency, selectedGig.currencyCode) ||
                    'Pay negotiable'}
                </span>
                {routeSummary && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    <Navigation className="h-3 w-3 text-emerald-700" />
                    <span>
                      {formatTravelTimeLabel(routeSummary.durationMin)} ·{' '}
                      {formatKilosLabel(routeSummary.distanceKm)} away
                    </span>
                  </span>
                )}
                {!selectedCoord && !geocoding && (
                  <span className="text-[10px] font-medium text-amber-700">
                    Pin unavailable automatically — tap &ldquo;Pin on map&rdquo; to place
                  </span>
                )}
              </div>
            )}

            {detailsExpanded && (
              <div className="mt-2.5 max-h-40 space-y-2 overflow-y-auto border-t border-slate-100 pt-2.5 text-xs text-slate-700">
                <p className="whitespace-pre-line break-words leading-relaxed">
                  {maskSensitivePrivateText(selectedGig.description)}
                </p>
                {(selectedGig.phone ||
                  selectedGig.email ||
                  selectedGig.hours ||
                  selectedGig.website) && (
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

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {navigating ? (
                <>
                  <button
                    type="button"
                    onClick={() => setDirectionsOpen((prev) => !prev)}
                    className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                      directionsOpen
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <ListOrdered className="h-3.5 w-3.5" />
                    <span>{directionsOpen ? 'Hide steps' : 'Directions'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStopNavigation}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Stop</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setDetailsExpanded((prev) => !prev)}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <span>{detailsExpanded ? 'Hide' : 'Details'}</span>
                    {detailsExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNavigation}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98]"
                  >
                    <Navigation className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Navigate</span>
                  </button>
                </>
              )}

              {!isOwner &&
                (canApplyAgain ? (
                  <button
                    type="button"
                    onClick={() => onApplyGig(selectedGig)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.98]"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{myRequest ? 'Apply again' : 'Apply'}</span>
                  </button>
                ) : myRequest?.status === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => onInspectWaiting?.(myRequest, selectedGig)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Pending</span>
                  </button>
                ) : (
                  <span className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-xs font-semibold text-emerald-700">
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
