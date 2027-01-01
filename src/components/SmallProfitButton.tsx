import React, { useState } from 'react';
import { Banknote, TrendingUp, X } from 'lucide-react';
import { useUserProfitBalance } from '../hooks/useUserProfitBalance';
import { useUserCurrency } from '../hooks/useUserCurrency';
import { UserProfitBalanceCard } from './UserProfitBalanceCard';

interface SmallProfitButtonProps {
  userId: string;
  roleContext: 'seeker' | 'service';
}

export function SmallProfitButton({ userId, roleContext }: SmallProfitButtonProps) {
  const userCurrency = useUserCurrency();
  const { totalProfit, loading } = useUserProfitBalance(userId, roleContext);
  const [modalOpen, setModalOpen] = useState(false);

  const formatMoney = (amount: number) => {
    return `${userCurrency.symbol}${amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        aria-label="View Profit Breakdown"
        title="View Total Profit Balance & Breakdown"
        className="inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border border-emerald-300/90 bg-emerald-50 px-2.5 text-xs font-bold text-emerald-800 shadow-2xs backdrop-blur-md transition hover:bg-emerald-100 hover:border-emerald-400 active:scale-95"
      >
        <Banknote className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
        <span className="tabular-nums tracking-tight">
          {loading ? '...' : formatMoney(totalProfit)}
        </span>
      </button>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {/* Embedded UserProfitBalanceCard modal content or wrapper */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="absolute top-4 right-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/20 text-white hover:bg-black/40"
              >
                <X className="h-4 w-4" />
              </button>
              <UserProfitBalanceCard
                userId={userId}
                roleContext={roleContext}
              />
            </div>
            <div className="border-t border-slate-200 bg-white px-5 py-3 flex justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
