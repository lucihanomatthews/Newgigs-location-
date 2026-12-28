import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Car,
  ChefHat,
  Crosshair,
  Dog,
  Hammer,
  Laptop,
  Leaf,
  Loader2,
  MapPin,
  Package,
  Paintbrush,
  PartyPopper,
  Scissors,
  Search,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';

export interface SelectedLocation {
  lat: number;
  lng: number;
  label: string;
  countryCode?: string;
}

interface NominatimSuggestion {
  placeId: string;
  title: string;
  subtitle: string;
  fullLabel: string;
  lat: number;
  lng: number;
  countryCode?: string;
}

export const GIG_TRADES = [
  { id: 'Moving & Lifting', icon: Package },
  { id: 'Cleaning', icon: Sparkles },
  { id: 'Yard & Garden', icon: Leaf },
  { id: 'Delivery & Errands', icon: Car },
  { id: 'Handyman', icon: Hammer },
  { id: 'Plumbing', icon: Wrench },
  { id: 'Electrical', icon: Zap },
  { id: 'Painting', icon: Paintbrush },
  { id: 'Tech Help', icon: Laptop },
  { id: 'Pet Care', icon: Dog },
  { id: 'Tutoring', icon: BookOpen },
  { id: 'Event Help', icon: PartyPopper },
  { id: 'Hair & Beauty', icon: Scissors },
  { id: 'Cooking', icon: ChefHat },
] as const;

interface GigTradeLocationPopupProps {
  initialTrade?: string;
  initialLocation?: SelectedLocation | null;
  lockedLocation?: SelectedLocation | null;
  radiusMiles?: number;
  onChangeRadiusMiles?: (miles: number) => void;
  onComplete: (trade: string, location: SelectedLocation) => void;
  onClose: () => void;
}

const POPUP_MILES_PRESETS = [1, 5, 10, 25, 50] as const;

