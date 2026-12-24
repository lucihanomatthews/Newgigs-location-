import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Building2,
  ImagePlus,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { LocationAutocomplete } from './LocationAutocomplete';
import {
  WORK_TRADES,
  getWorkTradeGradient,
  getWorkTradeIcon,
  type CompanyService,
} from '../lib/workTrades';
import { formatServiceRate, type CurrencyInfo } from '../lib/currency';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return 'Recently added';
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return 'Recently added';
  const diffMin = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(time).toLocaleDateString();
}

export function ServiceThumbnail({
  src,
  alt,
  trade,
  companyName,
  className = '',
}: {
  src?: string;
  alt: string;
  trade?: string;
  companyName?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const Icon = getWorkTradeIcon(trade);
  const gradient = getWorkTradeGradient(trade);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br px-3 text-center ${gradient.bg} ${gradient.text} ${className}`}
      >
        <Icon className="h-9 w-9 stroke-[1.6]" />
        <span className="max-w-full truncate text-xs font-semibold">
          {companyName || trade || 'Service'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

export function ServicesView({
  services,
  allServices,
  loading,
  error,
  tradeQuery,
  onTradeQueryChange,
  selectedTrade,
  onSelectTrade,
  availableTrades,
  savedIds,
  onToggleSave,
  onSelectService,
  onOpenAddService,
  onRefresh,
  onClearFilters,
  hasActiveFilters,
  currency,
}: {
  services: CompanyService[];
  allServices: CompanyService[];
  loading: boolean;
  error: string;
  tradeQuery: string;
  onTradeQueryChange: (val: string) => void;
  selectedTrade: string;
  onSelectTrade: (trade: string) => void;
  availableTrades: Array<{ id: string; label: string; count: number }>;
  savedIds: string[];
  onToggleSave: (service: CompanyService) => void;
  onSelectService: (service: CompanyService) => void;
  onOpenAddService: () => void;
  onRefresh: () => void;
  onClearFilters: () => void;
  hasActiveFilters: boolean;
  currency: CurrencyInfo;
}) {
  const companyCount = useMemo(() => {
    const names = new Set(services.map((s) => s.companyName.trim().toLowerCase()));
    return names.size;
  }, [services]);

  return (
    <section className="space-y-5">
      {/* Pinned Work Trade Search & Filter Header */}
      <div className="lg:sticky lg:top-14 lg:z-20 -mx-4 border-b border-[#e4e6eb] bg-white px-4 py-3.5 shadow-xs sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-xl lg:border lg:px-6 lg:py-4">
        <div className="hidden flex-wrap items-center justify-between gap-3 lg:flex">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold tracking-tight text-[#1c1e21]">
              Search services by work trade
            </h1>
            <p className="mt-0.5 text-xs text-[#65676b]">
              Find companies by trade, skill, or specialty and browse every service in thumbnail view.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh services"
              aria-label="Refresh services"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onOpenAddService}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#1877f2] px-4 text-sm font-semibold text-white transition hover:bg-[#166fe5] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Add company service
            </button>
          </div>
        </div>

        {/* Prominent Trade Search Input (desktop; mobile uses the pinned top search bar) */}
        <div className="mt-3 hidden flex-col gap-3 sm:flex-row sm:items-center lg:flex">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
            <input
              type="search"
              value={tradeQuery}
              onChange={(e) => onTradeQueryChange(e.target.value)}
              placeholder="Search work trade, company, or skill (e.g. Plumbing, Electrical, Roofing, Auto Repair)"
              className="w-full rounded-full border border-[#ced0d4] bg-[#f0f2f5] py-2.5 pr-10 pl-11 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:border-[#1877f2] focus:bg-white focus:ring-2 focus:ring-[#1877f2]/20"
            />
            {tradeQuery && (
              <button
                type="button"
                onClick={() => onTradeQueryChange('')}
                aria-label="Clear trade search"
                className="absolute top-1/2 right-3 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#d8dadf] text-[#1c1e21] hover:bg-[#c6c9cf]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>
        </div>

        {/* Interactive Work Trade Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 lg:mt-3">
          <button
            type="button"
            onClick={() => onSelectTrade('all')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              selectedTrade === 'all'
                ? 'bg-[#1877f2] text-white'
                : 'bg-[#f0f2f5] text-[#1c1e21] hover:bg-[#e4e6eb]'
            }`}
          >
            All trades
            <span className={`tabular-nums ${selectedTrade === 'all' ? 'text-white/80' : 'text-[#65676b]'}`}>
              {allServices.length}
            </span>
          </button>

          {availableTrades.map((trade) => {
            const active = selectedTrade === trade.id;
            const Icon = getWorkTradeIcon(trade.id);
            return (
              <button
                key={trade.id}
                type="button"
                onClick={() => onSelectTrade(active ? 'all' : trade.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1877f2] text-white'
                    : 'bg-[#f0f2f5] text-[#1c1e21] hover:bg-[#e4e6eb]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {trade.label}
                {trade.count > 0 && (
                  <span className={`tabular-nums ${active ? 'text-white/80' : 'text-[#65676b]'}`}>
                    {trade.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="font-semibold underline hover:text-red-900"
          >
            Retry
          </button>
        </div>
      )}

      {/* Results Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <h2 className="font-display text-lg font-bold text-[#1c1e21]">
            {selectedTrade === 'all'
              ? tradeQuery.trim()
                ? `Results for "${tradeQuery.trim()}"`
                : 'All company services'
              : selectedTrade}
          </h2>
          <span className="text-sm text-[#65676b] tabular-nums">
            · {services.length} {services.length === 1 ? 'service' : 'services'}
            {services.length > 0 && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                {companyCount} {companyCount === 1 ? 'company' : 'companies'}
              </>
            )}
          </span>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="text-sm font-semibold text-[#1877f2] hover:underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Company Services Thumbnail Grid */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-lg bg-white">
              <div className="aspect-[4/3] w-full animate-pulse bg-[#e4e6eb]" />
              <div className="space-y-2 p-3">
                <div className="h-4 w-20 animate-pulse rounded bg-[#e4e6eb]" />
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#e4e6eb]" />
                <div className="h-3 w-3/5 animate-pulse rounded bg-[#e4e6eb]" />
              </div>
            </div>
          ))}
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-xl bg-white p-10 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f3ff] text-[#1877f2]">
            <Building2 className="h-6 w-6" />
          </div>
          <h3 className="font-display text-lg font-bold text-[#1c1e21]">
            {allServices.length === 0
              ? 'No company services listed yet'
              : 'No matching company services found'}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#65676b]">
            {allServices.length === 0
              ? 'Add the first company service with its work trade and thumbnail photo so customers can discover it here.'
              : 'Try searching a different work trade keyword, clearing your filters, or adding a company under this trade.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
              >
                Show all services
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddService}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
            >
              <Plus className="h-4 w-4" />
              Add company service
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {services.map((svc) => {
            const isSaved = savedIds.includes(`${svc.source}:${svc.id}`);
            return (
              <article
                key={`${svc.source}:${svc.id}`}
                className="group relative flex flex-col overflow-hidden rounded-lg bg-white transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => onSelectService(svc)}
                  className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#e4e6eb]">
                    <ServiceThumbnail
                      src={svc.images[0]}
                      alt={`${svc.companyName} — ${svc.title}`}
                      trade={svc.trade}
                      companyName={svc.companyName}
                      className="transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    {!svc.available && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                        <span className="text-xs font-bold tracking-wide text-white">
                          Currently unavailable
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-0.5 p-3">
                    <p className="font-display text-[17px] font-bold leading-tight text-[#1c1e21] tabular-nums">
                      {formatServiceRate(svc.rateAmount, svc.rateUnit, svc.rateDisplay, currency)}
                    </p>
                    <h3 className="truncate text-[14px] font-semibold text-[#1c1e21]">
                      {svc.title}
                    </h3>
                    <p className="flex items-center gap-1 truncate text-[12px] font-medium text-[#1c1e21]/80">
                      <Building2 className="h-3 w-3 shrink-0 text-[#65676b]" />
                      <span className="truncate">{svc.companyName}</span>
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-[#65676b]">
                      {svc.trade}
                      <span className="mx-1" aria-hidden="true">·</span>
                      {svc.location}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSave(svc);
                  }}
                  aria-label={isSaved ? 'Remove from saved' : 'Save service'}
                  className={`absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full shadow-sm transition ${
                    isSaved
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-white/95 text-[#1c1e21] hover:bg-white'
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function ServiceDetailModal({
  service,
  isSaved,
  isOwner,
  currency,
  onClose,
  onToggleSave,
  onEdit,
  onToggleAvailability,
  onDelete,
  onSendHireRequest,
  sendingRequest,
}: {
  service: CompanyService;
  isSaved: boolean;
  isOwner: boolean;
  currency: CurrencyInfo;
  onClose: () => void;
  onToggleSave: () => void;
  onEdit: () => void;
  onToggleAvailability: () => void;
  onDelete: () => void;
  onSendHireRequest: (message: string) => Promise<void>;
  sendingRequest: boolean;
}) {
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    setActiveImageIdx(0);
    setMessage('');
  }, [service.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSendHireRequest(message);
    setMessage('');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="relative grid max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl md:grid-cols-[1.15fr_1fr]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close service details"
          className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Service Thumbnail + Optional Gallery */}
        <div className="flex flex-col bg-[#1c1e21]">
          <div className="relative flex min-h-[260px] flex-1 items-center justify-center overflow-hidden md:min-h-[420px]">
            <ServiceThumbnail
              src={service.images[activeImageIdx]}
              alt={`${service.companyName} — ${service.title}`}
              trade={service.trade}
              companyName={service.companyName}
            />
          </div>
          {service.images.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto bg-black/40 p-2.5">
              {service.images.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setActiveImageIdx(idx)}
                  className={`h-14 w-16 shrink-0 overflow-hidden rounded-md border-2 transition ${
                    idx === activeImageIdx ? 'border-[#1877f2]' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <img
                    src={imgUrl}
                    alt={`${service.title} preview ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Company Details & Request Form */}
        <div className="flex max-h-[90vh] flex-col overflow-y-auto p-6">
          <div className="pr-8">
            <p className="text-xs font-semibold text-[#1877f2]">{service.trade}</p>
            <h2 className="mt-0.5 font-display text-2xl font-bold text-[#1c1e21]">
              {service.title}
            </h2>
            <p className="mt-1 font-display text-xl font-bold text-[#1c1e21] tabular-nums">
              {formatServiceRate(service.rateAmount, service.rateUnit, service.rateDisplay, currency)}
            </p>
            <p className="mt-1.5 text-xs text-[#65676b]">
              {service.location}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {service.available ? 'Available for work' : 'Unavailable'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {formatRelativeDate(service.createdAt)}
            </p>
          </div>

          <div className="my-5 flex items-center gap-3 border-y border-[#e4e6eb] py-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e7f3ff] text-sm font-bold text-[#1877f2]">
              {service.companyName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#1c1e21]">
                {service.companyName}
              </p>
              <p className="text-xs text-[#65676b]">{service.trade} provider</p>
            </div>
            <button
              type="button"
              onClick={onToggleSave}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                isSaved
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'bg-[#e4e6eb] text-[#1c1e21] hover:bg-[#d8dadf]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
              {isSaved ? 'Saved' : 'Save'}
            </button>
          </div>

          {(service.phone || service.email || service.contact) && (
            <div className="mb-4 space-y-1.5 text-sm text-[#1c1e21]">
              {service.phone && (
                <p className="flex items-center gap-2 text-[#65676b]">
                  <Phone className="h-4 w-4 shrink-0" />
                  <span className="text-[#1c1e21] tabular-nums">{service.phone}</span>
                </p>
              )}
              {(service.email || service.contact) && (
                <p className="flex items-center gap-2 text-[#65676b]">
                  <Mail className="h-4 w-4 shrink-0" />
                  <span className="truncate text-[#1c1e21]">{service.email || service.contact}</span>
                </p>
              )}
            </div>
          )}

          {service.description && (
            <div className="mb-5">
              <h3 className="mb-1.5 text-sm font-semibold text-[#1c1e21]">Service details</h3>
              <p className="whitespace-pre-line text-sm leading-relaxed text-[#1c1e21]">
                {service.description}
              </p>
            </div>
          )}

          <div className="mt-auto space-y-3 pt-2">
            {isOwner ? (
              <div className="space-y-2">
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={onEdit}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit service
                  </button>
                  <button
                    type="button"
                    onClick={onDelete}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onToggleAvailability}
                  className="w-full rounded-lg bg-[#e7f3ff] px-4 py-2 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
                >
                  {service.available ? 'Mark unavailable' : 'Mark available'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-2.5">
                <label className="block text-sm font-semibold text-[#1c1e21]">
                  Request a quote from {service.companyName}
                </label>
                <textarea
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe the job, preferred date, and location."
                  className="w-full rounded-lg border border-[#ced0d4] bg-[#f0f2f5] p-3 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={sendingRequest || !service.available}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
                >
                  {sendingRequest && <Loader2 className="h-4 w-4 animate-spin" />}
                  {service.available ? 'Send service request' : 'Currently unavailable'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface AddServicePayload {
  companyName: string;
  title: string;
  trade: string;
  rateAmount: number;
  rateUnit: string;
  location: string;
  phone: string;
  email: string;
  description: string;
  imageFile: File | null;
  imagePreview: string;
}

export function AddServiceModal({
  defaultEmail,
  defaultTrade,
  editingService,
  knownLocations = [],
  currency,
  publishing,
  onClose,
  onSubmit,
  onError,
}: {
  defaultEmail: string;
  defaultTrade?: string;
  editingService?: CompanyService | null;
  knownLocations?: string[];
  currency: CurrencyInfo;
  publishing: boolean;
  onClose: () => void;
  onSubmit: (payload: AddServicePayload) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const initialTrade = editingService?.trade || defaultTrade || WORK_TRADES[0].id;
  const isStandardTrade = WORK_TRADES.some((t) => t.id === initialTrade);

  const [companyName, setCompanyName] = useState(editingService?.companyName || '');
  const [title, setTitle] = useState(editingService?.title || '');
  const [tradeSelection, setTradeSelection] = useState(
    isStandardTrade ? initialTrade : '__custom__'
  );
  const [customTrade, setCustomTrade] = useState(isStandardTrade ? '' : initialTrade);
  const [rateAmount, setRateAmount] = useState(
    editingService && editingService.rateAmount > 0 ? String(editingService.rateAmount) : ''
  );
  const [rateUnit, setRateUnit] = useState(
    editingService
      ? editingService.rateAmount <= 0 && /^quote$/i.test(editingService.rateDisplay)
        ? 'quote'
        : editingService.rateUnit || '/hr'
      : '/hr'
  );
  const [location, setLocation] = useState(
    editingService?.location && !/^local service area$/i.test(editingService.location)
      ? editingService.location
      : ''
  );
  const [phone, setPhone] = useState(editingService?.phone || '');
  const [email, setEmail] = useState(editingService?.email || defaultEmail);
  const [description, setDescription] = useState(editingService?.description || '');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState(editingService?.images[0] || '');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onError('Please select an image file.');
      return;
    }
    setImageFile(file);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setImagePreview(dataUrl);
    } catch {
      onError('Unable to preview the selected image.');
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTrade =
      tradeSelection === '__custom__' ? customTrade.trim() : tradeSelection;
    if (!companyName.trim()) {
      onError('Please enter your company name.');
      return;
    }
    if (!title.trim()) {
      onError('Please enter a service title.');
      return;
    }
    if (!resolvedTrade) {
      onError('Please enter a work trade.');
      return;
    }
    await onSubmit({
      companyName: companyName.trim(),
      title: title.trim(),
      trade: resolvedTrade,
      rateAmount: Math.max(0, Number(rateAmount) || 0),
      rateUnit,
      location: location.trim() || 'Local service area',
      phone: phone.trim(),
      email: email.trim(),
      description: description.trim(),
      imageFile,
      imagePreview,
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleFormSubmit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between border-b border-[#e4e6eb] pb-3.5">
          <h2 className="font-display text-xl font-bold text-[#1c1e21]">
            {editingService ? 'Edit company service' : 'Add company service'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleSelectImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#ced0d4] bg-[#f0f2f5] transition hover:border-[#1877f2]"
              style={{ minHeight: '150px' }}
            >
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Company service thumbnail preview"
                  className="max-h-52 w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 py-7 text-[#65676b]">
                  <ImagePlus className="h-8 w-8" />
                  <span className="text-sm font-semibold text-[#1c1e21]">
                    Upload service thumbnail
                  </span>
                  <span className="text-xs">Shown in trade search results</span>
                </div>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Company name
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Harbor Plumbing Co."
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Work trade
              </label>
              <select
                value={tradeSelection}
                onChange={(e) => setTradeSelection(e.target.value)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              >
                {WORK_TRADES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
                <option value="__custom__">Other trade...</option>
              </select>
            </div>
          </div>

          {tradeSelection === '__custom__' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Custom work trade
              </label>
              <input
                type="text"
                required
                value={customTrade}
                onChange={(e) => setCustomTrade(e.target.value)}
                placeholder="e.g. Solar Installation, Pool Care"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              Service title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Emergency Leak Repair & Pipe Replacement"
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Starting rate ({currency.symbol} {currency.code})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={rateUnit === 'quote'}
                value={rateUnit === 'quote' ? '' : rateAmount}
                onChange={(e) => setRateAmount(e.target.value)}
                placeholder={rateUnit === 'quote' ? 'Custom quote' : '85'}
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#1877f2] disabled:bg-[#f0f2f5]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Billing unit
              </label>
              <select
                value={rateUnit}
                onChange={(e) => setRateUnit(e.target.value)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              >
                <option value="/hr">Per hour (/hr)</option>
                <option value=" fixed">Fixed job price</option>
                <option value="/visit">Per visit</option>
                <option value="quote">By quote only</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Location / service area
              </label>
              <LocationAutocomplete
                value={location}
                onChange={setLocation}
                knownLocations={knownLocations}
                placeholder="City or metro area"
                ariaLabel="Service location"
                inputClassName="py-2.5"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Phone (optional)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(555) 123-4567"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              Contact email (optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hello@company.com"
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="List specialties, licensing, hours, and what is included."
              className="w-full rounded-lg border border-[#ced0d4] p-3 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={publishing}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
            >
              {publishing && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingService ? 'Save changes' : 'Publish service'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
