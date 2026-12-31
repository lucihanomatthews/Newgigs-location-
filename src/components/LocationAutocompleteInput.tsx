import React, { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';

interface LocationAutocompleteInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  mode: 'area' | 'address';
  ariaLabel?: string;
  className?: string;
}

function formatClientNominatim(item: any, mode: 'area' | 'address'): string | null {
  const addr = item?.address && typeof item.address === 'object' ? item.address : null;
  if (addr) {
    if (mode === 'address') {
      const streetLine = [addr.house_number, addr.road || addr.pedestrian || addr.footway]
        .filter((v) => typeof v === 'string' && v.trim())
        .join(' ')
        .trim();
      const parts = [
        item?.name && item.name !== addr.road ? item.name : '',
        streetLine,
        addr.suburb || addr.neighbourhood || addr.quarter || '',
        addr.city || addr.town || addr.village || addr.municipality || '',
        addr.state || '',
        addr.country || '',
      ]
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
      const unique = Array.from(new Set(parts));
      if (unique.length > 0) return unique.join(', ');
    } else {
      const primary =
        addr.suburb ||
        addr.neighbourhood ||
        addr.quarter ||
        addr.city ||
        addr.town ||
        addr.village ||
        addr.municipality ||
        (typeof item?.name === 'string' ? item.name : '') ||
        addr.county ||
        '';
      const cityPart = addr.city || addr.town || addr.village || addr.municipality || '';
      const parts = [primary, cityPart, addr.state || '', addr.country || '']
        .map((v) => (typeof v === 'string' ? v.trim() : ''))
        .filter(Boolean);
      const unique = Array.from(new Set(parts));
      if (unique.length > 0) return unique.join(', ');
    }
  }
  const fallback = typeof item?.display_name === 'string' ? item.display_name.trim() : '';
  return fallback || null;
}

async function fetchDirectSuggestions(
  query: string,
  mode: 'area' | 'address',
  signal: AbortSignal
): Promise<string[]> {
  const results: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (label: string | null) => {
    const clean = label?.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push(clean);
  };

  if (mode === 'area') {
    const omUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`;
    try {
      const omRes = await fetch(omUrl, { signal });
      if (omRes.ok) {
        const omData = await omRes.json();
        if (Array.isArray(omData?.results)) {
          for (const r of omData.results) {
            const parts = [r?.name, r?.admin1, r?.country]
              .map((v) => (typeof v === 'string' ? v.trim() : ''))
              .filter(Boolean);
            if (parts.length > 0) pushUnique(Array.from(new Set(parts)).join(', '));
          }
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
    }
  }

  if (results.length < 6) {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(query)}&limit=6&addressdetails=1&accept-language=en`;
    try {
      const nomRes = await fetch(nomUrl, { signal });
      if (nomRes.ok) {
        const nomData = await nomRes.json();
        if (Array.isArray(nomData)) {
          for (const item of nomData) {
            pushUnique(formatClientNominatim(item, mode));
          }
        }
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
    }
  }

  return results.slice(0, 6);
}

export function LocationAutocompleteInput({
  value,
  onChange,
  placeholder,
  mode,
  ariaLabel,
  className,
}: LocationAutocompleteInputProps) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const userEditedRef = useRef(false);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!userEditedRef.current) {
      return;
    }

    const query = value.trim();
    if (query.length < 2) {
      setSuggestions([]);
      setLoading(false);
      setSearched(false);
      setOpen(false);
      setActiveIndex(-1);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        let next: string[] = [];
        try {
          const res = await fetch(
            `/api/places-suggest?q=${encodeURIComponent(query)}&mode=${mode}`,
            { signal: controller.signal }
          );
          if (res.ok) {
            const ct = res.headers.get('content-type') || '';
            if (ct.includes('application/json')) {
              const data = await res.json();
              if (Array.isArray(data?.suggestions)) {
                next = data.suggestions.filter(
                  (item: unknown): item is string => typeof item === 'string' && item.trim().length > 0
                );
              }
            }
          }
        } catch (err: any) {
          if (err?.name === 'AbortError') throw err;
        }

        if (next.length === 0 && !controller.signal.aborted) {
          next = await fetchDirectSuggestions(query, mode, controller.signal);
        }

        if (!controller.signal.aborted) {
          setSuggestions(next);
          setSearched(true);
          setOpen(true);
          setActiveIndex(-1);
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setSuggestions([]);
          setSearched(true);
          setOpen(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, mode]);

  const handleSelect = (item: string) => {
    userEditedRef.current = false;
    onChange(item);
    setSuggestions([]);
    setSearched(false);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      handleSelect(suggestions[activeIndex]);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        <input
          type="text"
          value={value}
          onChange={(e) => {
            userEditedRef.current = true;
            onChange(e.target.value);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={ariaLabel || placeholder}
          autoComplete="off"
          className={
            className ||
            'h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-3 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15'
          }
        />
        {loading && (
          <Loader2 className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-slate-400" />
        )}
      </div>

      {open && (suggestions.length > 0 || (searched && !loading && value.trim().length >= 2)) && (
        <ul
          role="listbox"
          className="absolute inset-x-0 top-full z-[60] mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl"
        >
          {suggestions.length > 0 ? (
            suggestions.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <li key={item + idx} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelect(item)}
                    className={`flex w-full items-start gap-2 px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'bg-emerald-50 text-emerald-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="leading-snug">{item}</span>
                  </button>
                </li>
              );
            })
          ) : (
            <li className="px-3 py-2 text-xs text-slate-500">
              No matching places found
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
