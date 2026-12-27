import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowUp,
  Bike,
  Car,
  ChevronDown,
  ChevronUp,
  CornerUpLeft,
  CornerUpRight,
  Crosshair,
  Flag,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  MessageSquare,
  Minimize2,
  Navigation,
  RefreshCw,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  fetchOsmRoute,
  formatDistance,
  formatDuration,
  geocodeAddress,
  type LatLng,
  type OsmRouteResult,
  type RouteStep,
  type TravelMode,
} from '../lib/osm';
import { speakLadyCue, stopLadyVoice } from '../lib/voice';
import type { GigRequest } from '../lib/chatTypes';

interface OsmNavigationMapProps {
  request: GigRequest;
  currentUserId: string;
  isMinimized: boolean;
  destinationOverride?: LatLng | null;
  destinationLabelOverride?: string;
  onToggleMinimize: (minimized: boolean) => void;
  onRequestCancel: (request: GigRequest) => void;
  onMessagePeer: (peerId: string) => void;
}

function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function getManeuverIcon(type: string, modifier?: string) {
  const mod = (modifier || '').toLowerCase();
  if (type === 'arrive') return Flag;
  if (mod === 'uturn') return RotateCcw;
  if (mod.includes('left')) return CornerUpLeft;
  if (mod.includes('right')) return CornerUpRight;
  return ArrowUp;
}

function createUserMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
        <span class="osm-user-pulse" style="position:absolute;width:18px;height:18px;border-radius:9999px;background:#1877f2;"></span>
        <span style="position:relative;width:14px;height:14px;border-radius:9999px;background:#1877f2;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></span>
      </div>
    `,
  });
}

function createDestinationMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div style="width:30px;height:30px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#0f172a;border:3px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
          <div style="width:9px;height:9px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div>
        </div>
      </div>
    `,
  });
}