export function GigTradeLocationPopup({
  initialTrade = '',
  initialLocation = null,
  lockedLocation = null,
  radiusMiles = 10,
  onChangeRadiusMiles,
  onComplete,
  onClose,
}: GigTradeLocationPopupProps) {
  const [step, setStep] = useState<'trade' | 'location'>(
    lockedLocation ? 'trade' : initialTrade ? 'location' : 'trade'
  );
  const [selectedTrade, setSelectedTrade] = useState(initialTrade);

  const [query, setQuery] = useState(initialLocation?.label || '');
  const [suggestions, setSuggestions] = useState<NominatimSuggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [pickedLocation, setPickedLocation] = useState<SelectedLocation | null>(initialLocation);
  const [milesDraft, setMilesDraft] = useState<string>(String(radiusMiles));
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const skipNextSearchRef = useRef(false);

  useEffect(() => {
    setMilesDraft(String(radiusMiles));
  }, [radiusMiles]);

  const applyRadiusMiles = (val: string) => {
    const parsed = parseFloat(val);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setMilesDraft(String(radiusMiles));
      return;
    }
    const clamped = Math.min(500, Math.max(0.5, Math.round(parsed * 10) / 10));
    setMilesDraft(String(clamped));
    onChangeRadiusMiles?.(clamped);
  };

  // Live OpenStreetMap Nominatim autocomplete suggestions when typing location
  useEffect(() => {
    if (step !== 'location') return;
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const clean = query.trim();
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
      setError('');
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&q=${encodeURIComponent(
          clean
        )}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error('Could not load location suggestions.');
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
          setError('Could not load suggestions right now. Try again.');
        }
      } finally {
        setSearching(false);
      }
    }, 320);

    return () => {
      clearTimeout(timer);
    };
  }, [query, step]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handleSelectSuggestion = (item: NominatimSuggestion) => {
    skipNextSearchRef.current = true;
    const chosen: SelectedLocation = {
      lat: item.lat,
      lng: item.lng,
      label: item.fullLabel,
      countryCode: item.countryCode,
    };
    setPickedLocation(chosen);
    setQuery(item.fullLabel);
    setSuggestions([]);
    setError('');
  };

  const autoAttemptedRef = useRef(false);

  const detectCurrentLocation = (silent = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (!silent) setError('Location is not available on this browser.');
      return;
    }
    setLocatingGps(true);
    if (!silent) setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = 'Current location';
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
        setPickedLocation({ lat, lng, label, countryCode });
        setQuery(label);
        setSuggestions([]);
        setLocatingGps(false);
      },
      () => {
        if (!silent) {
          setError('Could not access your GPS location. Please type your location instead.');
        }
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (step === 'location' && !pickedLocation && !autoAttemptedRef.current) {
      autoAttemptedRef.current = true;
      detectCurrentLocation(true);
    }
  }, [step, pickedLocation]);

  const handleUseCurrentLocation = () => {
    detectCurrentLocation(false);
  };

  const handleDone = async () => {
    if (!selectedTrade) {
      setStep('trade');
      return;
    }
    if (pickedLocation) {
      onComplete(selectedTrade, pickedLocation);
      return;
    }
    if (suggestions.length > 0) {
      const first = suggestions[0];
      onComplete(selectedTrade, {
        lat: first.lat,
        lng: first.lng,
        label: first.fullLabel,
        countryCode: first.countryCode,
      });
      return;
    }
    setError('Please pick a location from the suggestions or tap Set location automatically.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={step === 'trade' ? 'Select gig trade' : 'Set your location'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2">
            {step === 'location' && (
              <button
                type="button"
                onClick={() => {
                  setStep('trade');
                  setError('');
                }}
                aria-label="Back to gig trades"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            )}
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                {step === 'trade' ? 'What gig trade?' : 'Set your location'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {step === 'trade'
                  ? 'Pick the type of gig you are interested in'
                  : selectedTrade}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {step === 'trade' ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {GIG_TRADES.map((trade) => {
                  const Icon = trade.icon;
                  const active = selectedTrade === trade.id;
                  return (
                    <button
                      key={trade.id}
                      type="button"
                      onClick={() => {
                        setSelectedTrade(trade.id);
                        setError('');
                        if (lockedLocation) {
                          onComplete(trade.id, lockedLocation);
                        } else {
                          setStep('location');
                        }
                      }}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition ${
                        active
                          ? 'border-black bg-black text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-400 hover:bg-white'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-black'}`}
                      />
                      <span className="truncate text-xs font-semibold">{trade.id}</span>
                    </button>
                  );
                })}
              </div>
              {onChangeRadiusMiles && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800">
                      Nearby Gig Radius (Miles)
                    </span>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5">
                      <input
                        type="number"
                        min={0.5}
                        max={500}
                        step="any"
                        aria-label="Search radius in miles"
                        value={milesDraft}
                        onChange={(e) => setMilesDraft(e.target.value)}
                        onBlur={() => applyRadiusMiles(milesDraft)}
                        className="w-12 bg-transparent text-center text-xs font-bold text-slate-900 outline-none tabular-nums"
                      />
                      <span className="text-[10px] font-semibold text-slate-500">mi</span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    {POPUP_MILES_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => applyRadiusMiles(String(m))}
                        className={`flex-1 rounded-lg py-1 text-[11px] font-semibold transition tabular-nums ${
                          radiusMiles === m
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {m} mi
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {lockedLocation && (
                <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-[11px] font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                  <span className="truncate">Location locked: {lockedLocation.label}</span>
                </p>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPickedLocation(null);
                    if (error) setError('');
                  }}
                  placeholder="Type city, street, or area..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-9 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
                />
                {searching && (
                  <Loader2 className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
                )}
              </div>

              <button
                type="button"
                disabled={locatingGps}
                onClick={handleUseCurrentLocation}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {locatingGps ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Crosshair className="h-3.5 w-3.5 text-black" />
                )}
                {locatingGps ? 'Auto-detecting location...' : 'Set location automatically'}
              </button>

              {/* Autocomplete Suggestions */}
              {suggestions.length > 0 && (
                <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {suggestions.map((item) => (
                    <button
                      key={item.placeId}
                      type="button"
                      onClick={() => handleSelectSuggestion(item)}
                      className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition hover:bg-slate-50"
                    >
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-black" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {item.title}
                        </p>
                        {item.subtitle && (
                          <p className="truncate text-[11px] text-slate-500">{item.subtitle}</p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {pickedLocation && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span className="truncate font-semibold">{pickedLocation.label}</span>
                </div>
              )}

              {onChangeRadiusMiles && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-800">
                      Search Radius (Miles)
                    </span>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5">
                      <input
                        type="number"
                        min={0.5}
                        max={500}
                        step="any"
                        aria-label="Search radius in miles"
                        value={milesDraft}
                        onChange={(e) => setMilesDraft(e.target.value)}
                        onBlur={() => applyRadiusMiles(milesDraft)}
                        className="w-12 bg-transparent text-center text-xs font-bold text-slate-900 outline-none tabular-nums"
                      />
                      <span className="text-[10px] font-semibold text-slate-500">mi</span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-1.5">
                    {POPUP_MILES_PRESETS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => applyRadiusMiles(String(m))}
                        className={`flex-1 rounded-lg py-1 text-[11px] font-semibold transition tabular-nums ${
                          radiusMiles === m
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {m} mi
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={!pickedLocation && suggestions.length === 0}
                onClick={() => {
                  applyRadiusMiles(milesDraft);
                  void handleDone();
                }}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-45"
              >
                <MapPin className="h-3.5 w-3.5" />
                Done · Show map
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
