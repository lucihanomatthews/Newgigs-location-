import React, { useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Clock,
  DollarSign,
  Plus,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { useUserProfitBalance, type ProfitEntry } from '../hooks/useUserProfitBalance';
import { useUserCurrency } from '../hooks/useUserCurrency';

interface UserProfitBalanceCardProps {
  userId: string;
  roleContext: 'seeker' | 'service';
  userDisplayName?: string;
}

export function UserProfitBalanceCard({
  userId,
  roleContext,
  userDisplayName,
}: UserProfitBalanceCardProps) {
  const userCurrency = useUserCurrency();
  const {
    totalProfit,
    completedCount,
    inProgressCount,
    averageProfit,
    entries,
    loading,
    addProfitEntry,
  } = useUserProfitBalance(userId, roleContext);

  const [modalOpen, setModalOpen] = useState(false);
  const [addingPayout, setAddingPayout] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newClient, setNewClient] = useState('');
  const [newNote, setNewNote] = useState('');
  const [saving, setSaving] = useState(false);

  const formatMoney = (amount: number) => {
    return `${userCurrency.symbol}${amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const handleSavePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(newAmount.replace(/[^0-9.]/g, ''));
    if (!newTitle.trim() || !Number.isFinite(val) || val <= 0) return;

    setSaving(true);
    try {
      await addProfitEntry({
        title: newTitle.trim(),
        amount: val,
        clientName: newClient.trim() || 'Client',
        note: newNote.trim(),
        type: roleContext === 'seeker' ? 'gig' : 'service',
      });
      setNewTitle('');
      setNewAmount('');
      setNewClient('');
      setNewNote('');
      setAddingPayout(false);
    } catch {
      // Ignored
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-900 via-slate-900 to-slate-950 p-4 text-white shadow-lg sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                <TrendingUp className="h-3.5 w-3.5" />
              </span>
              <p className="text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">
                {roleContext === 'seeker' ? 'Seeker Total Profit Balance' : 'Service Total Profit Balance'}
              </p>
            </div>
            <div className="flex items-baseline gap-2">
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white tabular-nums">
                {loading ? '...' : formatMoney(totalProfit)}
              </h2>
              <span className="text-xs font-medium text-emerald-400">
                {userCurrency.currencyCode}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Total verified earnings &amp; profit from using Casually.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:self-center">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 active:scale-95"
            >
              <Banknote className="h-4 w-4" />
              <span>View Profit Breakdown</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAddingPayout(true);
                setModalOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-slate-100 transition hover:bg-white/20 active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>Log Job Payout</span>
            </button>
          </div>
        </div>

        {/* Quick KPI Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-xs">
          <div>
            <p className="text-[10px] text-slate-400">Completed Jobs</p>
            <p className="text-sm font-bold text-white tabular-nums">
              {completedCount}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400">In Progress / Approved</p>
            <p className="text-sm font-bold text-amber-300 tabular-nums">
              {inProgressCount}
            </p>
          </div>
          <div>
            <p className="text-[10px] text-slate-400">Avg. Payout</p>
            <p className="text-sm font-bold text-emerald-300 tabular-nums">
              {formatMoney(averageProfit)}
            </p>
          </div>
        </div>
      </div>

      {/* Breakdown & History Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profit-modal-title"
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            {/* Modal Header */}
            <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-5 pt-5 pb-4 text-white">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-emerald-300">
                    <TrendingUp className="h-5 w-5" strokeWidth={2.2} />
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold tracking-wider text-emerald-300 uppercase">
                      Financial Summary
                    </p>
                    <h2
                      id="profit-modal-title"
                      className="font-display text-base font-bold text-white leading-snug"
                    >
                      Total Profit Balance: {formatMoney(totalProfit)}
                    </h2>
                    <p className="text-xs text-slate-300">
                      Earnings accumulated from completed gigs &amp; client bookings.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close dialog"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-slate-200 transition hover:bg-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/70 p-4 sm:p-5 text-xs text-slate-700">
              {/* Add Payout Accordion */}
              {addingPayout ? (
                <form
                  onSubmit={handleSavePayout}
                  className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-slate-900 text-xs">
                      Log Completed Job Payout
                    </h3>
                    <button
                      type="button"
                      onClick={() => setAddingPayout(false)}
                      className="text-slate-500 hover:text-slate-800 text-[11px]"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                        Job or GiG Title *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Garden Landscaping, Tile Installation"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                          Amount ({userCurrency.symbol}) *
                        </label>
                        <input
                          type="number"
                          step="any"
                          required
                          placeholder="e.g. 250"
                          value={newAmount}
                          onChange={(e) => setNewAmount(e.target.value)}
                          className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                          Client / Business Name
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Acme Corp"
                          value={newClient}
                          onChange={(e) => setNewClient(e.target.value)}
                          className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                        Optional Note / Feedback
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Direct cash payment upon completion"
                        value={newNote}
                        onChange={(e) => setNewNote(e.target.value)}
                        className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Add to Profit Balance'}
                    </button>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingPayout(true)}
                  className="flex w-full items-center justify-between rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-3 text-emerald-800 transition hover:bg-emerald-50"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <Plus className="h-4 w-4 text-emerald-600" />
                    <span>Record additional completed payout</span>
                  </span>
                  <span className="text-[11px] font-medium text-emerald-700">
                    Add Payout
                  </span>
                </button>
              )}

              {/* Profit Ledger List */}
              <div className="space-y-2">
                <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Payout History &amp; Completed Work ({entries.length})
                </p>
                {entries.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-500">
                    <p className="font-semibold text-slate-800">No completed payouts yet</p>
                    <p className="text-xs text-slate-500 mt-1">
                      When gig owners and clients complete work or review your services, your profit balance automatically increases here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 truncate">
                              {entry.title}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Client: <span className="text-slate-700 font-medium">{entry.clientName}</span> ·{' '}
                            {new Date(entry.date).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </p>
                          {entry.note && (
                            <p className="text-[11px] text-emerald-800 mt-1 italic">
                              {entry.note}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-bold text-emerald-700 text-sm tabular-nums">
                            +{formatMoney(entry.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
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
