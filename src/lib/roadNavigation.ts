export interface RoadLatLng {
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
  location: RoadLatLng;
}

export interface RoadRouteSummary {
  coords: RoadLatLng[];
  distanceKm: number;
  durationMin: number;
  isRoadRoute: boolean;
  steps: RoadDirectionStep[];
  nextStep?: string;
}

const GEOCODE_CACHE = new Map<string, RoadLatLng | null>();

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

export function pickVoice(): SpeechSynthesisVoice | null {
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

export function speakNavigationText(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang || 'en-US';
    utterance.rate = 0.96;
    utterance.pitch = 1.06;
    utterance.volume = 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on unsupported browsers
  }
}

export function haversineKm(a: RoadLatLng, b: RoadLatLng): number {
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

export function formatStepDistance(meters: number): string {
  const m = Math.max(0, Number(meters) || 0);
  if (m >= 1000) {
    return `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km`;
  }
  if (m >= 100) {
    return `${Math.round(m / 10) * 10} m`;
  }
  return `${Math.max(10, Math.round(m / 5) * 5)} m`;
}

export function formatKilosLabel(distanceKm: number): string {
  const km = Math.max(0, Number(distanceKm) || 0);
  if (km < 1) {
    return `${km.toFixed(2)} km`;
  }
  return `${km.toFixed(1)} km`;
}

export function formatTravelTimeLabel(durationMin: number): string {
  const mins = Math.max(1, Math.round(Number(durationMin) || 0));
  if (mins < 60) {
    return `${mins} min`;
  }
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} hr ${rem} min` : `${hrs} hr`;
}

export function formatEtaTimeLabel(durationMin: number): string {
  const mins = Math.max(1, Math.round(Number(durationMin) || 0));
  const eta = new Date(Date.now() + mins * 60_000);
  return eta.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatBearingCompass(bearing?: number): string {
  if (typeof bearing !== 'number' || !Number.isFinite(bearing)) return '';
  const dirs = [
    'north',
    'northeast',
    'east',
    'southeast',
    'south',
    'southwest',
    'west',
    'northwest',
  ];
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
      : `Arrive at GiG post destination${side}`;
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
    const keepSide = modifier
      ? `Keep ${modifier.replace('slight ', '')} at the fork`
      : 'Take the fork';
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
    return roadLabel
      ? `At end of road, ${dir.toLowerCase()} onto ${roadLabel}`
      : `At end of road, ${dir.toLowerCase()}`;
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
      return roadLabel
        ? `Keep ${modifier.replace('slight ', '')} onto ${roadLabel}`
        : `Keep ${modifier.replace('slight ', '')}`;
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

async function requestOsrmEndpoint(
  baseUrl: string,
  from: RoadLatLng,
  to: RoadLatLng,
  signal: AbortSignal
): Promise<RoadRouteSummary | null> {
  const url = `${baseUrl}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const data = await res.json();
  const route = data?.routes?.[0];
  const rawCoords = route?.geometry?.coordinates;
  if (!Array.isArray(rawCoords) || rawCoords.length < 2) return null;

  const coords: RoadLatLng[] = rawCoords
    .map((pt: any) => ({ lat: Number(pt[1]), lng: Number(pt[0]) }))
    .filter((p: RoadLatLng) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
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

export async function fetchRoadDirections(
  from: RoadLatLng,
  to: RoadLatLng,
  signal: AbortSignal
): Promise<RoadRouteSummary> {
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
      // Fall back to secondary routing server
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

export function findActiveStepIndex(
  steps: RoadDirectionStep[],
  current: RoadLatLng | null
): number {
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

export async function geocodeLocationCandidate(
  query: string,
  signal: AbortSignal
): Promise<RoadLatLng | null> {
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

export function buildLocationCandidates(address?: string, location?: string): string[] {
  const cleanAddr = (address || '').replace(/[()]/g, ' ').trim();
  const cleanLoc = (location || '').replace(/[()]/g, ' ').trim();
  const combined = [cleanAddr, cleanLoc].filter(Boolean).join(', ');
  const parts = cleanLoc
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const trailingTwo = parts.length > 2 ? parts.slice(-2).join(', ') : '';
  const trailingOne = parts.length > 1 ? parts[parts.length - 1] : '';

  return Array.from(
    new Set([combined, cleanAddr, cleanLoc, trailingTwo, trailingOne].filter(Boolean))
  );
}
