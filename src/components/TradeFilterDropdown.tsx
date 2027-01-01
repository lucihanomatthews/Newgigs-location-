import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, SlidersHorizontal, X } from 'lucide-react';
import { CASUAL_GIG_TYPES } from '../data/casualGigTypes';

interface TradeFilterDropdownProps {
  value: string;
  onChange: (value: string) => void;
  resetKey?: string;
  trades?: string[];
  allLabel?: string;
  buttonLabel?: string;
  ariaLabel?: string;
}

export function TradeFilterDropdown({
  value,
  onChange,
  resetKey,
  trades = CASUAL_GIG_TYPES,
  allLabel = 'All trades',
  buttonLabel = 'Trades',
  ariaLabel = 'Work trades',
}: TradeFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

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

  const hasFilter = value !== 'All';

  return (
    <div ref={wrapperRef} className="relative flex justify-start">
      <div className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200/90 bg-white/95 shadow-sm backdrop-blur-md">
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((prev) => !prev)}
          className={`inline-flex min-h-[28px] max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition ${
            hasFilter ? 'text-emerald-700' : 'text-slate-700 hover:text-slate-900'
          }`}
        >
          <SlidersHorizontal className="h-2.5 w-2.5 shrink-0" strokeWidth={2.2} />
          <span className="truncate text-left leading-tight">
            {hasFilter ? value : buttonLabel}
          </span>
          <ChevronDown
            className={`h-3 w-3 shrink-0 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
        {hasFilter && (
          <button
            type="button"
            onClick={() => {
              onChange('All');
              setOpen(false);
            }}
            aria-label="Clear trade filter"
            title="Clear filter"
            className="mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute top-full left-0 z-50 mt-1.5 max-h-[55dvh] w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto overflow-x-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
        >
          <button
            type="button"
            role="option"
            aria-selected={!hasFilter}
            onClick={() => {
              onChange('All');
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition ${
              !hasFilter
                ? 'bg-emerald-50 font-semibold text-emerald-800'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="min-w-0 break-words">{allLabel}</span>
            {!hasFilter && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
          </button>

          <div className="my-1 border-t border-slate-100" />

          {trades.map((trade) => {
            const active = value === trade;
            return (
              <button
                key={trade}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(trade);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                  active
                    ? 'bg-emerald-50 font-semibold text-emerald-800'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="min-w-0 break-words leading-snug">{trade}</span>
                {active && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
