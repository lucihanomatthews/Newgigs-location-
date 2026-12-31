import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Eye,
  EyeOff,
  Flag,
  ListOrdered,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Star,
  Unlock,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { db, doc, setDoc } from '../lib/supabaseData';
import type { GigApplicationRequest } from './GigRequestPopup';
import { checkContentSafety } from '../lib/privacyAndSafety';
import { buildLocationCandidates } from '../lib/roadNavigation';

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

export interface RoadDirectionStep {
  index: number;
  instruction: string;
  roadName: string;
  maneuverType: string;
  modifier: string;
  exit?: number;
  distanceM: number;
  durationSec: number;
  location: LatLng;
}

interface RouteSummary {
  coords: LatLng[];
  distanceKm: number;
  durationMin: number;
  isRoadRoute: boolean;
  steps: RoadDirectionStep[];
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

function formatDistanceLabel(meters: number): string {
  const m = Math.max(0, Number(meters) || 0);
  if (m >= 1000) {
    return `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km`;
  }
  if (m >= 100) {
    return `${Math.round(m / 10) * 10} m`;
  }
  return `${Math.max(10, Math.round(m / 5) * 5)} m`;
}

function formatKilosLabel(distanceKm: number): string {
  const km = Math.max(0, Number(distanceKm) || 0);
  if (km < 1) {
    return `${km.toFixed(2)} km`;
  }
  return `${km.toFixed(1)} km`;
}

function formatTravelTimeLabel(durationMin: number): string {
  const mins = Math.max(1, Math.round(Number(durationMin) || 0));
  if (mins < 60) {
    return `${mins} min`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

function formatEtaTimeLabel(durationMin: number): string {
  const mins = Math.max(1, Math.round(Number(durationMin) || 0));
  const eta = new Date(Date.now() + mins * 60_000);
  return eta.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatBearingCompass(bearing?: number): string {
  if (typeof bearing !== 'number' || !Number.isFinite(bearing)) return '';
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  const idx = Math.round((((bearing % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function formatRoadLabel(step: any): string {
  const name = typeof step?.name === 'string' ? step.name.trim() : '';
  const ref = typeof step?.ref === 'string' ? step.ref.trim() : '';
  const dest = typeof step?.destinations === 'string' ? step.destinations.trim() : '';
  if (ref && name && !name.includes(ref)) {
    return `${name} (${ref})`;
  }
  if (name) return name;
  if (ref) return ref;
  if (dest) return dest;
  return '';
}

function formatExactTurnInstruction(step: any): string {
  if (!step || typeof step !== 'object') return '';
  const type = typeof step?.maneuver?.type === 'string' ? step.maneuver.type : '';
  const modifier =
    typeof step?.maneuver?.modifier === 'string' ? step.maneuver.modifier : '';
  const exit =
    typeof step?.maneuver?.exit === 'number' && Number.isFinite(step.maneuver.exit)
      ? step.maneuver.exit
      : undefined;
  const bearingAfter =
    typeof step?.maneuver?.bearing_after === 'number'
      ? step.maneuver.bearing_after
      : undefined;
  const roadLabel = formatRoadLabel(step);

  if (type === 'arrive') {
    const side = modifier ? ` on the ${modifier}` : '';
    return roadLabel
      ? `Arrive at ${roadLabel}${side}`
      : `Arrive at GiG owner destination${side}`;
  }

  if (type === 'depart') {
    const compass = formatBearingCompass(bearingAfter);
    const dirPart = compass ? `Head ${compass}` : 'Start';
    return roadLabel ? `${dirPart} on ${roadLabel}` : dirPart;
  }

  if (type === 'roundabout' || type === 'rotary') {
    const exitText = exit ? `take exit ${exit}` : 'continue through roundabout';
    return roadLabel
      ? `At the roundabout, ${exitText} onto ${roadLabel}`
      : `At the roundabout, ${exitText}`;
  }

  if (type === 'exit roundabout' || type === 'exit rotary') {
    return roadLabel ? `Exit roundabout onto ${roadLabel}` : 'Exit roundabout';
  }

  if (type === 'roundabout turn') {
    const turnDir = modifier ? `turn ${modifier}` : 'turn';
    return roadLabel
      ? `At the roundabout, ${turnDir} onto ${roadLabel}`
      : `At the roundabout, ${turnDir}`;
  }

  if (type === 'fork') {
    const keepSide = modifier ? `Keep ${modifier.replace('slight ', '')} at the fork` : 'Take the fork';
    return roadLabel ? `${keepSide} onto ${roadLabel}` : keepSide;
  }

  if (type === 'on ramp') {
    const dir = modifier ? ` (${modifier})` : '';
    return roadLabel ? `Take the ramp${dir} onto ${roadLabel}` : `Take the ramp${dir}`;
  }

  if (type === 'off ramp') {
    const dir = modifier ? ` on the ${modifier}` : '';
    return roadLabel ? `Take the exit${dir} toward ${roadLabel}` : `Take the exit${dir}`;
  }

  if (type === 'merge') {
    const dir = modifier ? ` ${modifier}` : '';
    return roadLabel ? `Merge${dir} onto ${roadLabel}` : `Merge${dir}`;
  }

  if (type === 'end of road') {
    const dir = modifier ? `Turn ${modifier}` : 'Turn';
    return roadLabel ? `At end of road, ${dir.toLowerCase()} onto ${roadLabel}` : `At end of road, ${dir.toLowerCase()}`;
  }

  if (type === 'new name') {
    return roadLabel ? `Continue onto ${roadLabel}` : 'Continue straight';
  }

  if (type === 'turn') {
    if (modifier === 'uturn') {
      return roadLabel ? `Make a U-turn onto ${roadLabel}` : 'Make a U-turn';
    }
    const turnDir = modifier ? `Turn ${modifier}` : 'Turn';
    return roadLabel ? `${turnDir} onto ${roadLabel}` : turnDir;
  }

  if (type === 'continue') {
    if (modifier === 'uturn') {
      return roadLabel ? `Make a U-turn onto ${roadLabel}` : 'Make a U-turn';
    }
    if (modifier && modifier !== 'straight') {
      return roadLabel ? `Keep ${modifier.replace('slight ', '')} onto ${roadLabel}` : `Keep ${modifier.replace('slight ', '')}`;
    }
    return roadLabel ? `Continue straight on ${roadLabel}` : 'Continue straight';
  }

  const fallbackAction = modifier ? `Continue ${modifier}` : 'Continue';
  return roadLabel ? `${fallbackAction} onto ${roadLabel}` : fallbackAction;
}

function parseOsrmSteps(rawSteps: any[]): RoadDirectionStep[] {
  if (!Array.isArray(rawSteps)) return [];
  const parsed: RoadDirectionStep[] = [];
  for (let i = 0; i < rawSteps.length; i++) {
    const step = rawSteps[i];
    if (!step || typeof step !== 'object') continue;
    const locArr = step?.maneuver?.location;
    const lng = Array.isArray(locArr) ? Number(locArr[0]) : NaN;
    const lat = Array.isArray(locArr) ? Number(locArr[1]) : NaN;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const maneuverType =
      typeof step?.maneuver?.type === 'string' ? step.maneuver.type : 'continue';
    const modifier =
      typeof step?.maneuver?.modifier === 'string' ? step.maneuver.modifier : '';
    const exit =
      typeof step?.maneuver?.exit === 'number' && Number.isFinite(step.maneuver.exit)
        ? step.maneuver.exit
        : undefined;
    const roadName = formatRoadLabel(step);
    const instruction = formatExactTurnInstruction(step);
    if (!instruction) continue;

    parsed.push({
      index: parsed.length,
      instruction,
      roadName,
      maneuverType,
      modifier,
      exit,
      distanceM: Math.max(0, Number(step?.distance || 0)),
      durationSec: Math.max(0, Number(step?.duration || 0)),
      location: { lat, lng },
    });
  }
  return parsed;
}

async function geocodeAddress(query: string, signal: AbortSignal): Promise<LatLng | null> {
  const clean = query.trim();
  if (!clean) return null;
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
          return { lat, lng };
        }
      }
    }
  } catch {
    if (signal.aborted) return null;
  }

  // Fallback geocoder via OpenStreetMap Photon
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=1&lang=en`;
    const res = await fetch(photonUrl, { signal });
    if (res.ok) {
      const data = await res.json();
      const coords = data?.features?.[0]?.geometry?.coordinates;
      const lng = Array.isArray(coords) ? Number(coords[0]) : NaN;
      const lat = Array.isArray(coords) ? Number(coords[1]) : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return { lat, lng };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function requestOsrmEndpoint(
  baseUrl: string,
  from: LatLng,
  to: LatLng,
  signal: AbortSignal
): Promise<RouteSummary | null> {
  const url = `${baseUrl}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const data = await res.json();
  const route = data?.routes?.[0];
  const rawCoords = route?.geometry?.coordinates;
  if (!Array.isArray(rawCoords) || rawCoords.length < 2) return null;

  const coords: LatLng[] = rawCoords
    .map((pt: any) => ({ lat: Number(pt[1]), lng: Number(pt[0]) }))
    .filter((p: LatLng) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  if (coords.length < 2) return null;

  const distanceKm = Number(route.distance || 0) / 1000;
  const durationMin = Math.max(1, Math.round(Number(route.duration || 0) / 60));
  const rawSteps = route?.legs?.[0]?.steps;
  const steps = parseOsrmSteps(rawSteps);
  const nextStepObj = steps.length > 1 ? steps[1] : steps[0];
  const nextStep = nextStepObj?.instruction || '';

  return {
    coords,
    distanceKm,
    durationMin,
    isRoadRoute: true,
    steps,
    nextStep,
  };
}

async function fetchOsrmRoute(
  from: LatLng,
  to: LatLng,
  signal: AbortSignal
): Promise<RouteSummary> {
  const endpoints = [
    'https://router.project-osrm.org/route/v1/driving',
    'https://routing.openstreetmap.de/routed-car/route/v1/driving',
  ];

  for (const endpoint of endpoints) {
    if (signal.aborted) break;
    try {
      const summary = await requestOsrmEndpoint(endpoint, from, to, signal);
      if (summary) return summary;
    } catch {
      // Try next road-routing endpoint
    }
  }

  const distanceKm = haversineKm(from, to);
  const durationMin = Math.max(1, Math.round((distanceKm / 35) * 60));
  return {
    coords: [from, to],
    distanceKm,
    durationMin,
    isRoadRoute: false,
    steps: [],
  };
}

function findActiveStepIndex(steps: RoadDirectionStep[], current: LatLng | null): number {
  if (!steps.length) return 0;
  if (!current || steps.length === 1) return 0;

  let closestIdx = 0;
  let closestDist = Infinity;
  for (let i = 0; i < steps.length; i++) {
    const d = haversineKm(current, steps[i].location);
    if (d < closestDist) {
      closestDist = d;
      closestIdx = i;
    }
  }

  if (closestDist <= 0.045 && closestIdx < steps.length - 1) {
    return closestIdx + 1;
  }
  if (closestIdx === 0 && steps.length > 1) {
    return 1;
  }
  return closestIdx;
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
  const routeCasingRef = useRef<L.Polyline | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const routeBadgeMarkerRef = useRef<L.Marker | null>(null);
  const stepFocusMarkerRef = useRef<L.CircleMarker | null>(null);
  const fittedRef = useRef(false);
  const hasLocalGpsRef = useRef(false);
  const ownerCustomPinRef = useRef(false);
  const lastRoutedFromRef = useRef<LatLng | null>(null);
  const lastRoutedToRef = useRef<LatLng | null>(null);
  const spokenStartRef = useRef(false);
  const spokenArrivedRef = useRef(false);
  const lastSpokenStepInstructionRef = useRef<string>('');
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
  const [destLocked, setDestLocked] = useState<boolean>(Boolean(request.ownerDestLocked));
  const destLockedRef = useRef<boolean>(Boolean(request.ownerDestLocked));
  const [lockingDest, setLockingDest] = useState(false);
  const [geocoding, setGeocoding] = useState(true);
  const [geoStatus, setGeoStatus] = useState<string>('Locating exact GPS & road route…');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLocating, setGpsLocating] = useState(false);
  const [navStarted, setNavStarted] = useState(role === 'seeker');
  const [followUser, setFollowUser] = useState(role === 'seeker');
  const [arrived, setArrived] = useState(false);
  const [routeInfo, setRouteInfo] = useState<{
    distanceKm: number;
    durationMin: number;
    isRoadRoute: boolean;
    steps: RoadDirectionStep[];
    nextStep?: string;
  } | null>(null);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [selectedStepIdx, setSelectedStepIdx] = useState<number | null>(null);
  const [routeAttemptKey, setRouteAttemptKey] = useState(0);
  const [routingNow, setRoutingNow] = useState(false);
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
  const [hideBars, setHideBars] = useState(false);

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

  useEffect(() => {
    const locked = Boolean(request.ownerDestLocked);
    destLockedRef.current = locked;
    setDestLocked(locked);
  }, [request.ownerDestLocked]);

  // Sync live remote coordinates pushed by the other party via Supabase realtime
  useEffect(() => {
    if (role === 'seeker' && hasLocalGpsRef.current) return;
    if (
      typeof request.seekerLat === 'number' &&
      typeof request.seekerLng === 'number'
    ) {
      setSeekerCoords({ lat: request.seekerLat, lng: request.seekerLng });
    }
  }, [request.seekerLat, request.seekerLng, role]);

  useEffect(() => {
    if (
      role === 'owner' &&
      (hasLocalGpsRef.current || ownerCustomPinRef.current) &&
      !request.ownerDestLocked
    ) {
      return;
    }
    if (
      typeof request.ownerLat === 'number' &&
      typeof request.ownerLng === 'number'
    ) {
      setDestCoords({ lat: request.ownerLat, lng: request.ownerLng });
      setGeocoding(false);
    }
  }, [request.ownerLat, request.ownerLng, request.ownerDestLocked, role]);

  // Geocode GiG owner's address using free OpenStreetMap Nominatim + Photon (if live owner GPS isn't available yet)
  useEffect(() => {
    if (
      destLocked ||
      (typeof request.ownerLat === 'number' && typeof request.ownerLng === 'number')
    ) {
      setGeocoding(false);
      return;
    }
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      setGeocoding(true);
      const candidates = buildLocationCandidates(request.gigAddress, request.gigLocation);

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
  }, [request.gigAddress, request.gigLocation, request.ownerLat, request.ownerLng, destLocked]);

  const applyGpsPosition = useCallback(
    (pos: GeolocationPosition) => {
      const next: LatLng = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      hasLocalGpsRef.current = true;
      setGpsError(null);
      setGpsLocating(false);

      if (role === 'owner') {
        // When destination is locked (or owner manually placed pin), keep GiG destination fixed
        if (destLockedRef.current || ownerCustomPinRef.current) {
          setGeocoding(false);
          return;
        }
        setDestCoords(next);
        setGeocoding(false);
      } else {
        setSeekerCoords(next);
        setGeoStatus('Navigating from your exact location');
      }

      const now = Date.now();
      const prevSaved = lastSavedGpsRef.current.coords;
      const movedKm = prevSaved ? haversineKm(prevSaved, next) : 999;

      // Share movement in real time whenever user moves >= 6m or every 2.5 seconds
      if (movedKm >= 0.006 || now - lastSavedGpsRef.current.time > 2500) {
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
    [role, request.id]
  );

  const requestExactGpsNow = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Location services are unavailable on this device.');
      return;
    }
    setGpsLocating(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => applyGpsPosition(pos),
      (err) => {
        setGpsLocating(false);
        const msg =
          err?.code === 1
            ? 'Allow location access to navigate from your exact position.'
            : 'Could not lock exact GPS yet. Tap retry outside or near a window.';
        setGpsError(msg);
        if (role === 'seeker') {
          setGeoStatus('Enable GPS to start exact road directions');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, [applyGpsPosition, role]);

  // Grab immediate exact location & watch live GPS on BOTH devices
  useEffect(() => {
    if (!navigator.geolocation) {
      if (role === 'seeker') {
        setGeoStatus('Location services unavailable on this device');
        setGpsError('Location services unavailable on this device.');
      }
      return;
    }

    requestExactGpsNow();

    const watchId = navigator.geolocation.watchPosition(
      (pos) => applyGpsPosition(pos),
      () => {
        if (role === 'seeker' && !hasLocalGpsRef.current) {
          setGeoStatus('Enable GPS so road directions start from your exact location');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 1500 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [role, requestExactGpsNow, applyGpsPosition]);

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

    map.on('dragstart', () => {
      setFollowUser(false);
    });

    mapRef.current = map;

    window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapRef.current = null;
      seekerMarkerRef.current = null;
      destMarkerRef.current = null;
      routeCasingRef.current = null;
      routeLineRef.current = null;
      routeBadgeMarkerRef.current = null;
      stepFocusMarkerRef.current = null;
      fittedRef.current = false;
      lastRoutedFromRef.current = null;
      lastRoutedToRef.current = null;
    };
  }, []);

  // Update markers, check arrival, and update OSRM road directions as movement happens
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (destCoords) {
      const canDragDest = role === 'owner' && !destLocked;
      const destPopup = `<strong>${escapeHtml(request.gigTitle)}</strong><br/>${escapeHtml(
        destinationText || 'GiG destination'
      )}${
        destLocked
          ? '<br/><span style="color:#047857;font-weight:600;">Locked destination</span>'
          : role === 'owner'
            ? '<br/><span style="color:#475569;">Drag pin or tap Lock destination</span>'
            : ''
      }`;
      const destIcon = makeDivIcon(destLocked ? '#047857' : '#059669', 'G');

      if (!destMarkerRef.current) {
        const marker = L.marker([destCoords.lat, destCoords.lng], {
          icon: destIcon,
          draggable: canDragDest,
        })
          .bindPopup(destPopup)
          .addTo(map);

        marker.on('dragend', () => {
          if (destLockedRef.current || role !== 'owner') {
            marker.setLatLng([destCoords.lat, destCoords.lng]);
            return;
          }
          const pos = marker.getLatLng();
          const nextPin: LatLng = { lat: pos.lat, lng: pos.lng };
          ownerCustomPinRef.current = true;
          setDestCoords(nextPin);
          lastRoutedToRef.current = null;
          void setDoc(
            doc(db, 'marketRequests', request.id),
            {
              ownerLat: nextPin.lat,
              ownerLng: nextPin.lng,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          ).catch(() => {});
        });

        destMarkerRef.current = marker;
      } else {
        destMarkerRef.current.setLatLng([destCoords.lat, destCoords.lng]);
        destMarkerRef.current.setIcon(destIcon);
        destMarkerRef.current.setPopupContent(destPopup);
        if (canDragDest) {
          destMarkerRef.current.dragging?.enable();
        } else {
          destMarkerRef.current.dragging?.disable();
        }
      }
    }

    if (seekerCoords) {
      if (!seekerMarkerRef.current) {
        seekerMarkerRef.current = L.marker([seekerCoords.lat, seekerCoords.lng], {
          icon: makeDivIcon('#2563eb', role === 'seeker' ? 'You' : 'S', true),
        })
          .bindPopup(
            role === 'seeker'
              ? 'Your exact location (Start)'
              : `${escapeHtml(request.applicantName)} (moving)`
          )
          .addTo(map);
      } else {
        seekerMarkerRef.current.setLatLng([seekerCoords.lat, seekerCoords.lng]);
      }

      if (followUser && role === 'seeker') {
        map.panTo([seekerCoords.lat, seekerCoords.lng], { animate: true, duration: 0.55 });
      }
    }

    if (seekerCoords && destCoords) {
      const straightKm = haversineKm(seekerCoords, destCoords);
      if (straightKm <= ARRIVAL_RADIUS_KM) {
        announceArrived();
      }

      // Refresh road route when first available, retried manually, destination adjusted, or after moving >= 20m
      const prevFrom = lastRoutedFromRef.current;
      const prevTo = lastRoutedToRef.current;
      const shouldReroute =
        !prevFrom ||
        !prevTo ||
        haversineKm(prevFrom, seekerCoords) >= 0.02 ||
        haversineKm(prevTo, destCoords) >= 0.015;

      if (shouldReroute) {
        lastRoutedFromRef.current = seekerCoords;
        lastRoutedToRef.current = destCoords;
        const controller = new AbortController();
        setRoutingNow(true);
        void fetchOsrmRoute(seekerCoords, destCoords, controller.signal).then((res) => {
          setRoutingNow(false);
          if (!mapRef.current || controller.signal.aborted) return;

          const activeIdx = findActiveStepIndex(res.steps, seekerCoords);
          const activeStepObj = res.steps[activeIdx] || res.steps[0];
          const computedNextStep = activeStepObj?.instruction || res.nextStep;

          setRouteInfo({
            distanceKm: res.distanceKm,
            durationMin: res.durationMin,
            isRoadRoute: res.isRoadRoute,
            steps: res.steps,
            nextStep: computedNextStep,
          });
          setGeoStatus(
            res.distanceKm <= ARRIVAL_RADIUS_KM
              ? 'Arrived at destination'
              : res.isRoadRoute
                ? 'Following exact road directions'
                : 'Showing direct route (road routing unavailable)'
          );

          if (!spokenStartRef.current && res.distanceKm > ARRIVAL_RADIUS_KM && role === 'seeker' && navStarted) {
            spokenStartRef.current = true;
            if (!voiceMuted) {
              speakOnce(
                computedNextStep
                  ? `Start navigation. ${computedNextStep}.`
                  : 'Start navigation.'
              );
              if (computedNextStep) {
                lastSpokenStepInstructionRef.current = computedNextStep;
              }
            }
          } else if (
            navStarted &&
            role === 'seeker' &&
            !voiceMuted &&
            computedNextStep &&
            computedNextStep !== lastSpokenStepInstructionRef.current &&
            res.distanceKm > ARRIVAL_RADIUS_KM
          ) {
            lastSpokenStepInstructionRef.current = computedNextStep;
            speakOnce(computedNextStep);
          }

          // Ensure route polyline visually anchors right at exact start GPS -> road -> destination
          const routePoints: LatLng[] = [...res.coords];
          if (haversineKm(seekerCoords, routePoints[0]) > 0.004) {
            routePoints.unshift(seekerCoords);
          }
          if (haversineKm(destCoords, routePoints[routePoints.length - 1]) > 0.004) {
            routePoints.push(destCoords);
          }
          const latLngs = routePoints.map((c) => [c.lat, c.lng] as [number, number]);

          if (routeCasingRef.current) {
            routeCasingRef.current.setLatLngs(latLngs);
            routeCasingRef.current.setStyle({
              opacity: res.isRoadRoute ? 0.35 : 0.15,
            });
          } else {
            routeCasingRef.current = L.polyline(latLngs, {
              color: '#064e3b',
              weight: 9,
              opacity: res.isRoadRoute ? 0.35 : 0.15,
              lineJoin: 'round',
              lineCap: 'round',
            }).addTo(mapRef.current);
          }

          if (routeLineRef.current) {
            routeLineRef.current.setLatLngs(latLngs);
            routeLineRef.current.setStyle({
              dashArray: res.isRoadRoute ? undefined : '8, 8',
            });
          } else {
            routeLineRef.current = L.polyline(latLngs, {
              color: '#059669',
              weight: 5.5,
              opacity: 0.95,
              lineJoin: 'round',
              lineCap: 'round',
              dashArray: res.isRoadRoute ? undefined : '8, 8',
            }).addTo(mapRef.current);
          }

          // Display Time & Kilometers badge directly along the middle of the road line on the map
          const midPt = routePoints[Math.floor(routePoints.length / 2)] || seekerCoords;
          const timeLabel = formatTravelTimeLabel(res.durationMin);
          const kilosLabel = formatKilosLabel(res.distanceKm);
          const badgeIcon = L.divIcon({
            className: '',
            html: `<div style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;padding:4px 9px;border-radius:9999px;background:#0f172a;color:#ffffff;border:2px solid #10b981;box-shadow:0 4px 12px rgba(15,23,42,0.32);font-size:11px;font-weight:700;transform:translate(-50%,-50%);">
              <span>${escapeHtml(timeLabel)}</span>
              <span style="opacity:0.65;">·</span>
              <span style="color:#6ee7b7;">${escapeHtml(kilosLabel)}</span>
            </div>`,
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          });

          if (routeBadgeMarkerRef.current) {
            routeBadgeMarkerRef.current.setLatLng([midPt.lat, midPt.lng]);
            routeBadgeMarkerRef.current.setIcon(badgeIcon);
          } else {
            routeBadgeMarkerRef.current = L.marker([midPt.lat, midPt.lng], {
              icon: badgeIcon,
              interactive: false,
            }).addTo(mapRef.current);
          }

          if (!fittedRef.current) {
            fittedRef.current = true;
            if (followUser && role === 'seeker') {
              mapRef.current.setView([seekerCoords.lat, seekerCoords.lng], 17);
            } else {
              const bounds = L.latLngBounds(latLngs);
              mapRef.current.fitBounds(bounds, { padding: [80, 90] });
            }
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
    destLocked,
    seekerCoords,
    destinationText,
    request.id,
    request.gigTitle,
    request.applicantName,
    role,
    routeAttemptKey,
    navStarted,
    followUser,
    voiceMuted,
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
    setFollowUser(false);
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

  const handleFollowMyLocation = () => {
    requestExactGpsNow();
    setFollowUser(true);
    const map = mapRef.current;
    if (map && seekerCoords) {
      map.flyTo([seekerCoords.lat, seekerCoords.lng], 17, { duration: 0.65 });
    }
  };

  const handleStartNavigation = () => {
    requestExactGpsNow();
    setNavStarted(true);
    setFollowUser(true);
    spokenStartRef.current = true;
    const firstTurn = routeInfo?.nextStep;
    if (!voiceMuted) {
      speakOnce(firstTurn ? `Start navigation. ${firstTurn}.` : 'Start navigation.');
      if (firstTurn) {
        lastSpokenStepInstructionRef.current = firstTurn;
      }
    }
    const map = mapRef.current;
    if (map && seekerCoords) {
      map.flyTo([seekerCoords.lat, seekerCoords.lng], 17, { duration: 0.7 });
    } else {
      handleRecenter();
    }
  };

  const handleRetryRoadRoute = () => {
    lastRoutedFromRef.current = null;
    lastRoutedToRef.current = null;
    setRouteAttemptKey((prev) => prev + 1);
  };

  const handleToggleLockDestination = async () => {
    if (role !== 'owner') return;
    const nextLocked = !destLocked;
    setLockingDest(true);
    try {
      const now = new Date().toISOString();
      if (nextLocked) {
        let coordsToLock = destCoords;
        if (!coordsToLock && navigator.geolocation) {
          coordsToLock = await new Promise<LatLng | null>((resolve) => {
            navigator.geolocation.getCurrentPosition(
              (pos) =>
                resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
              () => resolve(null),
              { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
            );
          });
          if (coordsToLock) {
            setDestCoords(coordsToLock);
          }
        }
        destLockedRef.current = true;
        setDestLocked(true);
        await setDoc(
          doc(db, 'marketRequests', request.id),
          {
            ...(coordsToLock
              ? { ownerLat: coordsToLock.lat, ownerLng: coordsToLock.lng }
              : {}),
            ownerDestLocked: true,
            ownerDestLockedAt: now,
            updatedAt: now,
          },
          { merge: true }
        );
      } else {
        destLockedRef.current = false;
        setDestLocked(false);
        await setDoc(
          doc(db, 'marketRequests', request.id),
          {
            ownerDestLocked: false,
            updatedAt: now,
          },
          { merge: true }
        );
      }
    } finally {
      setLockingDest(false);
    }
  };

  const handleFocusStep = (step: RoadDirectionStep) => {
    const map = mapRef.current;
    setSelectedStepIdx(step.index);
    if (!map) return;

    map.flyTo([step.location.lat, step.location.lng], 17, { duration: 0.6 });
    if (stepFocusMarkerRef.current) {
      stepFocusMarkerRef.current.setLatLng([step.location.lat, step.location.lng]);
    } else {
      stepFocusMarkerRef.current = L.circleMarker([step.location.lat, step.location.lng], {
        radius: 9,
        color: '#ffffff',
        weight: 3,
        fillColor: '#2563eb',
        fillOpacity: 1,
      }).addTo(map);
    }
    stepFocusMarkerRef.current
      .bindPopup(
        `<strong>Step ${step.index + 1}</strong><br/>${escapeHtml(step.instruction)}`
      )
      .openPopup();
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
  const routeSteps = routeInfo?.steps || [];
  const activeStepIndex = findActiveStepIndex(routeSteps, seekerCoords);
  const activeStep = routeSteps[activeStepIndex] || null;
  const followingStep =
    activeStepIndex + 1 < routeSteps.length ? routeSteps[activeStepIndex + 1] : null;
  const distToActiveStepM =
    activeStep && seekerCoords
      ? Math.round(haversineKm(seekerCoords, activeStep.location) * 1000)
      : activeStep?.distanceM || 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GiG navigation map"
      className="fixed inset-0 z-50 flex flex-col bg-slate-100"
    >
      {/* Full-screen Leaflet OpenStreetMap */}
      <div ref={mapContainerRef} className="absolute inset-0 h-full w-full" />

      {/* Top floating navigation card + exact turn-by-turn road directions */}
      {!hideBars && (
        <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4">
          <div className="pointer-events-auto flex min-w-0 max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-lg backdrop-blur-md">
          <div className="px-3.5 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  {activeStep && !arrived ? (
                    renderTurnIcon(activeStep.maneuverType, activeStep.modifier, 'h-3.5 w-3.5')
                  ) : (
                    <Navigation className="h-3.5 w-3.5" strokeWidth={2.4} />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold tracking-wide text-emerald-700 uppercase">
                    {arrived
                      ? 'Arrived'
                      : role === 'seeker'
                        ? 'Road directions to GiG'
                        : 'Live road route & seeker'}
                  </p>
                  <h2 className="font-display break-words text-sm font-bold leading-snug text-slate-900">
                    {request.gigTitle}
                  </h2>
                </div>
              </div>

              {role === 'seeker' && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceMuted;
                    setVoiceMuted(next);
                    if (next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                    }
                  }}
                  aria-label={voiceMuted ? 'Unmute voice directions' : 'Mute voice directions'}
                  title={voiceMuted ? 'Unmute voice directions' : 'Mute voice directions'}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  {voiceMuted ? (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5 text-emerald-700" />
                  )}
                </button>
              )}
            </div>

            {!arrived && activeStep && (
              <div className="mt-2 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3 py-2 text-emerald-950">
                <div className="flex items-start gap-2">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-2xs">
                    {renderTurnIcon(activeStep.maneuverType, activeStep.modifier, 'h-4 w-4')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      {distToActiveStepM > 0 && (
                        <span className="text-[11px] font-extrabold text-emerald-800">
                          In {formatDistanceLabel(distToActiveStepM)}
                        </span>
                      )}
                      {activeStep.roadName && (
                        <span className="text-[10px] font-semibold text-emerald-700">
                          · {activeStep.roadName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold leading-snug text-slate-900">
                      {activeStep.instruction}
                    </p>
                    {followingStep && (
                      <p className="mt-1 text-[10px] font-medium text-slate-600">
                        Then: {followingStep.instruction}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {destinationText && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-slate-600">
                <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                <span className="min-w-0 break-words">{destinationText}</span>
              </p>
            )}

            {routeInfo ? (
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <Clock className="h-4 w-4 shrink-0 text-emerald-700" strokeWidth={2.2} />
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold tracking-wide text-slate-400 uppercase">
                      Est. Time
                    </p>
                    <p className="text-xs font-extrabold leading-tight text-slate-900">
                      {formatTravelTimeLabel(routeInfo.durationMin)}
                    </p>
                    <p className="text-[10px] font-medium text-slate-500">
                      Arrive ~{formatEtaTimeLabel(routeInfo.durationMin)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <Navigation className="h-4 w-4 shrink-0 text-blue-600" strokeWidth={2.2} />
                  <div className="min-w-0">
                    <p className="text-[9px] font-semibold tracking-wide text-slate-400 uppercase">
                      Distance
                    </p>
                    <p className="text-xs font-extrabold leading-tight text-slate-900">
                      {formatKilosLabel(routeInfo.distanceKm)}
                    </p>
                    <p className="text-[10px] font-medium text-slate-500">
                      {routeInfo.isRoadRoute ? 'Exact road route' : 'Direct estimate'}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px]">
                {geocoding || routingNow || gpsLocating ? (
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                    <span>{gpsLocating ? 'Locking your exact GPS location…' : 'Finding road route, time & km…'}</span>
                  </span>
                ) : (
                  <span className="text-slate-600">{gpsError || geoStatus}</span>
                )}
              </div>
            )}

            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {arrived
                  ? 'Arrived'
                  : seekerCoords
                    ? role === 'seeker'
                      ? 'From your exact location'
                      : 'Seeker live GPS'
                    : 'Waiting for exact GPS'}
              </span>

              {destLocked && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                  <Lock className="h-2.5 w-2.5" strokeWidth={2.4} />
                  <span>Destination locked</span>
                </span>
              )}

              {!seekerCoords && role === 'seeker' && (
                <button
                  type="button"
                  onClick={requestExactGpsNow}
                  disabled={gpsLocating}
                  className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  <LocateFixed className="h-3 w-3" />
                  <span>{gpsLocating ? 'Locating…' : 'Use exact GPS'}</span>
                </button>
              )}

              {routeSteps.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDirectionsOpen((prev) => !prev)}
                  aria-expanded={directionsOpen}
                  className={`ml-auto inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                    directionsOpen
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  <ListOrdered className="h-3 w-3" />
                  <span>Directions ({routeSteps.length})</span>
                  {directionsOpen ? (
                    <ChevronUp className="h-3 w-3" />
                  ) : (
                    <ChevronDown className="h-3 w-3" />
                  )}
                </button>
              )}

              {routeInfo && !routeInfo.isRoadRoute && (
                <button
                  type="button"
                  onClick={handleRetryRoadRoute}
                  disabled={routingNow}
                  className="ml-auto inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100"
                >
                  <RefreshCw className={`h-3 w-3 ${routingNow ? 'animate-spin' : ''}`} />
                  <span>Retry road route</span>
                </button>
              )}
            </div>
          </div>

          {directionsOpen && routeSteps.length > 0 && (
            <div className="max-h-56 overflow-y-auto border-t border-slate-200 bg-slate-50/90 px-3 py-2 sm:max-h-64">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                <span>Exact Road Directions ({routeSteps.length} steps)</span>
                <span className="text-emerald-700">Tap any step to view turn</span>
              </div>
              <ol className="space-y-1.5">
                {routeSteps.map((step) => {
                  const isActive = step.index === activeStepIndex && !arrived;
                  const isPassed = step.index < activeStepIndex || arrived;
                  const isFocused = selectedStepIdx === step.index;
                  return (
                    <li key={`${step.index}-${step.instruction}`}>
                      <button
                        type="button"
                        onClick={() => handleFocusStep(step)}
                        className={`flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${
                          isFocused
                            ? 'border-blue-400 bg-blue-50/90'
                            : isActive
                              ? 'border-emerald-300 bg-white shadow-2xs'
                              : isPassed
                                ? 'border-slate-200/70 bg-white/60 opacity-70 hover:opacity-100'
                                : 'border-slate-200 bg-white hover:border-emerald-200'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                            isPassed
                              ? 'bg-emerald-100 text-emerald-700'
                              : isActive
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {isPassed ? (
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          ) : (
                            renderTurnIcon(step.maneuverType, step.modifier, 'h-3.5 w-3.5')
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold text-slate-400">
                              Step {step.index + 1}
                              {isActive ? ' · Next' : ''}
                            </span>
                            {step.distanceM > 0 && (
                              <span className="shrink-0 text-[10px] font-semibold text-slate-600">
                                {formatDistanceLabel(step.distanceM)}
                                {step.durationSec >= 60
                                  ? ` · ${Math.round(step.durationSec / 60)} min`
                                  : ''}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold leading-snug text-slate-900">
                            {step.instruction}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHideBars((prev) => !prev)}
            aria-label={hideBars ? 'Show floating bars' : 'Hide floating bars'}
            title={hideBars ? 'Show floating bars' : 'Hide floating bars'}
            className="pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 text-xs font-semibold text-slate-700 shadow-lg backdrop-blur-md transition hover:bg-white active:scale-95"
          >
            {hideBars ? (
              <>
                <Eye className="h-4 w-4 text-emerald-700" />
                <span>Show bars</span>
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4 text-slate-500" />
                <span>Hide bars</span>
              </>
            )}
          </button>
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
      </div>
      )}

      {hideBars && (
        <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4">
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHideBars(false)}
              className="pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-600 px-4 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition hover:bg-emerald-700 active:scale-95"
            >
              <Eye className="h-4 w-4" />
              <span>Show navigation bars</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-lg backdrop-blur-md transition hover:bg-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom section: separated Zoom bubbles above the bottom action card */}
      {!hideBars && (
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
              {routeInfo && (
                <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">
                  {formatTravelTimeLabel(routeInfo.durationMin)} · {formatKilosLabel(routeInfo.distanceKm)}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {role === 'seeker' && (
                <button
                  type="button"
                  onClick={handleFollowMyLocation}
                  aria-label="Follow my exact location"
                  title="Follow my exact location"
                  className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition ${
                    followUser
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  <span>{followUser ? 'Following' : 'My location'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRecenter}
                aria-label="Show full road route"
                title="Show full road route"
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Full route</span>
              </button>
            </div>
          </div>

          {role === 'owner' && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    destLocked
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {destLocked ? (
                    <Lock className="h-3.5 w-3.5" strokeWidth={2.3} />
                  ) : (
                    <Unlock className="h-3.5 w-3.5" strokeWidth={2.3} />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-900">
                    {destLocked
                      ? 'GiG destination position locked'
                      : 'GiG destination position unlocked'}
                  </p>
                  <p className="text-[10px] leading-snug text-slate-500">
                    {destLocked
                      ? 'Pin stays fixed on the map even if you move'
                      : 'Drag pin if needed, then lock so it will not move'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={lockingDest}
                onClick={() => void handleToggleLockDestination()}
                className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold transition disabled:opacity-60 ${
                  destLocked
                    ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                {lockingDest ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : destLocked ? (
                  <Unlock className="h-3 w-3" />
                ) : (
                  <Lock className="h-3 w-3" />
                )}
                <span>{destLocked ? 'Unlock' : 'Lock'}</span>
              </button>
            </div>
          )}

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
      )}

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
