export type TravelMode = 'driving' | 'foot' | 'bike';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeocodedPlace {
  lat: number;
  lng: number;
  displayName: string;
}

export interface RouteStep {
  instruction: string;
  streetName: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuverType: string;
  modifier?: string;
  location: LatLng;
}

export interface OsmRouteResult {
  coordinates: Array<[number, number]>; // [lat, lng] for Leaflet
  distanceMeters: number;
  durationSeconds: number;
  steps: RouteStep[];
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) {
    return `${Math.round(meters / 10) * 10 || Math.round(meters)} m`;
  }
  const km = meters / 1000;
  return km < 10 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '1 min';
  const totalMins = Math.max(1, Math.round(seconds / 60));
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export async function geocodeAddress(query: string): Promise<GeocodedPlace | null> {
  const clean = query.trim();
  if (!clean) return null;
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(clean)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;
  const hit = data[0];
  const lat = Number(hit.lat);
  const lng = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat,
    lng,
    displayName: typeof hit.display_name === 'string' ? hit.display_name : clean,
  };
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return '';
    const data = await res.json();
    if (typeof data?.display_name === 'string') {
      const parts = data.display_name.split(',').map((s: string) => s.trim()).filter(Boolean);
      return parts.slice(0, 3).join(', ');
    }
    return '';
  } catch {
    return '';
  }
}

function buildStepInstruction(step: any): string {
  const type = String(step?.maneuver?.type || '').toLowerCase();
  const modifier = String(step?.maneuver?.modifier || '').toLowerCase();
  const name = typeof step?.name === 'string' ? step.name.trim() : '';
  const ref = typeof step?.ref === 'string' ? step.ref.trim() : '';
  const road = name || ref;

  const onto = road ? ` onto ${road}` : '';
  const on = road ? ` on ${road}` : '';

  if (type === 'depart') {
    return road ? `Head ${modifier || 'out'} on ${road}` : `Start moving ${modifier || ''}`.trim();
  }
  if (type === 'arrive') {
    if (modifier === 'left') return 'Arrive at destination on your left';
    if (modifier === 'right') return 'Arrive at destination on your right';
    return 'Arrive at your destination';
  }
  if (type === 'roundabout' || type === 'rotary') {
    const exit = step?.maneuver?.exit;
    const exitText = exit ? `take exit ${exit}` : 'exit';
    return `Enter roundabout and ${exitText}${onto}`;
  }
  if (type === 'fork') {
    return `Keep ${modifier || 'straight'} at the fork${onto}`;
  }
  if (type === 'merge') {
    return `Merge ${modifier || ''}${onto}`.replace(/\s+/g, ' ').trim();
  }
  if (type === 'on ramp' || type === 'off ramp') {
    return `Take the ramp ${modifier || ''}${onto}`.replace(/\s+/g, ' ').trim();
  }
  if (type === 'new name' || type === 'continue') {
    return road ? `Continue onto ${road}` : `Continue ${modifier || 'straight'}`;
  }
  if (type === 'turn' || type === 'end of road') {
    if (modifier === 'uturn') return `Make a U-turn${onto}`;
    if (modifier) return `Turn ${modifier}${onto}`;
    return `Turn${onto}`;
  }
  if (modifier === 'uturn') return `Make a U-turn${onto}`;
  return road ? `Continue${on}` : 'Continue straight';
}

function parseOsrmPayload(data: any): OsmRouteResult | null {
  const route = data?.routes?.[0];
  if (!route?.geometry?.coordinates || !Array.isArray(route.geometry.coordinates)) {
    return null;
  }
  const coordinates: Array<[number, number]> = route.geometry.coordinates
    .filter((pt: any) => Array.isArray(pt) && pt.length >= 2)
    .map((pt: [number, number]) => [pt[1], pt[0]]);

  if (coordinates.length < 2) return null;

  const rawSteps: any[] = [];
  if (Array.isArray(route.legs)) {
    for (const leg of route.legs) {
      if (Array.isArray(leg?.steps)) rawSteps.push(...leg.steps);
    }
  }

  const steps: RouteStep[] = rawSteps.map((s) => {
    const loc = Array.isArray(s?.maneuver?.location)
      ? { lat: Number(s.maneuver.location[1]), lng: Number(s.maneuver.location[0]) }
      : { lat: coordinates[0][0], lng: coordinates[0][1] };
    return {
      instruction: buildStepInstruction(s),
      streetName: typeof s?.name === 'string' ? s.name.trim() : '',
      distanceMeters: Number(s?.distance || 0),
      durationSeconds: Number(s?.duration || 0),
      maneuverType: String(s?.maneuver?.type || 'continue').toLowerCase(),
      modifier: typeof s?.maneuver?.modifier === 'string' ? s.maneuver.modifier.toLowerCase() : undefined,
      location: loc,
    };
  });

  return {
    coordinates,
    distanceMeters: Number(route.distance || 0),
    durationSeconds: Number(route.duration || 0),
    steps,
  };
}

export async function fetchOsmRoute(
  origin: LatLng,
  destination: LatLng,
  mode: TravelMode
): Promise<OsmRouteResult> {
  const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
  const query = 'overview=full&geometries=geojson&steps=true';

  const routedHost =
    mode === 'bike'
      ? `https://routing.openstreetmap.de/routed-bike/route/v1/driving/${coords}?${query}`
      : mode === 'foot'
        ? `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${coords}?${query}`
        : `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coords}?${query}`;

  const fallbackHost = `https://router.project-osrm.org/route/v1/${mode === 'bike' ? 'bike' : mode === 'foot' ? 'foot' : 'driving'}/${coords}?${query}`;

  const endpoints = [routedHost, fallbackHost];
  let lastError = 'Could not load road directions.';

  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(endpoint, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) {
        lastError = `Routing service returned HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      const parsed = parseOsrmPayload(data);
      if (parsed) return parsed;
      lastError = data?.message || 'No road route found between these points.';
    } catch (err: any) {
      lastError = err?.name === 'AbortError' ? 'Routing request timed out.' : err?.message || lastError;
    }
  }

  throw new Error(lastError);
}
