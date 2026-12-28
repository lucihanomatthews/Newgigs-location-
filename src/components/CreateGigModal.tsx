import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Loader2, MapPin, Plus, Search, X } from 'lucide-react';
import { GIG_TRADES, type SelectedLocation } from './GigTradeLocationPopup';
import type { UserCurrencyInfo } from '../lib/currency';

export interface NewGigPayload {
  title: string;
  category: string;
  price: string;
  description: string;
  location: SelectedLocation | null;
}

interface NominatimItem {
  placeId: string;
  title: string;
  subtitle: string;
  fullLabel: string;
  lat: number;
  lng: number;
  countryCode?: string;
}

export interface EditableGigData {
  id: string;
  title: string;
  category: string;
  price: string;
  description: string;
  location: SelectedLocation | null;
}

interface CreateGigModalProps {
  currency: UserCurrencyInfo;
  defaultTrade?: string;
  defaultLocation?: SelectedLocation | null;
  initialGig?: EditableGigData | null;
  onCreate: (payload: NewGigPayload) => Promise<void>;
  onClose: () => void;
}

export function CreateGigModal({
  currency,
  defaultTrade = '',
  defaultLocation = null,
  initialGig = null,
  onCreate,
  onClose,
}: CreateGigModalProps) {
  const isEditing = Boolean(initialGig);
  const [title, setTitle] = useState(initialGig?.title || '');
  const [category, setCategory] = useState(
    initialGig?.category || defaultTrade || GIG_TRADES[0].id
  );
  const [price, setPrice] = useState(initialGig?.price || '');
  const [description, setDescription] = useState(initialGig?.description || '');

  const startLoc = initialGig ? initialGig.location : defaultLocation;
  const [locQuery, setLocQuery] = useState(startLoc?.label || '');
  const [pickedLocation, setPickedLocation] = useState<SelectedLocation | null>(startLoc);
  const [suggestions, setSuggestions] = useState<NominatimItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const skipNextSearchRef = useRef(Boolean(startLoc?.label));

  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const clean = locQuery.trim();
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
        const mapped: NominatimItem[] = data
          .map((item: any, idx: number): NominatimItem | null => {
            const lat = Number(item?.lat);
            const lng = Number(item?.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const display = typeof item?.display_name === 'string' ? item.display_name : '';
            const parts = display
              .split(',')
              .map((s: string) => s.trim())
              .filter(Boolean);
            const itemTitle =
              (typeof item?.name === 'string' && item.name.trim()) || parts[0] || clean;
            const subtitle = parts.slice(1, 4).join(', ');
            const countryCode =
              typeof item?.address?.country_code === 'string'
                ? item.address.country_code.trim().toUpperCase()
                : undefined;
            return {
              placeId: String(item?.place_id || `${lat}_${lng}_${idx}`),
              title: itemTitle,
              subtitle,
              fullLabel: parts.slice(0, 3).join(', ') || display || clean,
              lat,
              lng,
              countryCode,
            };
          })
          .filter((x: NominatimItem | null): x is NominatimItem => x !== null);
        setSuggestions(mapped);
      } catch {}
      finally {
        setSearching(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [locQuery]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const handleAutoLocate = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setError('Location is unavailable on this browser.');
      return;
    }
    setLocating(true);
    setError('');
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
        setLocQuery(label);
        setSuggestions([]);
        setLocating(false);
      },
      () => {
        setError('Could not detect your location automatically.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a gig title.');
      return;
    }
    const cleanLoc = locQuery.trim();
    const finalLocation: SelectedLocation | null =
      pickedLocation ||
      (suggestions.length > 0
        ? {
            lat: suggestions[0].lat,
            lng: suggestions[0].lng,
            label: suggestions[0].fullLabel,
            countryCode: suggestions[0].countryCode,
          }
        : cleanLoc
          ? { lat: 0, lng: 0, label: cleanLoc }
          : null);

    setSubmitting(true);
    setError('');
    try {
      await onCreate({
        title: cleanTitle,
        category,
        price: price.trim(),
        description: description.trim(),
        location: finalLocation,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not post gig. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create a gig post"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-[400px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black text-white">
              <Plus className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                {isEditing ? 'Edit gig post' : 'Create a gig post'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {isEditing ? 'Update gig details or location' : 'Other users can view and apply'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 space-y-3 overflow-y-auto p-4">
          <div>
            <label htmlFor="gig-title" className="mb-1 block text-[11px] font-semibold text-slate-700">
              Gig title
            </label>
            <input
              id="gig-title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Help move a sofa this afternoon"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="gig-category" className="mb-1 block text-[11px] font-semibold text-slate-700">
                Trade / category
              </label>
              <select
                id="gig-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
              >
                {GIG_TRADES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="gig-price" className="mb-1 block text-[11px] font-semibold text-slate-700">
                Pay / budget ({currency.code})
              </label>
              <input
                id="gig-price"
                type="text"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder={`e.g. ${currency.symbol}40`}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
              />
            </div>
          </div>

          <div>
            <label htmlFor="gig-desc" className="mb-1 block text-[11px] font-semibold text-slate-700">
              Details
            </label>
            <textarea
              id="gig-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what needs to be done..."
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="gig-location" className="text-[11px] font-semibold text-slate-700">
                Location
              </label>
              <button
                type="button"
                onClick={handleAutoLocate}
                disabled={locating}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-black hover:underline disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Crosshair className="h-3 w-3" />
                )}
                {locating ? 'Locating...' : 'Set automatically'}
              </button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="gig-location"
                type="text"
                value={locQuery}
                onChange={(e) => {
                  setLocQuery(e.target.value);
                  setPickedLocation(null);
                }}
                placeholder="Type area or street..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-9 text-xs text-slate-900 outline-none transition focus:border-black focus:bg-white focus:ring-2 focus:ring-black/10"
              />
              {searching && (
                <Loader2 className="absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
              )}
            </div>

            {suggestions.length > 0 && (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {suggestions.map((item) => (
                  <button
                    key={item.placeId}
                    type="button"
                    onClick={() => {
                      skipNextSearchRef.current = true;
                      setPickedLocation({
                        lat: item.lat,
                        lng: item.lng,
                        label: item.fullLabel,
                        countryCode: item.countryCode,
                      });
                      setLocQuery(item.fullLabel);
                      setSuggestions([]);
                    }}
                    className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-slate-50"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-black" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                      {item.subtitle && (
                        <p className="truncate text-[11px] text-slate-500">{item.subtitle}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-black text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            {isEditing ? 'Save changes' : 'Post gig'}
          </button>
        </form>
      </div>
    </div>
  );
}