export function OsmNavigationMap({
  request,
  currentUserId,
  isMinimized,
  destinationOverride,
  destinationLabelOverride,
  onToggleMinimize,
  onRequestCancel,
  onMessagePeer,
}: OsmNavigationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const lastRoutedOriginRef = useRef<LatLng | null>(null);
  const hasFitBoundsRef = useRef(false);
  const spokenStartRef = useRef(false);
  const spokenArrivedRef = useRef(false);

  const isOwner = currentUserId === request.ownerId;
  const otherPeerId = isOwner ? request.requesterId : request.ownerId;
  const otherPeerName = isOwner ? request.requesterName : request.ownerName;

  const initialDest = useMemo<LatLng | null>(() => {
    if (destinationOverride && Number.isFinite(destinationOverride.lat) && Number.isFinite(destinationOverride.lng)) {
      return destinationOverride;
    }
    if (typeof request.destLat === 'number' && typeof request.destLng === 'number') {
      return { lat: request.destLat, lng: request.destLng };
    }
    return null;
  }, [destinationOverride, request.destLat, request.destLng]);

  const destLabel = destinationLabelOverride || request.gigLocation || `${request.ownerName}'s gig`;

  const [travelMode, setTravelMode] = useState<TravelMode>('driving');
  const [origin, setOrigin] = useState<LatLng | null>(null);
  const [destination, setDestination] = useState<LatLng | null>(initialDest);
  const [resolvedDestLabel, setResolvedDestLabel] = useState(destLabel);

  const [gpsStatus, setGpsStatus] = useState<'locating' | 'ready' | 'error'>('locating');
  const [gpsError, setGpsError] = useState('');
  const [destStatus, setDestStatus] = useState<'ready' | 'geocoding' | 'missing'>(
    initialDest ? 'ready' : request.gigLocation ? 'geocoding' : 'missing'
  );
  const [destError, setDestError] = useState('');

  const [route, setRoute] = useState<OsmRouteResult | null>(null);
  const [routing, setRouting] = useState(false);
  const [routeError, setRouteError] = useState('');

  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [followUser, setFollowUser] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [hasArrived, setHasArrived] = useState(false);
  const [pickingMode, setPickingMode] = useState<'none' | 'origin' | 'destination'>('none');
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchTarget, setSearchTarget] = useState<'origin' | 'destination'>('origin');

  const voiceMutedRef = useRef(voiceMuted);
  useEffect(() => {
    voiceMutedRef.current = voiceMuted;
    if (voiceMuted) stopLadyVoice();
  }, [voiceMuted]);

  // Speak "Start navigation" once when navigation begins
  useEffect(() => {
    if (spokenStartRef.current) return;
    spokenStartRef.current = true;
    if (!voiceMutedRef.current) {
      speakLadyCue('Start navigation');
    }
    return () => {
      stopLadyVoice();
    };
  }, [request.id]);

  // Speak "Arrived" once when user reaches within 60m of the destination
  useEffect(() => {
    if (!origin || !destination || spokenArrivedRef.current) return;
    const dist = haversineMeters(origin, destination);
    if (dist <= 60) {
      spokenArrivedRef.current = true;
      setHasArrived(true);
      if (!voiceMutedRef.current) {
        speakLadyCue('Arrived');
      }
    }
  }, [origin, destination]);

  // Refresh Leaflet canvas cleanly when restoring from minimized state
  useEffect(() => {
    if (!isMinimized && mapRef.current) {
      const t = setTimeout(() => {
        mapRef.current?.invalidateSize();
      }, 120);
      return () => clearTimeout(t);
    }
  }, [isMinimized]);

  // Keep refs of pickingMode for Leaflet click handler
  const pickingModeRef = useRef(pickingMode);
  useEffect(() => {
    pickingModeRef.current = pickingMode;
  }, [pickingMode]);

  // Initialize Leaflet map with free OpenStreetMap tiles
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const startCenter: [number, number] = initialDest ? [initialDest.lat, initialDest.lng] : [20, 0];
    const startZoom = initialDest ? 14 : 2;

    const map = L.map(el, {
      center: startCenter,
      zoom: startZoom,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const mode = pickingModeRef.current;
      if (mode === 'origin') {
        const picked = { lat: e.latlng.lat, lng: e.latlng.lng };
        setOrigin(picked);
        setGpsStatus('ready');
        setGpsError('');
        setPickingMode('none');
        lastRoutedOriginRef.current = null;
      } else if (mode === 'destination') {
        const picked = { lat: e.latlng.lat, lng: e.latlng.lng };
        setDestination(picked);
        setDestStatus('ready');
        setDestError('');
        setResolvedDestLabel(`${picked.lat.toFixed(5)}, ${picked.lng.toFixed(5)}`);
        setPickingMode('none');
        lastRoutedOriginRef.current = null;
      }
    });

    map.on('dragstart', () => {
      setFollowUser(false);
    });

    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 120);

    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      destMarkerRef.current = null;
      routeLayerRef.current = null;
    };
  }, [initialDest]);

  // Geocode destination address using free OpenStreetMap Nominatim when no coordinates saved
  useEffect(() => {
    if (destination) {
      setDestStatus('ready');
      return;
    }
    const query = (request.gigLocation || '').trim();
    if (!query) {
      setDestStatus('missing');
      setDestError('Tap the map or search to set the gig destination.');
      return;
    }
    let active = true;
    setDestStatus('geocoding');
    setDestError('');
    geocodeAddress(query)
      .then((place) => {
        if (!active) return;
        if (place) {
          setDestination({ lat: place.lat, lng: place.lng });
          setResolvedDestLabel(request.gigLocation || place.displayName);
          setDestStatus('ready');
        } else {
          setDestStatus('missing');
          setDestError(`Couldn't locate "${query}". Search or tap the map to pin it.`);
        }
      })
      .catch(() => {
        if (!active) return;
        setDestStatus('missing');
        setDestError('Could not look up the destination. Search or tap the map.');
      });
    return () => {
      active = false;
    };
  }, [destination, request.gigLocation]);

  // Track user's live GPS location
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsError('Location is unavailable on this browser. Search or tap the map to set your start.');
      setSearchTarget('origin');
      return;
    }

    setGpsStatus('locating');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setOrigin(next);
        setGpsStatus('ready');
        setGpsError('');
      },
      (err) => {
        setGpsStatus((prev) => {
          if (prev === 'ready') return prev;
          setGpsError(
            err.code === err.PERMISSION_DENIED
              ? 'Location permission blocked. Search your start address or tap the map.'
              : 'Could not detect your GPS location. Search or tap the map.'
          );
          setSearchTarget('origin');
          return 'error';
        });
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 12000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Update user marker on map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !origin) return;
    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker([origin.lat, origin.lng], {
        icon: createUserMarkerIcon(),
        zIndexOffset: 500,
      })
        .addTo(map)
        .bindTooltip('Your location', { direction: 'top', offset: [0, -10] });
    } else {
      userMarkerRef.current.setLatLng([origin.lat, origin.lng]);
    }
    if (followUser) {
      map.panTo([origin.lat, origin.lng], { animate: true });
    }
  }, [origin, followUser]);

  // Update destination marker on map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !destination) return;
    if (!destMarkerRef.current) {
      destMarkerRef.current = L.marker([destination.lat, destination.lng], {
        icon: createDestinationMarkerIcon(),
        zIndexOffset: 400,
      })
        .addTo(map)
        .bindTooltip(resolvedDestLabel || 'Gig destination', { direction: 'top', offset: [0, -34] });
    } else {
      destMarkerRef.current.setLatLng([destination.lat, destination.lng]);
      destMarkerRef.current.setTooltipContent(resolvedDestLabel || 'Gig destination');
    }
    if (!origin) {
      map.setView([destination.lat, destination.lng], 15, { animate: true });
    }
  }, [destination, resolvedDestLabel, origin]);

  const computeRoute = useCallback(
    async (orig: LatLng, dest: LatLng, mode: TravelMode, forceFit = false) => {
      setRouting(true);
      setRouteError('');
      try {
        const result = await fetchOsmRoute(orig, dest, mode);
        setRoute(result);
        lastRoutedOriginRef.current = orig;

        const map = mapRef.current;
        const layer = routeLayerRef.current;
        if (map && layer) {
          layer.clearLayers();
          // White outer casing for crisp road contrast
          L.polyline(result.coordinates, {
            color: '#ffffff',
            weight: 10,
            opacity: 0.92,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(layer);
          // Primary route line
          const mainLine = L.polyline(result.coordinates, {
            color: '#1877f2',
            weight: 6,
            opacity: 0.96,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(layer);

          if (!hasFitBoundsRef.current || forceFit) {
            hasFitBoundsRef.current = true;
            const bounds = mainLine.getBounds();
            if (bounds.isValid()) {
              map.fitBounds(bounds, {
                paddingTopLeft: [40, 140],
                paddingBottomRight: [40, 210],
                maxZoom: 16,
              });
            }
          }
        }
      } catch (err: any) {
        setRouteError(err?.message || 'Could not calculate road directions.');
      } finally {
        setRouting(false);
      }
    },
    []
  );

  // Trigger road routing when origin, destination, or travelMode changes
  useEffect(() => {
    if (!origin || !destination) return;
    const prev = lastRoutedOriginRef.current;
    if (prev && haversineMeters(prev, origin) < 35) return;
    void computeRoute(origin, destination, travelMode);
  }, [origin, destination, travelMode, computeRoute]);

  const handleModeChange = (mode: TravelMode) => {
    setTravelMode(mode);
    lastRoutedOriginRef.current = null;
    if (origin && destination) {
      void computeRoute(origin, destination, mode, true);
    }
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (origin && destination && route?.coordinates?.length) {
      const bounds = L.latLngBounds(route.coordinates);
      if (bounds.isValid()) {
        setFollowUser(false);
        map.fitBounds(bounds, {
          paddingTopLeft: [40, 140],
          paddingBottomRight: [40, 210],
          maxZoom: 16,
        });
        return;
      }
    }
    if (origin) {
      setFollowUser(true);
      map.setView([origin.lat, origin.lng], 16, { animate: true });
    } else if (destination) {
      map.setView([destination.lat, destination.lng], 15, { animate: true });
    }
  };

  const handleStepFocus = (step: RouteStep) => {
    const map = mapRef.current;
    if (!map) return;
    setFollowUser(false);
    map.setView([step.location.lat, step.location.lng], 17, { animate: true });
    if (window.innerWidth < 640) {
      setStepsExpanded(false);
    }
  };

  const handleAddressSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    setSearching(true);
    try {
      const place = await geocodeAddress(searchInput);
      if (!place) {
        if (searchTarget === 'origin') {
          setGpsError(`Couldn't find "${searchInput.trim()}". Try a fuller address or tap the map.`);
        } else {
          setDestError(`Couldn't find "${searchInput.trim()}". Try a fuller address or tap the map.`);
        }
        return;
      }
      if (searchTarget === 'origin') {
        setOrigin({ lat: place.lat, lng: place.lng });
        setGpsStatus('ready');
        setGpsError('');
      } else {
        setDestination({ lat: place.lat, lng: place.lng });
        setDestStatus('ready');
        setDestError('');
        setResolvedDestLabel(place.displayName.split(',').slice(0, 3).join(', '));
      }
      lastRoutedOriginRef.current = null;
      hasFitBoundsRef.current = false;
      setSearchInput('');
    } finally {
      setSearching(false);
    }
  };

  // Next active turn instruction (skip zero-distance depart if there is a clear next turn)
  const nextStep: RouteStep | null = useMemo(() => {
    if (!route?.steps?.length) return null;
    if (route.steps.length > 1 && route.steps[0].maneuverType === 'depart' && route.steps[0].distanceMeters < 20) {
      return route.steps[1];
    }
    return route.steps[0];
  }, [route]);

  const needsManualSearch = gpsStatus === 'error' || destStatus === 'missing';

  return (
    <>
      {/* Minimized Floating Pill above Bottom Menu Bar */}
      {isMinimized && (
        <div className="fixed right-3 bottom-[76px] left-3 z-[65] flex justify-center sm:right-auto sm:left-1/2 sm:-translate-x-1/2">
          <div className="flex w-full max-w-md items-center gap-2.5 rounded-2xl border border-emerald-200 bg-white/95 px-3 py-2 shadow-xl backdrop-blur-md">
            <button
              type="button"
              onClick={() => onToggleMinimize(false)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                {hasArrived ? <Flag className="h-4 w-4" /> : <Navigation className="h-4 w-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#1c1e21]">
                  {hasArrived ? 'Arrived · ' : ''}
                  {isOwner ? request.gigTitle : `To ${otherPeerName}`}
                </p>
                <p className="truncate text-[11px] font-medium text-[#65676b] tabular-nums">
                  {hasArrived
                    ? 'You have arrived'
                    : route
                      ? `${formatDuration(route.durationSeconds)} · ${formatDistance(route.distanceMeters)}`
                      : 'Live navigation running...'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onToggleMinimize(false)}
              aria-label="Expand map"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#e7f3ff] px-2.5 text-[11px] font-semibold text-[#1877f2] hover:bg-[#dbeafe]"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Expand</span>
            </button>
            <button
              type="button"
              onClick={() => onRequestCancel(request)}
              aria-label="Cancel navigation"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 hover:bg-red-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-screen Map Overlay (kept mounted while minimized so GPS & voice stay live) */}
      <div
        role="dialog"
        aria-modal={!isMinimized}
        aria-hidden={isMinimized}
        aria-label="OpenStreetMap Navigation"
        className={`fixed inset-0 z-[70] flex flex-col bg-[#e4e6eb] transition-opacity duration-200 ${
          isMinimized ? 'pointer-events-none invisible opacity-0' : 'visible opacity-100'
        }`}
      >
        {/* Top Accepted Header */}
        <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur-md sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              {hasArrived ? <Flag className="h-4 w-4" /> : <Navigation className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-emerald-700">
                {hasArrived
                  ? 'Arrived!'
                  : isOwner
                    ? `Accepted ${otherPeerName}`
                    : `Gig accepted · To ${otherPeerName}`}
              </p>
              <h2 className="truncate text-sm font-bold text-[#1c1e21]">
                {request.gigTitle}
                {request.gigPay ? ` · ${request.gigPay}` : ''}
              </h2>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setVoiceMuted((prev) => !prev)}
              aria-label={voiceMuted ? 'Unmute voice' : 'Mute voice'}
              title={voiceMuted ? 'Unmute voice' : 'Mute voice'}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                voiceMuted
                  ? 'bg-[#e4e6eb] text-[#65676b]'
                  : 'bg-[#f0f2f5] text-black hover:bg-[#e4e6eb]'
              }`}
            >
              {voiceMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleMinimize(true);
                onMessagePeer(otherPeerId);
              }}
              aria-label={`Message ${otherPeerName}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#e7f3ff] px-2.5 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
            >
              <MessageSquare className="h-4 w-4" />
              <span className="hidden sm:inline">Message</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleMinimize(true)}
              aria-label="Minimize map"
              title="Minimize map"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-black transition hover:bg-[#d8dadf]"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onRequestCancel(request)}
              aria-label="Cancel navigation"
              title="Cancel navigation"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-red-50 px-2.5 text-xs font-semibold text-red-600 transition hover:bg-red-100"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Cancel</span>
            </button>
          </div>
        </header>

      {/* Map Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={mapContainerRef} className="h-full w-full" />

        {/* Live Next-Turn Guidance Banner */}
        {nextStep && pickingMode === 'none' && (
          <div className="pointer-events-none absolute top-3 right-3 left-3 z-[450] flex justify-center">
            <div className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-[#0f172a]/92 px-3.5 py-2.5 text-white shadow-lg backdrop-blur-md">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1877f2] text-white">
                {React.createElement(getManeuverIcon(nextStep.maneuverType, nextStep.modifier), {
                  className: 'h-5 w-5',
                })}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold leading-snug">{nextStep.instruction}</p>
                <p className="text-[11px] font-medium text-slate-300 tabular-nums">
                  {formatDistance(nextStep.distanceMeters)}
                  {nextStep.streetName ? ` · ${nextStep.streetName}` : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Picking Pin Hint */}
        {pickingMode !== 'none' && (
          <div className="absolute top-3 right-3 left-3 z-[460] flex justify-center">
            <div className="flex items-center gap-2.5 rounded-full bg-black px-4 py-2 text-xs font-semibold text-white shadow-lg">
              <MapPin className="h-4 w-4 text-emerald-400" />
              <span>
                Tap the map to set {pickingMode === 'origin' ? 'your starting point' : 'the destination'}
              </span>
              <button
                type="button"
                onClick={() => setPickingMode('none')}
                className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] hover:bg-white/30"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Floating fallback search when GPS or destination needs manual input */}
        {needsManualSearch && pickingMode === 'none' && (
          <div className="absolute top-3 right-3 left-3 z-[460] flex justify-center">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-md">
              <p className="text-xs font-semibold text-[#1c1e21]">
                {gpsStatus === 'error' ? gpsError : destError}
              </p>
              <form onSubmit={(e) => void handleAddressSearch(e)} className="mt-2 flex gap-1.5">
                <label className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#65676b]" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={
                      searchTarget === 'origin'
                        ? 'Enter your start address...'
                        : 'Search destination address...'
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 bg-[#f0f2f5] pr-2.5 pl-8 text-xs text-[#1c1e21] outline-none focus:border-[#1877f2] focus:bg-white"
                  />
                </label>
                <button
                  type="submit"
                  disabled={searching}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg bg-[#1877f2] px-3 text-xs font-semibold text-white hover:bg-[#166fe5] disabled:opacity-60"
                >
                  {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Set'}
                </button>
                <button
                  type="button"
                  onClick={() => setPickingMode(searchTarget)}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#e4e6eb] px-2.5 text-xs font-semibold text-black hover:bg-[#d8dadf]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Tap
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Quick Floating Map Controls (right side) */}
        <div className="absolute right-3 bottom-[205px] z-[450] flex flex-col gap-2 sm:bottom-[190px]">
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Recenter route"
            title="Fit route"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-md transition hover:bg-slate-50"
          >
            <Crosshair className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setFollowUser((prev) => !prev);
              if (origin && mapRef.current) {
                mapRef.current.setView([origin.lat, origin.lng], 16, { animate: true });
              }
            }}
            aria-label="Follow my location"
            title="Follow live GPS"
            className={`flex h-10 w-10 items-center justify-center rounded-full shadow-md transition ${
              followUser ? 'bg-[#1877f2] text-white' : 'bg-white text-black hover:bg-slate-50'
            }`}
          >
            <LocateFixed className="h-4 w-4" />
          </button>
        </div>

        {/* Bottom Navigation Summary & Turn-by-Turn Drawer */}
        <div className="absolute right-0 bottom-0 left-0 z-[450] flex flex-col items-center px-2.5 pb-2.5 pb-safe sm:px-4 sm:pb-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200/90 bg-white/96 shadow-xl backdrop-blur-md">
            {/* Travel Mode Pills + Refresh */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 pt-2.5 pb-2">
              <div className="flex items-center gap-1 rounded-full bg-[#f0f2f5] p-0.5">
                {(
                  [
                    { id: 'driving', label: 'Drive', icon: Car },
                    { id: 'bike', label: 'Bike', icon: Bike },
                    { id: 'foot', label: 'Walk', icon: Footprints },
                  ] as const
                ).map((m) => {
                  const Icon = m.icon;
                  const active = travelMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleModeChange(m.id)}
                      className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold transition ${
                        active ? 'bg-black text-white shadow-xs' : 'text-[#4b4f56] hover:text-black'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSearchTarget('destination');
                    setPickingMode('destination');
                  }}
                  title="Adjust destination pin"
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#f0f2f5] px-2.5 text-[11px] font-semibold text-[#1c1e21] hover:bg-[#e4e6eb]"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Pin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (origin && destination) {
                      void computeRoute(origin, destination, travelMode, true);
                    }
                  }}
                  aria-label="Refresh road directions"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f0f2f5] text-black hover:bg-[#e4e6eb]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${routing ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* ETA / Distance Summary Row */}
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                {routing && !route ? (
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#1c1e21]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#1877f2]" />
                    Finding road directions...
                  </p>
                ) : gpsStatus === 'locating' && !origin ? (
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#1c1e21]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#1877f2]" />
                    Getting your GPS location...
                  </p>
                ) : destStatus === 'geocoding' && !destination ? (
                  <p className="flex items-center gap-2 text-sm font-semibold text-[#1c1e21]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#1877f2]" />
                    Finding gig destination...
                  </p>
                ) : routeError ? (
                  <p className="text-xs font-semibold text-red-600">{routeError}</p>
                ) : route ? (
                  <>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-bold tracking-tight text-[#1c1e21] tabular-nums">
                        {formatDuration(route.durationSeconds)}
                      </span>
                      <span className="text-sm font-semibold text-[#65676b] tabular-nums">
                        {formatDistance(route.distanceMeters)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#65676b]">
                      To {resolvedDestLabel} · OpenStreetMap
                    </p>
                  </>
                ) : (
                  <p className="truncate text-xs font-medium text-[#65676b]">
                    Set start &amp; destination to view road directions.
                  </p>
                )}
              </div>

              {route && route.steps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStepsExpanded((prev) => !prev)}
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#1877f2] px-3.5 text-xs font-semibold text-white transition hover:bg-[#166fe5]"
                >
                  Directions
                  {stepsExpanded ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>
              )}
            </div>

            {/* Expandable Step-by-Step Road Directions */}
            {stepsExpanded && route && (
              <div className="max-h-[36dvh] overflow-y-auto border-t border-slate-100 bg-[#f8f9fb] divide-y divide-slate-200/70">
                {route.steps.map((step, idx) => {
                  const Icon = getManeuverIcon(step.maneuverType, step.modifier);
                  return (
                    <button
                      key={`${idx}_${step.maneuverType}`}
                      type="button"
                      onClick={() => handleStepFocus(step)}
                      className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-white"
                    >
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-black shadow-xs ring-1 ring-slate-200">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#1c1e21]">{step.instruction}</p>
                        <p className="text-[11px] text-[#65676b] tabular-nums">
                          {formatDistance(step.distanceMeters)}
                          {step.durationSeconds > 0 ? ` · ${formatDuration(step.durationSeconds)}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
