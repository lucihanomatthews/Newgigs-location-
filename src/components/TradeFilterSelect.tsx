import React from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { WORK_TRADE_GROUPS } from '../data/workTrades';

interface TradeFilterSelectProps {
  value: string;
  onChange: (nextTrade: string) => void;
  ariaLabel: string;
}

export function TradeFilterSelect({
  value,
  onChange,
  ariaLabel,
}: TradeFilterSelectProps) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="relative flex items-center">
        <SlidersHorizontal
          aria-hidden="true"
          className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-600"
        />
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={ariaLabel}
          className="h-10 max-w-[180px] cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white/95 pr-8 pl-8 text-xs font-semibold text-slate-900 shadow-xs outline-none transition hover:border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 sm:max-w-[210px]"
        >
          <option value="">All trades</option>
          {WORK_TRADE_GROUPS.map((group) => (
            <optgroup key={group.category} label={group.category}>
              {group.trades.map((trade) => (
                <option key={trade} value={trade}>
                  {trade}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 text-[10px] text-slate-500"
        >
          ▾
        </span>
      </div>

      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={`Clear ${ariaLabel.toLowerCase()}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-600 shadow-xs transition hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
