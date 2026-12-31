import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, MapPin, X } from 'lucide-react';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';

export interface LocationFilterValue {
  country: string;
  province: string;
  location: string;
  area: string;
}

export const EMPTY_LOCATION_FILTER: LocationFilterValue = {
  country: '',
  province: '',
  location: '',
  area: '',
};

const COMMON_COUNTRIES = [
  'South Africa',
  'Botswana',
  'Namibia',
  'Zimbabwe',
  'Lesotho',
  'Eswatini',
  'Mozambique',
  'Zambia',
  'Kenya',
  'Nigeria',
  'Ghana',
  'United Kingdom',
  'United States',
  'Canada',
  'Australia',
  'New Zealand',
  'India',
  'Ireland',
  'Germany',
  'France',
];

const SOUTH_AFRICA_PROVINCES = [
  'Gauteng',
  'Western Cape',
  'KwaZulu-Natal',
  'Eastern Cape',
  'Free State',
  'Limpopo',
  'Mpumalanga',
  'North West',
  'Northern Cape',
];

export function hasLocationFilter(filter?: LocationFilterValue): boolean {
  if (!filter) return false;
  return Boolean(
    filter.country.trim() ||
      filter.province.trim() ||
      filter.location.trim() ||
      filter.area.trim()
  );
}

export function matchesLocationFilter(
  fields: Array<string | undefined>,
  filter?: LocationFilterValue
): boolean {
  if (!filter || !hasLocationFilter(filter)) return true;
  const haystack = fields
    .map((f) => (typeof f === 'string' ? f.trim().toLowerCase() : ''))
    .filter(Boolean)
    .join(' ');

  const checks = [filter.country, filter.province, filter.location, filter.area]
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);

  if (checks.length === 0) return true;
  if (!haystack) return false;

  return checks.every((term) => {
    if (haystack.includes(term)) return true;
    // Allow matching comma-separated autocomplete selections like "Sandton, Johannesburg, Gauteng"
    const parts = term
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p.length >= 2);
    return parts.length > 0 && parts.some((part) => haystack.includes(part));
  });
}

function summarizeLocationFilter(filter: LocationFilterValue): string {
  const active = [filter.area, filter.location, filter.province, filter.country]
    .map((v) => v.trim())
    .filter(Boolean);
  if (active.length === 0) return 'Location';
  const primary = active[0].split(',')[0].trim() || active[0];
  if (active.length === 1) {
    return primary.length > 14 ? `${primary.slice(0, 14)}…` : primary;
  }
  return `${primary.length > 10 ? `${primary.slice(0, 10)}…` : primary} +${active.length - 1}`;
}

interface LocationFilterDropdownProps {
  value: LocationFilterValue;
  onChange: (next: LocationFilterValue) => void;
  resetKey?: string;
}

export function LocationFilterDropdown({
  value,
  onChange,
  resetKey,
}: LocationFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const countryListId = useId();
  const provinceListId = useId();

  useEffect(() => {
    setOpen(false);
  }, [resetKey]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const active = hasLocationFilter(value);
  const summary = summarizeLocationFilter(value);
  const isSouthAfrica =
    !value.country.trim() || value.country.trim().toLowerCase().includes('south africa');
  const provinceOptions = isSouthAfrica ? SOUTH_AFRICA_PROVINCES : [];

  return (
    <div ref={wrapperRef} className="relative flex justify-start">
      <div className="inline-flex max-w-full items-center gap-0.5 rounded-full border border-slate-200/90 bg-white/95 shadow-sm backdrop-blur-md">
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Filter by country, province, location, and area"
          title="Filter location"
          onClick={() => setOpen((prev) => !prev)}
          className={`inline-flex min-h-[30px] max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
            active ? 'text-emerald-700' : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <MapPin className="h-3 w-3 shrink-0" strokeWidth={2.2} />
          <span className="max-w-[9rem] truncate leading-tight">{summary}</span>
          <ChevronDown
            className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
        {active && (
          <button
            type="button"
            onClick={() => {
              onChange(EMPTY_LOCATION_FILTER);
              setOpen(false);
            }}
            aria-label="Clear location filter"
            title="Clear location filter"
            className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Filter by country, province, location, and area"
          className="fixed inset-x-3 top-[6.75rem] z-50 mx-auto max-w-[20rem] rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:left-0 sm:mx-0 sm:mt-1.5 sm:w-[19.5rem]"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-emerald-700" strokeWidth={2.2} />
              <span className="font-display text-xs font-bold text-slate-900">
                Filter location
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close location filter"
              className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Country
              </label>
              <input
                type="text"
                list={countryListId}
                value={value.country}
                onChange={(e) => onChange({ ...value, country: e.target.value })}
                placeholder="e.g. South Africa"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
              <datalist id={countryListId}>
                {COMMON_COUNTRIES.map((country) => (
                  <option key={country} value={country} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Province / State
              </label>
              <input
                type="text"
                list={provinceListId}
                value={value.province}
                onChange={(e) => onChange({ ...value, province: e.target.value })}
                placeholder={isSouthAfrica ? 'e.g. Gauteng, Western Cape' : 'Province or state'}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
              {provinceOptions.length > 0 && (
                <datalist id={provinceListId}>
                  {provinceOptions.map((prov) => (
                    <option key={prov} value={prov} />
                  ))}
                </datalist>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Location / City
              </label>
              <LocationAutocompleteInput
                mode="area"
                ariaLabel="Filter by location or city"
                value={value.location}
                onChange={(val) => onChange({ ...value, location: val })}
                placeholder="e.g. Johannesburg, Cape Town"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Area / Suburb
              </label>
              <LocationAutocompleteInput
                mode="area"
                ariaLabel="Filter by area or suburb"
                value={value.area}
                onChange={(val) => onChange({ ...value, area: val })}
                placeholder="e.g. Sandton, Mitchells Plain"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              disabled={!active}
              onClick={() => onChange(EMPTY_LOCATION_FILTER)}
              className="inline-flex min-h-[34px] items-center rounded-lg px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-40"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex min-h-[34px] items-center rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
