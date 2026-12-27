import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Loader2, LocateFixed, MapPin, Minimize2, Pencil, X } from 'lucide-react';
import type { SelectedLocation } from './GigTradeLocationPopup';

interface UserAvatarOsmMapProps {
  trade: string;
  initialLocation: SelectedLocation;
  userName: string;
  userPhotoURL?: string;
  isMinimized?: boolean;
  onMinimize: () => void;
  onLocationChange?: (location: SelectedLocation) => void;
  onChangeSelection: () => void;
  onClose: () => void;
  hideBottomPill?: boolean;
  focusTarget?: { lat: number; lng: number; label: string; nonce: number } | null;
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

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'U').slice(0, 2).toUpperCase();
}

function buildUserAvatarMarkerIcon(name: string, rawPhotoUrl?: string): L.DivIcon {
  const safePhoto = isSafeImageUrl(rawPhotoUrl);
  const root = document.createElement('div');
  root.style.position = 'relative';
  root.style.width = '56px';
  root.style.height = '64px';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.alignItems = 'center';

  const pulse = document.createElement('span');
  pulse.className = 'user-pin-pulse';
  pulse.style.position = 'absolute';
  pulse.style.top = '6px';
  pulse.style.width = '36px';
  pulse.style.height = '36px';
  pulse.style.borderRadius = '9999px';
  pulse.style.background = '#10b981';
  root.appendChild(pulse);

  const circle = document.createElement('div');
  circle.style.position = 'relative';
  circle.style.width = '48px';
  circle.style.height = '48px';
  circle.style.borderRadius = '9999px';
  circle.style.overflow = 'hidden';
  circle.style.border = '3px solid #ffffff';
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
  tip.style.borderTop = '10px solid #ffffff';
  tip.style.filter = 'drop-shadow(0 2px 3px rgba(0,0,0,0.25))';
  root.appendChild(tip);

  return L.divIcon({
    className: '',
    html: root,
    iconSize: [56, 64],
    iconAnchor: [28, 60],
  });
}

