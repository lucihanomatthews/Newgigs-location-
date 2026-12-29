import React from 'react';
import { MapPin, X } from 'lucide-react';

export interface LocationFilterState {
  country: string;
  province: string;
  place: string;
}

interface LocationFilterBarProps {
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

export function LocationFilterBar({ location, onChange }: LocationFilterBarProps) {
  const provinces = location.country ? PROVINCES_BY_COUNTRY[location.country] || [] : [];
  const hasFilter = Boolean(location.country || location.province || location.place);

  return (
    <div className="mb-4 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xs backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
          <span className="font-display text-xs font-bold text-slate-900">
            Nearby Location Filter
          </span>
        </div>
        {hasFilter && (
          <button
            type="button"
            onClick={() => onChange({ country: '', province: '', place: '' })}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            <X className="h-3 w-3" />
            <span>Clear location</span>
          </button>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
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
  );
}
