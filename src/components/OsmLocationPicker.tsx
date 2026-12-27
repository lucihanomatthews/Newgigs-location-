import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import { geocodeAddress, reverseGeocode, type LatLng } from '../lib/osm';

interface OsmLocationPickerProps {
  initialCoords?: LatLng | null;
  initialLabel?: string;
  onConfirm: (coords: LatLng, label: string) => void;
  onClose: () => void;
}

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    html: `
      <div style="width:30px;height:30px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#1877f2;border:3px solid #ffffff;box-shadow:0 4px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
        <div style="width:9px;height:9px;border-radius:9999px;background:#ffffff;transform:rotate(45deg);"></div>
      </div>
    `,
  });
}

export function OsmLocationPicker({
  initialCoords,
  initialLabel = '',
  onConfirm,
  onClose,
}: OsmLocationPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const [coords, setCoords] = useState<LatLng | null>(initialCoords || null);
  const [label, setLabel] = useState(initialLabel);
  const [searchQuery, setSearchQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const placePin = (pt: LatLng, moveView = false) => {
    setCoords(pt);
    const map = mapRef.current;
    if (!map) return;
    if (!markerRef.current) {
      markerRef.current = L.marker([pt.lat, pt.lng], { icon: createPinIcon() }).addTo(map);
    } else {
      markerRef.current.setLatLng([pt.lat, pt.lng]);
    }
    if (moveView) {
      map.setView([pt.lat, pt.lng], 15, { animate: true });
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: initialCoords ? [initialCoords.lat, initialCoords.lng] : [20, 0],
      zoom: initialCoords ? 14 : 2,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    if (initialCoords) {
      markerRef.current = L.marker([initialCoords.lat, initialCoords.lng], {
        icon: createPinIcon(),
      }).addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const pt = { lat: e.latlng.lat, lng: e.latlng.lng };
      setCoords(pt);
      setError('');
      if (!markerRef.current) {
        markerRef.current = L.marker([pt.lat, pt.lng], { icon: createPinIcon() }).addTo(map);
      } else {
        markerRef.current.setLatLng([pt.lat, pt.lng]);
      }
      void reverseGeocode(pt.lat, pt.lng).then((name) => {
        if (name) setLabel(name);
      });
    });

    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 120);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [initialCoords]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Location is not supported by this browser.');
      return;
    }
    setBusy(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const pt = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        placePin(pt, true);
        const name = await reverseGeocode(pt.lat, pt.lng);
        if (name) setLabel(name);
        setBusy(false);
      },
      () => {
        setError('Could not get your current location. Tap the map or search instead.');
        setBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setBusy(true);
    setError('');
    try {
      const hit = await geocodeAddress(searchQuery);
      if (!hit) {
        setError('No matching place found. Try adding your city or tap the map.');
        return;
      }
      placePin({ lat: hit.lat, lng: hit.lng }, true);
      const shortName = hit.displayName.split(',').slice(0, 3).join(', ');
      setLabel(shortName);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pin gig destination"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[84dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:h-[78dvh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-[#1c1e21]">Pin gig destination</h3>
            <p className="text-[11px] text-[#65676b]">
              Tap the map or search so accepted workers get road directions
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close picker"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#e4e6eb] text-black hover:bg-[#d8dadf]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSearch(e)} className="flex items-center gap-1.5 border-b border-slate-100 px-3 py-2">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#65676b]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search street, landmark, or area..."
              className="h-9 w-full rounded-lg bg-[#f0f2f5] pr-2.5 pl-8 text-xs outline-none focus:ring-2 focus:ring-[#1877f2]/25"
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="h-9 rounded-lg bg-[#1877f2] px-3 text-xs font-semibold text-white hover:bg-[#166fe5] disabled:opacity-60"
          >
            Find
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleUseGps}
            title="Use my current location"
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#e4e6eb] px-2.5 text-xs font-semibold text-black hover:bg-[#d8dadf]"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">GPS</span>
          </button>
        </form>

        <div className="relative min-h-0 flex-1 bg-[#e4e6eb]">
          <div ref={containerRef} className="h-full w-full" />
        </div>

        <div className="space-y-2 border-t border-slate-200 px-4 py-3 pb-safe">
          {error && <p className="text-xs font-medium text-red-600">{error}</p>}
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-xs text-[#1c1e21]">
              <MapPin className="h-4 w-4 shrink-0 text-[#1877f2]" />
              <span className="truncate font-medium">
                {coords
                  ? label || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
                  : 'No pin placed yet — tap the map'}
              </span>
            </div>
            <button
              type="button"
              disabled={!coords}
              onClick={() => {
                if (!coords) return;
                onConfirm(coords, label || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
              }}
              className="h-9 shrink-0 rounded-lg bg-[#1877f2] px-4 text-xs font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-45"
            >
              Use pin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