export function UserAvatarOsmMap({
  trade,
  initialLocation,
  userName,
  userPhotoURL,
  isMinimized = false,
  onMinimize,
  onLocationChange,
  onChangeSelection,
  onClose,
  hideBottomPill = false,
  focusTarget = null,
}: UserAvatarOsmMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const gigMarkerRef = useRef<L.CircleMarker | null>(null);

  const [location, setLocation] = useState<SelectedLocation>(initialLocation);
  const [pillImgFailed, setPillImgFailed] = useState(false);
  const [autoLocating, setAutoLocating] = useState(false);
  const [locError, setLocError] = useState('');

  const userInfoRef = useRef({ name: userName, photoURL: userPhotoURL });
  userInfoRef.current = { name: userName, photoURL: userPhotoURL };
  const onLocationChangeRef = useRef(onLocationChange);
  onLocationChangeRef.current = onLocationChange;

  useEffect(() => {
    setPillImgFailed(false);
  }, [userPhotoURL]);

  useEffect(() => {
    setLocation(initialLocation);
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([initialLocation.lat, initialLocation.lng]);
      mapRef.current.setView([initialLocation.lat, initialLocation.lng], mapRef.current.getZoom(), {
        animate: true,
      });
    }
  }, [initialLocation.lat, initialLocation.lng, initialLocation.label]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [initialLocation.lat, initialLocation.lng],
      zoom: 15,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);

    const marker = L.marker([initialLocation.lat, initialLocation.lng], {
      icon: buildUserAvatarMarkerIcon(userInfoRef.current.name, userInfoRef.current.photoURL),
    }).addTo(map);
    marker.bindTooltip(userInfoRef.current.name || 'You', { direction: 'top', offset: [0, -58] });
    markerRef.current = marker;

    map.on('click', (e: L.LeafletMouseEvent) => {
      const next: SelectedLocation = {
        lat: e.latlng.lat,
        lng: e.latlng.lng,
        label: `${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}`,
      };
      setLocation(next);
      setLocError('');
      marker.setLatLng([next.lat, next.lng]);
      onLocationChangeRef.current?.(next);
    });

    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 120);

    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      gigMarkerRef.current = null;
    };
  }, []);

  // Pan to a selected gig location without moving the user's avatar pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    if (gigMarkerRef.current) {
      gigMarkerRef.current.remove();
      gigMarkerRef.current = null;
    }
    const dot = L.circleMarker([focusTarget.lat, focusTarget.lng], {
      radius: 9,
      color: '#ffffff',
      weight: 3,
      fillColor: '#0f172a',
      fillOpacity: 1,
    }).addTo(map);
    dot.bindTooltip(focusTarget.label, { direction: 'top', offset: [0, -10] }).openTooltip();
    gigMarkerRef.current = dot;
    map.setView([focusTarget.lat, focusTarget.lng], 15, { animate: true });
  }, [focusTarget?.nonce]);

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
      markerRef.current.setIcon(buildUserAvatarMarkerIcon(userName, userPhotoURL));
      markerRef.current.setTooltipContent(userName || 'You');
    }
  }, [userName, userPhotoURL]);

  // Keep marker synced if user picks a new location
  useEffect(() => {
    if (mapRef.current && markerRef.current) {
      markerRef.current.setLatLng([location.lat, location.lng]);
    }
  }, [location]);

  const handleRecenter = () => {
    mapRef.current?.setView([location.lat, location.lng], 15, { animate: true });
  };

  const handleAutoLocate = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocError('Auto location is unavailable on this browser.');
      return;
    }
    setAutoLocating(true);
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = 'Current location';
        try {
          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
            String(lat)
          )}&lon=${encodeURIComponent(String(lng))}`;
          const res = await fetch(url, { headers: { Accept: 'application/json' } });
          if (res.ok) {
            const data = await res.json();
            if (typeof data?.display_name === 'string') {
              const parts = data.display_name
                .split(',')
                .map((s: string) => s.trim())
                .filter(Boolean);
              if (parts.length > 0) label = parts.slice(0, 3).join(', ');
            }
          }
        } catch {}
        const next: SelectedLocation = { lat, lng, label };
        setLocation(next);
        mapRef.current?.setView([lat, lng], 15, { animate: true });
        onLocationChangeRef.current?.(next);
        setAutoLocating(false);
      },
      () => {
        setLocError('Could not detect your location automatically.');
        setAutoLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div
      role="dialog"
      aria-modal={!isMinimized}
      aria-hidden={isMinimized}
      aria-label="Location map view"
      className={`fixed inset-0 z-40 flex flex-col bg-slate-200 transition-opacity ${
        isMinimized ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Top Floating Bar */}
      <header className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur-md sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black text-white">
            <MapPin className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-900">{trade}</p>
            <p className="truncate text-[11px] text-slate-500">{location.label}</p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onChangeSelection}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
          >
            <Pencil className="h-3 w-3" />
            <span className="hidden sm:inline">Change</span>
          </button>
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize map"
            title="Minimize map"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            title="Close map"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Map Viewport */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div ref={containerRef} className="h-full w-full" />

        {locError && (
          <div className="absolute top-3 right-14 left-3 z-[450] flex justify-center">
            <p className="rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-medium text-white shadow-md">
              {locError}
            </p>
          </div>
        )}

        {/* Map Action Controls: Auto-locate + Recenter */}
        <div className="absolute top-24 right-2.5 z-[450] flex flex-col gap-2">
          <button
            type="button"
            onClick={handleAutoLocate}
            disabled={autoLocating}
            aria-label="Set location automatically"
            title="Set location automatically"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow-md transition hover:bg-slate-50 disabled:opacity-60"
          >
            {autoLocating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LocateFixed className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Center on my location"
            title="Center on my location"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow-md transition hover:bg-slate-50"
          >
            <Crosshair className="h-4 w-4" />
          </button>
        </div>

        {/* Bottom Info Pill (hidden when Nearby Gigs sheet is expanded) */}
        {!hideBottomPill && (
          <div className="pointer-events-none absolute right-3 bottom-4 left-3 z-[450] flex justify-center pb-[env(safe-area-inset-bottom,0px)]">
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
                <p className="truncate text-[11px] text-slate-500">
                  Showing your location
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
