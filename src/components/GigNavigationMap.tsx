import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  CheckCircle2,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  Star,
  X,
} from 'lucide-react';
import { db, doc, setDoc } from '../lib/supabaseData';
import type { GigApplicationRequest } from './GigRequestPopup';

interface LatLng {
  lat: number;
  lng: number;
}

interface RouteSummary {
  coords: LatLng[];
  distanceKm: number;
  durationMin: number;
  isRoadRoute: boolean;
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
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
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
          return { coords, distanceKm, durationMin, isRoadRoute: true };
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
    html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
      ${pulseRing}
      <div style="position:relative;width:26px;height:26px;border-radius:9999px;background:${color};border:3px solid #ffffff;box-shadow:0 3px 10px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;">
        ${label}
      </div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

interface GigNavigationMapProps {
  request: GigApplicationRequest;
  role: 'seeker' | 'owner';
  onClose: () => void;
  onRated?: (stars: number, applicantName: string, gigTitle: string) => void;
}

export function GigNavigationMap({
  request,
  role,
  onClose,
  onRated,
}: GigNavigationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const seekerMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const fittedRef = useRef(false);

  const destinationText = (
    request.gigAddress ||
    request.gigLocation ||
    ''
  ).trim();

  const [destCoords, setDestCoords] = useState<LatLng | null>(null);
  const [seekerCoords, setSeekerCoords] = useState<LatLng | null>(null);
  const [geocoding, setGeocoding] = useState(true);
  const [geoStatus, setGeoStatus] = useState<string>('Locating route…');
  const [routeInfo, setRouteInfo] = useState<{
    distanceKm: number;
    durationMin: number;
    isRoadRoute: boolean;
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

  useEffect(() => {
    if (role === 'owner' && request.gigCompleted && !request.ratedAt) {
      setShowRatingModal(true);
    }
    if (request.gigCompleted) {
      setSeekerDoneBanner(true);
    }
  }, [role, request.gigCompleted, request.ratedAt]);

  // Allow Escape to close map (when rating modal isn't open)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showRatingModal) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, showRatingModal]);

  // Geocode destination address using OpenStreetMap Nominatim (free, no API key)
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      setGeocoding(true);
      const candidates = [
        request.gigAddress || '',
        request.gigLocation || '',
      ]
        .map((c) => c.trim())
        .filter(Boolean);

      let found: LatLng | null = null;
      for (const candidate of candidates) {
        found = await geocodeAddress(candidate, controller.signal);
        if (found) break;
      }

      if (!active) return;
      if (found) {
        setDestCoords(found);
      } else {
        setGeoStatus('Destination address pinned from GiG details');
      }
      setGeocoding(false);
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [request.gigAddress, request.gigLocation]);

  // Track seeker live location via browser geolocation
  useEffect(() => {
    if (role === 'owner') {
      if (
        typeof request.seekerLat === 'number' &&
        typeof request.seekerLng === 'number'
      ) {
        setSeekerCoords({ lat: request.seekerLat, lng: request.seekerLng });
      }
      return;
    }

    if (!navigator.geolocation) {
      setGeoStatus('Location services unavailable on this device');
      return;
    }

    const lastSavedRef = { time: 0 };
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const next: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setSeekerCoords(next);
        setGeoStatus('Live GPS navigation active');

        const now = Date.now();
        if (now - lastSavedRef.time > 8000) {
          lastSavedRef.time = now;
          void setDoc(
            doc(db, 'marketRequests', request.id),
            {
              seekerLat: next.lat,
              seekerLng: next.lng,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          ).catch(() => {});
        }
      },
      () => {
        setGeoStatus('Enable GPS to track live distance & route');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [role, request.id, request.seekerLat, request.seekerLng]);

  // Initialize Leaflet map with free OpenStreetMap tiles
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const initialCenter: LatLng = destCoords || seekerCoords || { lat: -26.2041, lng: 28.0473 };
    const map = L.map(container, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: destCoords || seekerCoords ? 14 : 6,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);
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
    };
  }, []);

