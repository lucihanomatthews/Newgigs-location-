import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MapPin, X } from 'lucide-react';

interface NominatimAddress {
  suburb?: string;
  neighbourhood?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  county?: string;
  state?: string;
  region?: string;
  country?: string;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  name?: string;
  address?: NominatimAddress;
}

const queryCache = new Map<string, string[]>();

function formatPlaceLabel(item: NominatimResult): string {
  const a = item.address;
  if (!a) {
    return item.display_name
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');
  }

  const locality =
    a.neighbourhood ||
    a.suburb ||
    a.city ||
    a.town ||
    a.village ||
    a.municipality ||
    item.name;
  const city = a.city || a.town || a.village || a.county;
  const state = a.state || a.region;
  const country = a.country;

  const parts: string[] = [];
  const push = (val?: string) => {
    const clean = val?.trim();
    if (clean && !parts.some((p) => p.toLowerCase() === clean.toLowerCase())) {
      parts.push(clean);
    }
  };

  push(locality);
  if (locality !== city) push(city);
  push(state);
  push(country);

  if (parts.length === 0) {
    return item.display_name
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(', ');
  }
  return parts.slice(0, 3).join(', ');
}

export function LocationAutocomplete({
  value,
  onChange,
  placeholder = 'City, town, or neighborhood',
  knownLocations = [],
  inputClassName = '',
  containerClassName = '',
  ariaLabel = 'Location',
  required = false,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  knownLocations?: string[];
  inputClassName?: string;
  containerClassName?: string;
  ariaLabel?: string;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [remoteSuggestions, setRemoteSuggestions] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Instant suggestions from existing Supabase listing/service locations
  const localMatches = useMemo(() => {
    const q = value.trim().toLowerCase();
    const unique = Array.from(
      new Set(knownLocations.map((l) => l.trim()).filter((l) => l && !/^local (pickup|service area)$/i.test(l)))
    );
    if (!q) return unique.slice(0, 5);
    return unique.filter((l) => l.toLowerCase().includes(q)).slice(0, 5);
  }, [knownLocations, value]);

  // Debounced live place lookup via OpenStreetMap Nominatim
  useEffect(() => {
    const q = value.trim();
    if (!focused || q.length < 2) {
      setRemoteSuggestions([]);
      setLoading(false);
      return;
    }

    const cacheKey = q.toLowerCase();
    if (queryCache.has(cacheKey)) {
      setRemoteSuggestions(queryCache.get(cacheKey) || []);
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const lang = typeof navigator !== 'undefined' ? navigator.language || 'en' : 'en';
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=${encodeURIComponent(
          lang
        )}&q=${encodeURIComponent(q)}`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) throw new Error('Lookup failed');
        const data = (await res.json()) as NominatimResult[];
        const labels: string[] = [];
        for (const item of Array.isArray(data) ? data : []) {
          const label = formatPlaceLabel(item);
          if (label && !labels.some((x) => x.toLowerCase() === label.toLowerCase())) {
            labels.push(label);
          }
        }
        queryCache.set(cacheKey, labels);
        if (!controller.signal.aborted) {
          setRemoteSuggestions(labels);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setRemoteSuggestions([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, focused]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const suggestions = useMemo(() => {
    const merged: string[] = [];
    const add = (label: string) => {
      if (!merged.some((m) => m.toLowerCase() === label.toLowerCase())) {
        merged.push(label);
      }
    };
    localMatches.forEach(add);
    remoteSuggestions.forEach(add);
    return merged.slice(0, 7);
  }, [localMatches, remoteSuggestions]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [suggestions.length, value]);

  const selectSuggestion = (label: string) => {
    onChange(label);
    setOpen(false);
    setFocused(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (suggestions.length ? (prev + 1) % suggestions.length : -1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        suggestions.length ? (prev <= 0 ? suggestions.length - 1 : prev - 1) : -1
      );
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      selectSuggestion(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const showDropdown =
    open &&
    (loading || suggestions.length > 0 || (value.trim().length >= 2 && !loading));

  return (
    <div ref={containerRef} className={`relative ${containerClassName}`}>
      <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
      <input
        type="text"
        value={value}
        required={required}
        autoComplete="off"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showDropdown}
        role="combobox"
        onFocus={() => {
          setFocused(true);
          setOpen(true);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`w-full rounded-lg border border-[#ced0d4] bg-white py-2 pr-8 pl-9 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:border-[#1877f2] ${inputClassName}`}
      />

      {loading ? (
        <Loader2 className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#1877f2]" />
      ) : value ? (
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onChange('');
            setRemoteSuggestions([]);
            setOpen(false);
          }}
          aria-label="Clear location"
          className="absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-[#65676b] hover:bg-[#e4e6eb] hover:text-[#1c1e21]"
        >
          <X className="h-3 w-3" />
        </button>
      ) : null}

      {showDropdown && (
        <ul
          role="listbox"
          className="absolute right-0 left-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-[#e4e6eb] bg-white py-1 shadow-lg"
        >
          {suggestions.map((item, idx) => (
            <li key={item} role="option" aria-selected={idx === activeIndex}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectSuggestion(item);
                }}
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition ${
                  idx === activeIndex
                    ? 'bg-[#e7f3ff] font-semibold text-[#1877f2]'
                    : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                }`}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#65676b]" />
                <span className="truncate">{item}</span>
              </button>
            </li>
          ))}

          {loading && suggestions.length === 0 && (
            <li className="flex items-center gap-2 px-3 py-2.5 text-xs text-[#65676b]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1877f2]" />
              Finding locations...
            </li>
          )}

          {!loading && suggestions.length === 0 && value.trim().length >= 2 && (
            <li className="px-3 py-2.5 text-xs text-[#65676b]">
              No matching places found — you can keep &ldquo;{value.trim()}&rdquo;.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
