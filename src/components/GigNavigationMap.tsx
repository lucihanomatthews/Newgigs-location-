import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  CheckCircle2,
  Compass,
  Loader2,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { db, doc, setDoc } from '../lib/supabaseData';
import type { GigApplicationRequest } from './GigRequestPopup';
import { checkContentSafety } from '../lib/privacyAndSafety';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface LatLng {
  lat: number;
  lng: number;
}

interface RouteSummary {
  coords: LatLng[];
  distanceKm: number;
  durationMin: number;
  isRoadRoute: boolean;
  nextStep?: string;
}

const ARRIVAL_RADIUS_KM = 0.06; // 60 meters
const QUICK_CANCEL_REASONS = [
  'Running late',
  'Location too far',
  'Personal emergency',
  'Wrong address',
  'GiG no longer needed',
];
const FEMALE_VOICE_HINTS = [
  'female',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'fiona',
  'serena',
  'zira',
  'aria',
  'jenny',
  'emma',
  'sonia',
  'libby',
  'allison',
  'ava',
  'susan',
  'google uk english female',
  'google us english',
];

function pickFemaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length > 0 ? english : voices;

  for (const hint of FEMALE_VOICE_HINTS) {
    const match = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (match) return match;
  }
  return pool[0] || null;
}

function speakOnce(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickFemaleVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-US';
    utterance.rate = 0.96;
    utterance.pitch = 1.08;
    utterance.volume = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers
  }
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

function formatStepInstruction(step: any): string {
  if (!step || typeof step !== 'object') return '';
  const type = typeof step?.maneuver?.type === 'string' ? step.maneuver.type : '';
  const modifier =
    typeof step?.maneuver?.modifier === 'string' ? step.maneuver.modifier : '';
  const roadName = typeof step?.name === 'string' ? step.name.trim() : '';
  const distM = Number(step?.distance || 0);
  const distText =
    distM >= 1000
      ? `in ${(distM / 1000).toFixed(1)} km`
      : distM >= 20
        ? `in ${Math.round(distM / 10) * 10} m`
        : '';

  if (type === 'arrive') return 'Arriving at destination';

  const action =
    type === 'depart'
      ? 'Head'
      : type === 'turn'
        ? 'Turn'
        : type === 'roundabout' || type === 'rotary'
          ? 'Enter roundabout'
          : type === 'merge'
            ? 'Merge'
            : 'Continue';

  const parts = [
    action,
    modifier && type !== 'roundabout' ? modifier : '',
    roadName ? `onto ${roadName}` : '',
    distText,
  ].filter(Boolean);

  return parts.join(' ');
}

