import React, { useEffect, useRef, useState } from 'react';
import { MapPin, X } from 'lucide-react';

export interface LocationFilterState {
  country: string;
  province: string;
  place: string;
}

interface SearchLocationFilterProps {
  location: LocationFilterState;
  onChange: (next: LocationFilterState) => void;
}

const COUNTRIES = ['South Africa', 'United States', 'United Kingdom', 'Canada', 'Australia'];
const PROVINCES_BY_COUNTRY: Record<string, string[]> = {
  'South Africa': [
    'Gauteng',
    'Western Cape',
    'KwaZulu-Natal',
    'Eastern Cape',
    'Free State',
    'Mpumalanga',
    'Limpopo',
    'North West',
    'Northern Cape',
  ],
  'United States': ['California', 'New York', 'Texas', 'Florida', 'Illinois', 'Washington'],
  'United Kingdom': ['England', 'Scotland', 'Wales', 'Northern Ireland'],
  'Canada': ['Ontario', 'Quebec', 'British Columbia', 'Alberta'],
  'Australia': ['New South Wales', 'Victoria', 'Queensland', 'Western Australia'],
};

export function SearchLocationFilter({ location, onChange }: SearchLocationFilterProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const provinces = location.country ? PROVINCES_BY_COUNTRY[location.country] || [] : [];
  const hasFilter = Boolean(location.country || location.province || location.place);

  return (
    <div ref={containerRef} className="absolute top-1/2 right-12 -translate-y-1/2">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={hasFilter ? 'Nearby location filter (active)' : 'Nearby location filter'}
        aria-expanded={open}
        className={`flex h-8 w-8 items-center justify-center rounded-full transition ${
          hasFilter || open
            ? 'bg-black text-white shadow-sm'
            : 'text-slate-700 hover:bg-slate-100'
        }`}
      >
        <MapPin className="h-4 w-4" strokeWidth={2.2} />
        {hasFilter && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white"
          />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Nearby location filter"
          className="absolute right-0 top-full z-40 mt-2.5 w-[min(320px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-slate-200 bg-white/98 p-4 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-emerald-700" />
              <h3 className="font-display text-xs font-bold text-slate-900">
                Nearby Location Filter
              </h3>
            </div>
            {hasFilter && (
              <button
                type="button"
                onClick={() => onChange({ country: '', province: '', place: '' })}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                <X className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="mt-3 space-y-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">Country</label>
              <select
                value={location.country}
                onChange={(e) =>
                  onChange({
                    country: e.target.value,
                    province: '',
                    place: '',
                  })
                }
                aria-label="Filter by country"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              >
                <option value="">All countries</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Province / State
              </label>
              <select
                value={location.province}
                disabled={!location.country}
                onChange={(e) =>
                  onChange({
                    ...location,
                    province: e.target.value,
                    place: '',
                  })
                }
                aria-label="Filter by province or state"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-50"
              >
                <option value="">All provinces / states</option>
                {provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                Place / Suburb / City
              </label>
              <input
                type="text"
                value={location.place}
                onChange={(e) => onChange({ ...location, place: e.target.value })}
                placeholder="Enter city, suburb, or place..."
                aria-label="Filter by place, city, or suburb"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