  // Update markers & OSRM route whenever coordinates change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (destCoords) {
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker([destCoords.lat, destCoords.lng], {
          icon: makeDivIcon('#059669', 'G'),
        })
          .bindPopup(
            `<strong>${request.gigTitle}</strong><br/>${destinationText || 'GiG destination'}`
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
          .bindPopup(role === 'seeker' ? 'Your location' : request.applicantName)
          .addTo(map);
      } else {
        seekerMarkerRef.current.setLatLng([seekerCoords.lat, seekerCoords.lng]);
      }
    }

    if (seekerCoords && destCoords) {
      const controller = new AbortController();
      void fetchOsrmRoute(seekerCoords, destCoords, controller.signal).then((res) => {
        if (!mapRef.current) return;
        setRouteInfo({
          distanceKm: res.distanceKm,
          durationMin: res.durationMin,
          isRoadRoute: res.isRoadRoute,
        });
        setGeoStatus(
          res.isRoadRoute ? 'Navigating to GiG destination' : 'Direct route shown'
        );

        const latLngs = res.coords.map((c) => [c.lat, c.lng] as [number, number]);
        if (routeLineRef.current) {
          routeLineRef.current.setLatLngs(latLngs);
        } else {
          routeLineRef.current = L.polyline(latLngs, {
            color: '#059669',
            weight: 5,
            opacity: 0.9,
            dashArray: res.isRoadRoute ? undefined : '8, 8',
          }).addTo(mapRef.current);
        }

        if (!fittedRef.current) {
          fittedRef.current = true;
          const bounds = L.latLngBounds(latLngs);
          mapRef.current.fitBounds(bounds, { padding: [70, 70] });
        }
      });

      return () => controller.abort();
    }

    if (!fittedRef.current && (destCoords || seekerCoords)) {
      const target = destCoords || seekerCoords!;
      fittedRef.current = true;
      map.setView([target.lat, target.lng], 14);
    }
  }, [destCoords, seekerCoords, destinationText, request.gigTitle, request.applicantName, role]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    if (seekerCoords && destCoords) {
      const bounds = L.latLngBounds([
        [seekerCoords.lat, seekerCoords.lng],
        [destCoords.lat, destCoords.lng],
      ]);
      map.fitBounds(bounds, { padding: [70, 70] });
    } else if (destCoords) {
      map.setView([destCoords.lat, destCoords.lng], 15);
    } else if (seekerCoords) {
      map.setView([seekerCoords.lat, seekerCoords.lng], 15);
    }
  };

  const handleCompleteGig = async () => {
    if (role === 'owner') {
      setShowRatingModal(true);
      return;
    }
    setCompleting(true);
    try {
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
      onRated?.(stars, request.applicantName, request.gigTitle);
    } catch (err: any) {
      setRatingError(err?.message || 'Could not submit star rating.');
    } finally {
      setSubmittingRating(false);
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

      {/* Top floating navigation bar */}
      <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4">
        <div className="pointer-events-auto min-w-0 max-w-md rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Navigation className="h-3.5 w-3.5" strokeWidth={2.4} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-wide text-emerald-700 uppercase">
                {role === 'seeker' ? 'Navigating to GiG' : 'Tracking Seeker'}
              </p>
              <h2 className="font-display break-words text-sm font-bold leading-snug text-slate-900">
                {request.gigTitle}
              </h2>
            </div>
          </div>

          {destinationText && (
            <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-slate-600">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
              <span className="min-w-0 break-words">{destinationText}</span>
            </p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
            {routeInfo ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                {routeInfo.distanceKm < 1
                  ? `${Math.round(routeInfo.distanceKm * 1000)} m`
                  : `${routeInfo.distanceKm.toFixed(1)} km`}{' '}
                · {routeInfo.durationMin} min
              </span>
            ) : geocoding ? (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" />
                Finding destination…
              </span>
            ) : (
              <span className="text-slate-500">{geoStatus}</span>
            )}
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

      {/* Bottom floating action card */}
      <div className="pointer-events-none relative z-20 mt-auto p-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:p-4">
        <div className="pointer-events-auto mx-auto flex max-w-md flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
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
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Recenter</span>
            </button>
          </div>

          {role === 'seeker' && seekerDoneBanner ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                GiG marked complete! Waiting for the GiG owner&apos;s star rating.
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
                  : 'Complete GiG & request rating'}
              </span>
            </button>
          )}
        </div>
      </div>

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