async function geocodeAddress(query: string, signal: AbortSignal): Promise<LatLng | null> {
  const clean = query.trim();
  if (!clean) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
      clean
    )}&limit=1&accept-language=en`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const lat = Number(data[0]?.lat);
      const lng = Number(data[0]?.lon);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return { lat, lng };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchOsrmRoute(
  from: LatLng,
  to: LatLng,
  signal: AbortSignal
): Promise<RouteSummary> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      const rawCoords = route?.geometry?.coordinates;
      if (Array.isArray(rawCoords) && rawCoords.length >= 2) {
        const coords: LatLng[] = rawCoords
          .map((pt: any) => ({ lat: Number(pt[1]), lng: Number(pt[0]) }))
          .filter((p: LatLng) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
        if (coords.length >= 2) {
          const distanceKm = Number(route.distance || 0) / 1000;
          const durationMin = Math.max(1, Math.round(Number(route.duration || 0) / 60));
          const steps = route?.legs?.[0]?.steps;
          const nextRawStep =
            Array.isArray(steps) && steps.length > 1 ? steps[1] : steps?.[0];
          const nextStep = formatStepInstruction(nextRawStep);
          return { coords, distanceKm, durationMin, isRoadRoute: true, nextStep };
        }
      }
    }
  } catch {
    // Fallback to straight-line estimate below
  }
  const distanceKm = haversineKm(from, to);
  const durationMin = Math.max(1, Math.round((distanceKm / 35) * 60));
  return { coords: [from, to], distanceKm, durationMin, isRoadRoute: false };
}

function makeDivIcon(color: string, label: string, pulse = false): L.DivIcon {
  const pulseRing = pulse
    ? `<span class="user-pin-pulse" style="position:absolute;inset:-6px;border-radius:9999px;background:${color};opacity:0.45;"></span>`
    : '';
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:30px;height:30px;display:flex;align-items:center;justify-content:center;">
      ${pulseRing}
      <div style="position:relative;width:28px;height:28px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">
        ${label}
      </div>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
}

interface GigNavigationMapProps {
  request: GigApplicationRequest;
  userId: string;
  role: 'seeker' | 'owner';
  onClose: () => void;
  onRated?: (
    stars: number,
    applicantName: string,
    gigTitle: string,
    gigId: string,
    requestId: string
  ) => void;
  onCancelled?: (reason: string) => void;
}

export function GigNavigationMap({
  request,
  userId,
  role,
  onClose,
  onRated,
  onCancelled,
}: GigNavigationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const seekerMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const fittedRef = useRef(false);
  const lastRoutedFromRef = useRef<LatLng | null>(null);
  const spokenStartRef = useRef(false);
  const spokenArrivedRef = useRef(false);
  const lastSavedGpsRef = useRef<{ time: number; coords: LatLng | null }>({
    time: 0,
    coords: null,
  });

  const destinationText = (
    request.gigAddress ||
    request.gigLocation ||
    ''
  ).trim();

  const [destCoords, setDestCoords] = useState<LatLng | null>(() =>
    typeof request.ownerLat === 'number' && typeof request.ownerLng === 'number'
      ? { lat: request.ownerLat, lng: request.ownerLng }
      : null
  );
  const [seekerCoords, setSeekerCoords] = useState<LatLng | null>(() =>
    typeof request.seekerLat === 'number' && typeof request.seekerLng === 'number'
      ? { lat: request.seekerLat, lng: request.seekerLng }
      : null
  );
  const [geocoding, setGeocoding] = useState(true);
  const [geoStatus, setGeoStatus] = useState<string>('Locating road route…');
  const [navStarted, setNavStarted] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [routeInfo, setRouteInfo] = useState<{
    distanceKm: number;
    durationMin: number;
    isRoadRoute: boolean;
    nextStep?: string;
  } | null>(null);
  const [completing, setCompleting] = useState(false);
  const [showRatingModal, setShowRatingModal] = useState(
    role === 'owner' && Boolean(request.gigCompleted) && !request.ratedAt
  );
  const [stars, setStars] = useState(5);
  const [hoverStars, setHoverStars] = useState(0);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [seekerDoneBanner, setSeekerDoneBanner] = useState(Boolean(request.gigCompleted));
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Preload browser speech synthesis voices so a female voice is ready immediately
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const warm = () => {
      window.speechSynthesis.getVoices();
    };
    warm();
    window.speechSynthesis.addEventListener?.('voiceschanged', warm);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', warm);
    };
  }, []);

  const announceStart = useCallback(() => {
    if (spokenStartRef.current) return;
    spokenStartRef.current = true;
    speakOnce('Start navigation.');
  }, []);

  const announceArrived = useCallback(() => {
    if (spokenArrivedRef.current) return;
    spokenArrivedRef.current = true;
    setArrived(true);
    speakOnce('Arrived.');
  }, []);

  useEffect(() => {
    if (role === 'owner' && request.gigCompleted && !request.ratedAt) {
      setShowRatingModal(true);
    }
    if (request.gigCompleted) {
      setSeekerDoneBanner(true);
      announceArrived();
    }
    if (request.gigListingRemoved) {
      onClose();
    }
  }, [role, request.gigCompleted, request.ratedAt, request.gigListingRemoved, announceArrived, onClose]);

  // Allow Escape to close map (when no modal dialog is open)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showRatingModal && !showCancelModal) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, showRatingModal, showCancelModal]);

  // Sync live remote coordinates pushed by the other party via Supabase realtime
  useEffect(() => {
    if (
      typeof request.seekerLat === 'number' &&
      typeof request.seekerLng === 'number'
    ) {
      setSeekerCoords({ lat: request.seekerLat, lng: request.seekerLng });
    }
  }, [request.seekerLat, request.seekerLng]);

  useEffect(() => {
    if (
      typeof request.ownerLat === 'number' &&
      typeof request.ownerLng === 'number'
    ) {
      setDestCoords({ lat: request.ownerLat, lng: request.ownerLng });
      setGeocoding(false);
    }
  }, [request.ownerLat, request.ownerLng]);

  // Geocode GiG owner's address using free OpenStreetMap Nominatim (if live owner GPS isn't available yet)
  useEffect(() => {
    if (typeof request.ownerLat === 'number' && typeof request.ownerLng === 'number') {
      setGeocoding(false);
      return;
    }
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      setGeocoding(true);
      const candidates = [request.gigAddress || '', request.gigLocation || '']
        .map((c) => c.trim())
        .filter(Boolean);

      let found: LatLng | null = null;
      for (const candidate of candidates) {
        found = await geocodeAddress(candidate, controller.signal);
        if (found) break;
      }

      if (!active) return;
      if (found) {
        setDestCoords((prev) => prev || found);
      } else {
        setGeoStatus('Pinning GiG destination from listing details');
      }
      setGeocoding(false);
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [request.gigAddress, request.gigLocation, request.ownerLat, request.ownerLng]);

  // Watch live GPS on BOTH devices so both user/service and GiG owner see live movement
  useEffect(() => {
    if (!navigator.geolocation) {
      if (role === 'seeker') {
        setGeoStatus('Location services unavailable on this device');
      }
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };

        if (role === 'seeker') {
          setSeekerCoords(next);
          setGeoStatus('Live GPS movement active');
        } else {
          setDestCoords(next);
          setGeocoding(false);
        }

        const now = Date.now();
        const prevSaved = lastSavedGpsRef.current.coords;
        const movedKm = prevSaved ? haversineKm(prevSaved, next) : 999;

        // Share movement in real time whenever user moves >= 8m or every 2.5 seconds
        if (movedKm >= 0.008 || now - lastSavedGpsRef.current.time > 2500) {
          lastSavedGpsRef.current = { time: now, coords: next };
          const patch =
            role === 'seeker'
              ? { seekerLat: next.lat, seekerLng: next.lng, updatedAt: new Date().toISOString() }
              : { ownerLat: next.lat, ownerLng: next.lng, updatedAt: new Date().toISOString() };
          void setDoc(doc(db, 'marketRequests', request.id), patch, { merge: true }).catch(
            () => {}
          );
        }
      },
      () => {
        if (role === 'seeker') {
          setGeoStatus('Enable GPS so both sides see live movement');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 2000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [role, request.id]);

  // Initialize Leaflet map with free OpenStreetMap tiles (no default top-right zoom control)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const initialCenter: LatLng = destCoords ||
      seekerCoords || { lat: -26.2041, lng: 28.0473 };
    const map = L.map(container, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: destCoords || seekerCoords ? 15 : 6,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    mapRef.current = map;

    window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
      seekerMarkerRef.current = null;
      destMarkerRef.current = null;
      routeLineRef.current = null;
      fittedRef.current = false;
      lastRoutedFromRef.current = null;
    };
  }, []);

  // Update markers, check arrival, and update OSRM road directions as movement happens
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (destCoords) {
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker([destCoords.lat, destCoords.lng], {
          icon: makeDivIcon('#059669', 'G'),
        })
          .bindPopup(
            `<strong>${escapeHtml(request.gigTitle)}</strong><br/>${escapeHtml(destinationText || 'GiG destination')}`
          )
          .addTo(map);
      } else {
        destMarkerRef.current.setLatLng([destCoords.lat, destCoords.lng]);
      }
    }

    if (seekerCoords) {
      if (!seekerMarkerRef.current) {
        seekerMarkerRef.current = L.marker([seekerCoords.lat, seekerCoords.lng], {
          icon: makeDivIcon('#2563eb', 'S', true),
        })
          .bindPopup(
            role === 'seeker'
              ? 'Your live location'
              : `${escapeHtml(request.applicantName)} (moving)`
          )
          .addTo(map);
      } else {
        seekerMarkerRef.current.setLatLng([seekerCoords.lat, seekerCoords.lng]);
      }
    }

    if (seekerCoords && destCoords) {
      const straightKm = haversineKm(seekerCoords, destCoords);
      if (straightKm <= ARRIVAL_RADIUS_KM) {
        announceArrived();
      }

      // Refresh road route when first available or after moving >= 25m
      const prevFrom = lastRoutedFromRef.current;
      const shouldReroute = !prevFrom || haversineKm(prevFrom, seekerCoords) >= 0.025;

      if (shouldReroute) {
        lastRoutedFromRef.current = seekerCoords;
        const controller = new AbortController();
        void fetchOsrmRoute(seekerCoords, destCoords, controller.signal).then((res) => {
          if (!mapRef.current) return;
          setRouteInfo({
            distanceKm: res.distanceKm,
            durationMin: res.durationMin,
            isRoadRoute: res.isRoadRoute,
            nextStep: res.nextStep,
          });
          setGeoStatus(
            res.distanceKm <= ARRIVAL_RADIUS_KM
              ? 'Arrived at destination'
              : res.isRoadRoute
                ? 'Following road directions'
                : 'Showing direct route'
          );

          if (!spokenStartRef.current && res.distanceKm > ARRIVAL_RADIUS_KM && role === 'seeker') {
            announceStart();
            setNavStarted(true);
          }

          const latLngs = res.coords.map((c) => [c.lat, c.lng] as [number, number]);
          if (routeLineRef.current) {
            routeLineRef.current.setLatLngs(latLngs);
          } else {
            routeLineRef.current = L.polyline(latLngs, {
              color: '#059669',
              weight: 6,
              opacity: 0.92,
              lineJoin: 'round',
              lineCap: 'round',
              dashArray: res.isRoadRoute ? undefined : '8, 8',
            }).addTo(mapRef.current);
          }

          if (!fittedRef.current) {
            fittedRef.current = true;
            const bounds = L.latLngBounds(latLngs);
            mapRef.current.fitBounds(bounds, { padding: [80, 90] });
          }
        });

        return () => controller.abort();
      }
      return;
    }

    if (!fittedRef.current && (destCoords || seekerCoords)) {
      const target = destCoords || seekerCoords!;
      fittedRef.current = true;
      map.setView([target.lat, target.lng], 15);
    }
  }, [
    destCoords,
    seekerCoords,
    destinationText,
    request.gigTitle,
    request.applicantName,
    role,
    announceStart,
    announceArrived,
  ]);

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (seekerCoords && destCoords) {
      const bounds = L.latLngBounds([
        [seekerCoords.lat, seekerCoords.lng],
        [destCoords.lat, destCoords.lng],
      ]);
      map.fitBounds(bounds, { padding: [80, 90] });
    } else if (destCoords) {
      map.setView([destCoords.lat, destCoords.lng], 15);
    } else if (seekerCoords) {
      map.setView([seekerCoords.lat, seekerCoords.lng], 15);
    }
  };

  const handleStartNavigation = () => {
    setNavStarted(true);
    spokenStartRef.current = false;
    announceStart();
    handleRecenter();
  };

  const handleCompleteGig = async () => {
    if (role === 'owner') {
      setShowRatingModal(true);
      return;
    }
    setCompleting(true);
    try {
      announceArrived();
      await setDoc(
        doc(db, 'marketRequests', request.id),
        {
          gigCompleted: true,
          completedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      setSeekerDoneBanner(true);
    } finally {
      setCompleting(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    const safety = checkContentSafety(ratingComment);
    if (!safety.safe) {
      setRatingError(safety.reason || 'Comment contains blocked or unsafe content.');
      return;
    }
    setSubmittingRating(true);
    setRatingError(null);
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'marketRequests', request.id),
        {
          gigCompleted: true,
          rating: stars,
          ratingComment: ratingComment.trim(),
          ratedAt: now,
          navigationActive: false,
          updatedAt: now,
        },
        { merge: true }
      );
      setShowRatingModal(false);
      onRated?.(stars, request.applicantName, request.gigTitle, request.gigId, request.id);
    } catch (err: any) {
      setRatingError(err?.message || 'Could not submit star rating.');
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanReason = cancelReason.trim();
    if (!cleanReason) {
      setCancelError('Please enter a reason before cancelling navigation.');
      return;
    }
    const safety = checkContentSafety(cleanReason);
    if (!safety.safe) {
      setCancelError(safety.reason || 'Reason contains blocked or unsafe content.');
      return;
    }
    setCancelling(true);
    setCancelError(null);
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'marketRequests', request.id),
        {
          status: 'cancelled',
          navigationActive: false,
          cancelledBy: userId,
          cancelledByRole: role,
          cancelReason: cleanReason,
          cancelledAt: now,
          cancelSeenByOwner: role === 'owner',
          cancelSeenBySeeker: role === 'seeker',
          updatedAt: now,
        },
        { merge: true }
      );
      setShowCancelModal(false);
      onCancelled?.(cleanReason);
    } catch (err: any) {
      setCancelError(err?.message || 'Could not cancel navigation.');
    } finally {
      setCancelling(false);
    }
  };

  const displayStars = hoverStars || stars;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GiG navigation map"
      className="fixed inset-0 z-50 flex flex-col bg-slate-100"
    >
      {/* Full-screen Leaflet OpenStreetMap */}
      <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

      {/* Top floating navigation card */}
      <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4">
        <div className="pointer-events-auto min-w-0 max-w-md rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Navigation className="h-3.5 w-3.5" strokeWidth={2.4} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-wide text-emerald-700 uppercase">
                {arrived
                  ? 'Arrived'
                  : role === 'seeker'
                    ? 'Road directions to GiG'
                    : 'Live seeker movement'}
              </p>
              <h2 className="font-display break-words text-sm font-bold leading-snug text-slate-900">
                {request.gigTitle}
              </h2>
            </div>
          </div>

          {routeInfo?.nextStep && !arrived && (
            <p className="mt-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold leading-snug text-emerald-900">
              {routeInfo.nextStep}
            </p>
          )}

          {destinationText && (
            <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-slate-600">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
              <span className="min-w-0 break-words">{destinationText}</span>
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            {routeInfo ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-800">
                {routeInfo.distanceKm < 1
                  ? `${Math.round(routeInfo.distanceKm * 1000)} m`
                  : `${routeInfo.distanceKm.toFixed(1)} km`}{' '}
                · {routeInfo.durationMin} min
              </span>
            ) : geocoding ? (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" />
                Finding road route…
              </span>
            ) : (
              <span className="text-slate-500">{geoStatus}</span>
            )}
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {arrived ? 'Arrived' : seekerCoords ? 'Live movement' : 'Waiting for GPS'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Hide navigation map"
          title="Hide map"
          className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-slate-900 active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Bottom section: separated Zoom bubbles above the bottom action card */}
      <div className="pointer-events-none relative z-20 mt-auto flex flex-col gap-3 p-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:p-4">
        <div className="flex justify-end pr-0.5">
          <div className="pointer-events-auto flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Zoom in"
              title="Zoom in"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-emerald-700 active:scale-95"
            >
              <Plus className="h-5 w-5" strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Zoom out"
              title="Zoom out"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-emerald-700 active:scale-95"
            >
              <Minus className="h-5 w-5" strokeWidth={2.4} />
            </button>
          </div>
        </div>

        <div className="pointer-events-auto mx-auto flex w-full max-w-md flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">
                {role === 'seeker' ? 'GiG Destination' : 'Accepted Seeker'}
              </p>
              <p className="break-words text-xs font-bold text-slate-900">
                {role === 'seeker'
                  ? request.posterName || request.gigTitle
                  : request.applicantName}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Recenter map"
              title="Recenter map"
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Recenter</span>
            </button>
          </div>

          {role === 'seeker' && !seekerDoneBanner && !navStarted && (
            <button
              type="button"
              onClick={handleStartNavigation}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.98]"
            >
              <Navigation className="h-4 w-4" strokeWidth={2.3} />
              <span>Start navigation</span>
            </button>
          )}

          {role === 'seeker' && seekerDoneBanner ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Arrived &amp; marked complete! Waiting for the GiG owner&apos;s star rating.
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={completing}
              onClick={() => void handleCompleteGig()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {completing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : role === 'owner' ? (
                <Star className="h-4 w-4 fill-current" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>
                {role === 'owner'
                  ? 'Complete GiG & rate seeker'
                  : 'Arrived — complete GiG'}
              </span>
            </button>
          )}

          {!request.ratedAt && (
            <button
              type="button"
              onClick={() => {
                setCancelError(null);
                setShowCancelModal(true);
              }}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 text-xs font-semibold text-red-700 transition hover:bg-red-50 active:scale-[0.98]"
            >
              <XCircle className="h-4 w-4" />
              <span>Cancel navigation</span>
            </button>
          )}
        </div>
      </div>

      {/* Required-Reason Cancel Navigation Modal */}
      {showCancelModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-nav-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleConfirmCancel}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                  <XCircle className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="cancel-nav-title"
                    className="font-display text-sm font-bold text-slate-900"
                  >
                    Cancel navigation
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Share a reason with{' '}
                    {role === 'seeker' ? 'the GiG owner' : request.applicantName}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setShowCancelModal(false)}
                aria-label="Close cancel form"
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_CANCEL_REASONS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setCancelReason(preset);
                    setCancelError(null);
                  }}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    cancelReason === preset
                      ? 'bg-red-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <label className="mt-3 block text-xs font-medium text-slate-700">
              Reason (required)
            </label>
            <textarea
              rows={3}
              required
              value={cancelReason}
              onChange={(e) => {
                setCancelReason(e.target.value);
                if (cancelError) setCancelError(null);
              }}
              placeholder="Explain why you need to cancel navigation…"
              className="mt-1 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 outline-none transition focus:border-red-500 focus:bg-white focus:ring-2 focus:ring-red-500/15"
            />

            {cancelError && (
              <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                {cancelError}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setShowCancelModal(false)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Keep going
              </button>
              <button
                type="submit"
                disabled={cancelling || !cancelReason.trim()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
              >
                {cancelling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Send &amp; cancel</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Star Rating Modal for GiG Owner */}
      {showRatingModal && role === 'owner' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rate-seeker-title"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitRating}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xl"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-500">
              <Star className="h-6 w-6 fill-amber-500" />
            </div>
            <h3
              id="rate-seeker-title"
              className="font-display mt-3 text-lg font-bold text-slate-900"
            >
              Rate {request.applicantName}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Your star rating for <span className="font-semibold text-slate-800">{request.gigTitle}</span> will appear on their Seekers &amp; Hire Services listings.
            </p>

            <div className="mt-4 flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onMouseEnter={() => setHoverStars(n)}
                  onMouseLeave={() => setHoverStars(0)}
                  onClick={() => setStars(n)}
                  aria-label={`Rate ${n} star${n > 1 ? 's' : ''}`}
                  className="rounded-full p-1 transition hover:scale-110 active:scale-95"
                >
                  <Star
                    className={`h-8 w-8 transition ${
                      n <= displayStars
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300'
                    }`}
                    strokeWidth={1.8}
                  />
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-700">
              {displayStars} out of 5 stars
            </p>

            <textarea
              rows={2}
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder="Optional short thank-you or feedback…"
              className="mt-4 w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
            />

            {ratingError && (
              <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                {ratingError}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={submittingRating}
                onClick={() => setShowRatingModal(false)}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Later
              </button>
              <button
                type="submit"
                disabled={submittingRating}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                {submittingRating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Submit rating</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
