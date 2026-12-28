import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, Search, X } from 'lucide-react';
import type { SelectedLocation } from './GigTradeLocationPopup';

interface NominatimSuggestion {
  placeId: string;
  title: string;
  subtitle: string;
  fullLabel: string;
  lat: number;
  lng: number;
  countryCode?: string;
}

interface LocationAutocompleteInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSelectLocation?: (loc: SelectedLocation) => void;
  placeholder?: string;
  ariaLabel?: string;
  showAutoButton?: boolean;
  onPlaySound?: () => void;
  className?: string;
}

export function LocationAutocompleteInput({
  value,
  onChange,
  onSelectLocation,
  placeholder = 'Type address or area...',
  ariaLabel = 'Location address',
  showAutoButton = true,
  onPlaySound,
  className = '',
}: LocationAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<NominatimSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [focused, setFocused] = useState(false);
  const [locError, setLocError] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const skipNextSearchRef = useRef(true);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Fetch Nominatim location suggestions as user types
  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const clean = value.trim();
    if (clean.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      setLocError('');

      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(
          clean
        )}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!Array.isArray(data)) {
          setSuggestions([]);
          return;
        }
        const mapped: NominatimSuggestion[] = data
          .map((item: any, idx: number): NominatimSuggestion | null => {
            const lat = Number(item?.lat);
            const lng = Number(item?.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const display = typeof item?.display_name === 'string' ? item.display_name : '';
            const parts = display
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean);
            const title = (typeof item?.name === 'string' && item.name.trim()) || parts[0] || clean;
            const subtitle = parts.slice(1, 4).join(', ');
            const countryCode =
              typeof item?.address?.country_code === 'string'
                ? item.address.country_code.trim().toUpperCase()
                : undefined;
            return {
              placeId: String(item?.place_id || `${lat}_${lng}_${idx}`),
              title,
              subtitle,
              fullLabel: parts.slice(0, 3).join(', ') || display || clean,
              lat,
              lng,
              countryCode,
            };
          })
          .filter((x: NominatimSuggestion | null): x is NominatimSuggestion => x !== null);

        setSuggestions(mapped);
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setSuggestions([]);
        }
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [value]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handlePickSuggestion = (item: NominatimSuggestion) => {
    onPlaySound?.();
    skipNextSearchRef.current = true;
    onChange(item.fullLabel);
    onSelectLocation?.({
      lat: item.lat,
      lng: item.lng,
      label: item.fullLabel,
      countryCode: item.countryCode,
    });
    setSuggestions([]);
    setFocused(false);
    setLocError('');
  };

  const handleAutoDetect = () => {
    onPlaySound?.();
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocError('Location detection is unavailable in this browser.');
      return;
    }
    setLocating(true);
    setLocError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        let countryCode: string | undefined;
        try {
          const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${encodeURIComponent(
            String(lat)
          )}&lon=${encodeURIComponent(String(lng))}`;
          const res = await fetch(url, { headers: { Accept: 'application/json' } });
          if (res.ok) {
            const data = await res.json();
            if (typeof data?.address?.country_code === 'string') {
              countryCode = data.address.country_code.trim().toUpperCase();
            }
            if (typeof data?.display_name === 'string') {
              const parts = data.display_name
                .split(',')
                .map((s: string) => s.trim())
                .filter(Boolean);
              if (parts.length > 0) label = parts.slice(0, 3).join(', ');
            }
          }
        } catch {}

        skipNextSearchRef.current = true;
        onChange(label);
        onSelectLocation?.({ lat, lng, label, countryCode });
        setSuggestions([]);
        setFocused(false);
        setLocating(false);
      },
      () => {
        setLocError('Could not detect your location. Please type or allow permission.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    skipNextSearchRef.current = false;
    setLocError('');
    setFocused(true);
    onChange(e.target.value);
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={value}
            onChange={handleInputChange}
            onFocus={() => setFocused(true)}
            placeholder={placeholder}
            aria-label={ariaLabel}
            autoComplete="off"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-8 pl-8 text-xs text-slate-900 outline-none transition focus:border-black"
          />
          {searching ? (
            <Loader2 className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
          ) : (
            value && (
              <button
                type="button"
                aria-label="Clear location"
                onClick={() => {
                  skipNextSearchRef.current = true;
                  onChange('');
                  setSuggestions([]);
                  setLocError('');
                }}
                className="absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-black"
              >
                <X className="h-3 w-3" />
              </button>
            )
          )}
        </div>

        {showAutoButton && (
          <button
            type="button"
            disabled={locating}
            onClick={handleAutoDetect}
            title="Set my location automatically"
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 shadow-xs transition hover:border-black hover:bg-slate-50 active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            {locating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Crosshair className="h-3.5 w-3.5 text-emerald-600" />
            )}
            <span className="hidden sm:inline">{locating ? 'Detecting...' : 'Auto'}</span>
          </button>
        )}
      </div>

      {locError && (
        <p className="mt-1 text-[10px] font-medium text-red-600">{locError}</p>
      )}

      {focused && suggestions.length > 0 && (
        <div className="absolute right-0 left-0 z-50 mt-1 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          {suggestions.map((item) => (
            <button
              key={item.placeId}
              type="button"
              onClick={() => handlePickSuggestion(item)}
              className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition hover:bg-slate-50"
            >
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                {item.subtitle && (
                  <p className="truncate text-[10px] text-slate-500">{item.subtitle}</p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
