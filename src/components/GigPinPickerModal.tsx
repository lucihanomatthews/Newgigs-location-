import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Check, Loader2, LocateFixed, MapPin, Minus, Plus, X } from 'lucide-react';
import {
  buildLocationCandidates,
  geocodeLocationCandidate,
  type RoadLatLng,
} from '../lib/roadNavigation';

interface GigPinPickerModalProps {
  open: boolean;
  initialCoords?: RoadLatLng | null;
  addressHint?: string;
  locationHint?: string;
  onClose: () => void;
  onConfirm: (coords: RoadLatLng) => void;
}

function makePickerPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
      <span class="user-pin-pulse" style="position:absolute;inset:-6px;border-radius:9999px;background:#10b981;opacity:0.45;"></span>
      <div style="position:relative;width:34px;height:34px;border-radius:9999px;background:#059669;border:3px solid #ffffff;box-shadow:0 4px 14px rgba(15,23,42,0.4);display:flex;align-items:center;justify-content:center;color:#ffffff;font-size:13px;font-weight:800;">
        G
      </div>
    </div>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

export function GigPinPickerModal({
  open,
  initialCoords,
  addressHint,
  locationHint,
  onClose,
  onConfirm,
}: GigPinPickerModalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const [pin, setPin] = useState<RoadLatLng | null>(initialCoords || null);
  const [resolving, setResolving] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPin(initialCoords || null);
    setGpsNotice(null);
  }, [open, initialCoords]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const startCenter: RoadLatLng = initialCoords || { lat: -26.2041, lng: 28.0473 };
    const map = L.map(el, {
      center: [startCenter.lat, startCenter.lng],
      zoom: initialCoords ? 16 : 6,
      zoomControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      setPin({ lat: ev.latlng.lat, lng: ev.latlng.lng });
      setGpsNotice(null);
    });

    mapRef.current = map;
    window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [open]);

  // If no initial coordinates exist, try geocoding typed address/area or falling back to current GPS
  useEffect(() => {
    if (!open || initialCoords) return;
    const controller = new AbortController();
    let active = true;

    const run = async () => {
      setResolving(true);
      const candidates = buildLocationCandidates(addressHint, locationHint);
      let found: RoadLatLng | null = null;
      for (const candidate of candidates) {
        if (controller.signal.aborted) break;
        found = await geocodeLocationCandidate(candidate, controller.signal);
        if (found) break;
      }
      if (!active || controller.signal.aborted) return;
      if (found) {
        setPin((prev) => prev || found);
        mapRef.current?.setView([found.lat, found.lng], 15, { animate: true });
      } else if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            if (!active) return;
            const gps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            setPin((prev) => prev || gps);
            mapRef.current?.setView([gps.lat, gps.lng], 15, { animate: true });
          },
          () => {},
          { enableHighAccuracy: true, timeout: 7000, maximumAge: 30000 }
        );
      }
      setResolving(false);
    };

    void run();
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, initialCoords, addressHint, locationHint]);

  // Sync draggable marker with pin state
  useEffect(() => {
    const map = mapRef.current;
    if (!open || !map || !pin) return;

    if (markerRef.current) {
      markerRef.current.setLatLng([pin.lat, pin.lng]);
    } else {
      const marker = L.marker([pin.lat, pin.lng], {
        icon: makePickerPinIcon(),
        draggable: true,
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setPin({ lat: pos.lat, lng: pos.lng });
      });
      markerRef.current = marker;
    }
  }, [open, pin]);

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setGpsNotice('Location services unavailable on this device.');
      return;
    }
    setLocatingGps(true);
    setGpsNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        const gps = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPin(gps);
        mapRef.current?.flyTo([gps.lat, gps.lng], 17, { duration: 0.55 });
      },
      () => {
        setLocatingGps(false);
        setGpsNotice('Allow location access to snap to your exact GPS.');
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pin GiG location on map"
      className="fixed inset-0 z-[60] flex flex-col bg-slate-100"
    >
      <div ref={containerRef} className="absolute inset-0 h-full w-full cursor-crosshair" />

      <div className="pointer-events-none relative z-20 flex items-start justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] sm:p-4">
        <div className="pointer-events-auto flex min-w-0 max-w-md items-center gap-2.5 rounded-2xl border border-slate-200 bg-white/95 px-3.5 py-2.5 shadow-lg backdrop-blur-md">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <MapPin className="h-4 w-4" strokeWidth={2.3} />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold tracking-wide text-emerald-700 uppercase">
              Set GiG Destination
            </p>
            <p className="text-xs font-bold text-slate-900">
              {resolving ? 'Finding area on map…' : 'Tap map or drag G pin to set exact spot'}
            </p>
          </div>
          {resolving && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600" />}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close pin picker"
          className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="pointer-events-none relative z-20 mt-auto flex flex-col gap-3 p-3 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:p-4">
        <div className="flex items-end justify-between gap-2">
          <button
            type="button"
            onClick={handleUseMyGps}
            className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3.5 text-[11px] font-semibold text-slate-700 shadow-md backdrop-blur-md transition hover:bg-white"
          >
            <LocateFixed
              className={`h-3.5 w-3.5 text-blue-600 ${locatingGps ? 'animate-pulse' : ''}`}
            />
            <span>{locatingGps ? 'Locating…' : 'Use my GPS'}</span>
          </button>

          <div className="pointer-events-auto flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn()}
              aria-label="Zoom in"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-emerald-700"
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut()}
              aria-label="Zoom out"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg backdrop-blur-md transition hover:bg-white hover:text-emerald-700"
            >
              <Minus className="h-4 w-4" strokeWidth={2.4} />
            </button>
          </div>
        </div>

        <div className="pointer-events-auto mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
          {gpsNotice && (
            <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
              {gpsNotice}
            </p>
          )}
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">
                {pin ? 'Exact destination ready' : 'Tap anywhere on the map to drop pin'}
              </p>
              {pin && (
                <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                  {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pin}
                onClick={() => {
                  if (pin) onConfirm(pin);
                }}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
                <span>Confirm pin</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
