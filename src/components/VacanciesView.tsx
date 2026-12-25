import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  ExternalLink,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { LocationAutocomplete } from './LocationAutocomplete';
import { WORK_TRADES, getWorkTradeGradient } from '../lib/workTrades';
import { formatMoney, type CurrencyInfo } from '../lib/currency';
import type { CompanyPage } from './CompanyPagesView';

export const EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Contract',
  'Temporary',
  'Internship',
] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const SALARY_PERIODS = [
  { id: '/mo', label: 'Per month' },
  { id: '/hr', label: 'Per hour' },
  { id: '/yr', label: 'Per year' },
  { id: 'fixed', label: 'Fixed pay' },
  { id: 'negotiable', label: 'Negotiable' },
] as const;

export type SalaryPeriod = (typeof SALARY_PERIODS)[number]['id'];

export interface JobVacancy {
  id: string;
  userId?: string;
  title: string;
  companyName: string;
  trade: string;
  employmentType: string;
  salaryAmount: number;
  salaryPeriod: SalaryPeriod;
  salaryDisplay: string;
  currencyCode?: string;
  location: string;
  description: string;
  requirements?: string;
  contactEmail?: string;
  contactPhone?: string;
  applyUrl?: string;
  image?: string;
  open: boolean;
  deadline?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface VacancyFormPayload {
  title: string;
  companyName: string;
  trade: string;
  employmentType: EmploymentType;
  salaryAmount: number;
  salaryPeriod: SalaryPeriod;
  location: string;
  description: string;
  requirements: string;
  contactEmail: string;
  contactPhone: string;
  applyUrl: string;
  deadline: string;
  imageFile: File | null;
  imagePreview: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeSafeUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatVacancySalary(
  amount: number,
  period: SalaryPeriod,
  currency: CurrencyInfo
): string {
  if (period === 'negotiable' || !amount || amount <= 0) {
    return 'Competitive / Negotiable';
  }
  const formatted = formatMoney(amount, currency);
  if (period === 'fixed') return formatted;
  return `${formatted}${period}`;
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return 'Recently';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Recently';
  const diffMs = Date.now() - dt.getTime();
  const diffDays = Math.floor(diffMs / 86_400_000);
  if (diffDays <= 0) return 'Posted today';
  if (diffDays === 1) return 'Posted yesterday';
  if (diffDays < 30) return `Posted ${diffDays}d ago`;
  return `Posted ${dt.toLocaleDateString()}`;
}

export function normalizeVacancyRecord(id: string, raw: Record<string, any>): JobVacancy | null {
  if (raw.recordType !== 'vacancy') return null;
  const title = String(raw.title || raw.jobTitle || '').trim();
  const companyName = String(raw.companyName || '').trim();
  if (!title || !companyName) return null;

  const rawPeriod = String(raw.salaryPeriod || 'negotiable');
  const validPeriods: SalaryPeriod[] = ['/mo', '/hr', '/yr', 'fixed', 'negotiable'];
  const salaryPeriod: SalaryPeriod = validPeriods.includes(rawPeriod as SalaryPeriod)
    ? (rawPeriod as SalaryPeriod)
    : 'negotiable';

  return {
    id,
    userId: raw.userId || raw.user_id || undefined,
    title,
    companyName,
    trade: String(raw.trade || 'General Services').trim(),
    employmentType: String(raw.employmentType || 'Full-time').trim(),
    salaryAmount: Number(raw.salaryAmount ?? raw.salary ?? 0) || 0,
    salaryPeriod,
    salaryDisplay: String(raw.salaryDisplay || '').trim(),
    currencyCode: raw.currencyCode || undefined,
    location: String(raw.location || 'Local area').trim(),
    description: String(raw.description || '').trim(),
    requirements: String(raw.requirements || '').trim(),
    contactEmail: String(raw.contactEmail || raw.email || '').trim(),
    contactPhone: String(raw.contactPhone || raw.phone || '').trim(),
    applyUrl: String(raw.applyUrl || '').trim(),
    image: raw.image || raw.coverImage || undefined,
    open: raw.open !== false && raw.status !== 'closed',
    deadline: String(raw.deadline || '').trim(),
    createdAt: raw.createdAt || raw.created_at || undefined,
    updatedAt: raw.updatedAt || raw.updated_at || undefined,
  };
}

function VacancyBanner({
  src,
  alt,
  trade,
  className = '',
}: {
  src?: string;
  alt: string;
  trade?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const gradient = getWorkTradeGradient(trade);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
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

  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${gradient} text-white ${className}`}
    >
      <Briefcase className="h-9 w-9 opacity-80" />
    </div>
  );
}

export function VacanciesView({
  vacancies,
  companyPages = [],
  loading,
  error,
  searchQuery,
  onSearchQueryChange,
  companyFilter,
  onCompanyFilterChange,
  employmentFilter,
  onEmploymentFilterChange,
  tradeFilter,
  onTradeFilterChange,
  currency,
  onSelectVacancy,
  onOpenPostVacancy,
  onRefresh,
  currentUserId,
  onEditVacancy,
  onDeleteVacancy,
}: {
  vacancies: JobVacancy[];
  companyPages?: CompanyPage[];
  loading: boolean;
  error: string;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  companyFilter: string;
  onCompanyFilterChange: (val: string) => void;
  employmentFilter: string;
  onEmploymentFilterChange: (val: string) => void;
  tradeFilter: string;
  onTradeFilterChange: (val: string) => void;
  currency: CurrencyInfo;
  onSelectVacancy: (vacancy: JobVacancy) => void;
  onOpenPostVacancy: () => void;
  onRefresh: () => void;
  currentUserId?: string;
  onEditVacancy: (vacancy: JobVacancy) => void;
  onDeleteVacancy: (vacancy: JobVacancy) => void;
}) {
  const availableCompanies = useMemo(() => {
    const map = new Map<string, string>();
    companyPages.forEach((p) => {
      const clean = p.companyName.trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    });
    vacancies.forEach((v) => {
      const clean = v.companyName.trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [vacancies, companyPages]);

  const availableTrades = useMemo(() => {
    const set = new Set<string>();
    WORK_TRADES.forEach((t) => set.add(t.id));
    vacancies.forEach((v) => {
      if (v.trade) set.add(v.trade);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [vacancies]);

  const filteredVacancies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vacancies.filter((v) => {
      if (
        companyFilter !== 'all' &&
        v.companyName.trim().toLowerCase() !== companyFilter.trim().toLowerCase()
      ) {
        return false;
      }
      if (employmentFilter !== 'all' && v.employmentType !== employmentFilter) {
        return false;
      }
      if (tradeFilter !== 'all' && v.trade !== tradeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.companyName.toLowerCase().includes(q) ||
        v.trade.toLowerCase().includes(q) ||
        v.location.toLowerCase().includes(q) ||
        v.employmentType.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
      );
    });
  }, [vacancies, searchQuery, companyFilter, employmentFilter, tradeFilter]);

  const openCount = filteredVacancies.filter((v) => v.open).length;
  const hasFilters = Boolean(
    searchQuery.trim() ||
      companyFilter !== 'all' ||
      employmentFilter !== 'all' ||
      tradeFilter !== 'all'
  );

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      {/* Pinned Header Bar */}
      <div className="lg:sticky lg:top-14 lg:z-20 -mx-4 border-b border-[#e4e6eb] bg-white px-4 py-3.5 shadow-xs sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-xl lg:border lg:px-6 lg:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]">
              Job vacancies
            </h1>
            <p className="mt-0.5 text-sm text-[#65676b]">
              Open roles posted directly by companies hiring on NewGiGs.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh vacancies"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#e4e6eb] bg-white text-[#1c1e21] transition hover:bg-[#f0f2f5]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onOpenPostVacancy}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1877f2] px-4 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
            >
              <Plus className="h-4 w-4" />
              Post vacancy
            </button>
          </div>
        </div>

        <div className="mt-3.5 flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search job title, company, trade, or location"
              className="w-full rounded-full border border-[#e4e6eb] bg-[#f0f2f5] py-2.5 pr-4 pl-10 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none focus:border-[#1877f2] focus:bg-white"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={companyFilter}
              onChange={(e) => onCompanyFilterChange(e.target.value)}
              aria-label="Filter vacancies by company"
              className="rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            >
              <option value="all">All companies</option>
              {availableCompanies.map((company) => (
                <option key={company} value={company}>
                  {company}
                </option>
              ))}
            </select>
            <select
              value={tradeFilter}
              onChange={(e) => onTradeFilterChange(e.target.value)}
              aria-label="Filter vacancies by work trade"
              className="rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2]"
            >
              <option value="all">All trades</option>
              {availableTrades.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange('');
                  onCompanyFilterChange('all');
                  onEmploymentFilterChange('all');
                  onTradeFilterChange('all');
                }}
                className="whitespace-nowrap text-xs font-semibold text-[#1877f2] hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-0.5">
          {['all', ...EMPLOYMENT_TYPES].map((type) => {
            const active = employmentFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => onEmploymentFilterChange(type)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1877f2] text-white'
                    : 'bg-[#f0f2f5] text-[#1c1e21] hover:bg-[#e4e6eb]'
                }`}
              >
                {type === 'all' ? 'All types' : type}
              </button>
            );
          })}
          <span className="ml-auto hidden text-xs text-[#65676b] tabular-nums whitespace-nowrap shrink-0 sm:inline">
            {openCount} open · {filteredVacancies.length} total
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-[#e4e6eb] bg-white">
              <div className="h-32 w-full animate-pulse bg-[#e4e6eb]" />
              <div className="space-y-2.5 p-4">
                <div className="h-5 w-3/4 animate-pulse rounded bg-[#e4e6eb]" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-[#e4e6eb]" />
                <div className="h-3.5 w-full animate-pulse rounded bg-[#e4e6eb]" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredVacancies.length === 0 ? (
        <div className="rounded-xl border border-[#e4e6eb] bg-white p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f3ff] text-[#1877f2]">
            <Briefcase className="h-6 w-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#1c1e21]">
            {vacancies.length === 0 ? 'No job vacancies posted yet' : 'No matching vacancies found'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#65676b]">
            {vacancies.length === 0
              ? 'Be the first company to post an open role with salary, location, and application details.'
              : 'Try adjusting your search keywords, employment type, or work trade filter.'}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange('');
                  onCompanyFilterChange('all');
                  onEmploymentFilterChange('all');
                  onTradeFilterChange('all');
                }}
                className="rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf]"
              >
                Show all vacancies
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPostVacancy}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
            >
              <Plus className="h-4 w-4" />
              Post vacancy
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredVacancies.map((vacancy) => {
            const isOwner = Boolean(currentUserId && vacancy.userId && vacancy.userId === currentUserId);
            return (
              <article
                key={vacancy.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[#e4e6eb] bg-white transition-transform duration-150 hover:-translate-y-0.5 hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => onSelectVacancy(vacancy)}
                  className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                >
                  <div className="relative h-32 w-full overflow-hidden bg-[#e4e6eb]">
                    <VacancyBanner
                      src={vacancy.image}
                      alt={`${vacancy.title} at ${vacancy.companyName}`}
                      trade={vacancy.trade}
                    />
                    {!vacancy.open && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                        <span className="text-xs font-bold tracking-wide text-white">
                          Position closed
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-xs font-semibold text-[#1877f2]">
                      {vacancy.employmentType}
                      <span className="mx-1.5 text-[#65676b]" aria-hidden="true">·</span>
                      <span className="text-[#65676b] font-medium">{vacancy.trade}</span>
                    </p>
                    <h2 className="mt-1 line-clamp-1 font-display text-lg font-bold text-[#1c1e21]">
                      {vacancy.title}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm font-semibold text-[#1c1e21]/85">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#65676b]" />
                      <span className="truncate">{vacancy.companyName}</span>
                    </p>
                    <p className="mt-1.5 font-display text-[15px] font-bold text-[#1c1e21] tabular-nums">
                      {formatVacancySalary(vacancy.salaryAmount, vacancy.salaryPeriod, currency)}
                    </p>
                    <p className="mt-1.5 flex items-center gap-1.5 truncate text-xs text-[#65676b]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{vacancy.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="shrink-0">{formatRelativeDate(vacancy.createdAt)}</span>
                    </p>
                    {vacancy.description && (
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#65676b]">
                        {vacancy.description}
                      </p>
                    )}
                  </div>
                </button>

                {isOwner && (
                  <div className="flex items-center gap-2 border-t border-[#e4e6eb] px-4 py-2.5">
                    <button
                      type="button"
                      onClick={() => onEditVacancy(vacancy)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#e7f3ff] py-1.5 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteVacancy(vacancy)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-50 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function VacancyDetailModal({
  vacancy,
  isOwner,
  currency,
  sendingApplication,
  onClose,
  onEdit,
  onToggleOpen,
  onDelete,
  onApply,
}: {
  vacancy: JobVacancy;
  isOwner: boolean;
  currency: CurrencyInfo;
  sendingApplication: boolean;
  onClose: () => void;
  onEdit: () => void;
  onToggleOpen: () => void;
  onDelete: () => void;
  onApply: (message: string) => Promise<void>;
}) {
  const [message, setMessage] = useState('');
  const safeApplyUrl = sanitizeSafeUrl(vacancy.applyUrl);

  useEffect(() => {
    setMessage('');
  }, [vacancy.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onApply(message);
    setMessage('');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close vacancy details"
          className="absolute top-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#1c1e21] shadow-md transition hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Top Banner */}
        <div className="relative h-44 w-full overflow-hidden bg-[#e4e6eb] sm:h-52">
          <VacancyBanner
            src={vacancy.image}
            alt={`${vacancy.title} at ${vacancy.companyName}`}
            trade={vacancy.trade}
          />
          {!vacancy.open && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/55">
              <span className="text-sm font-bold tracking-wide text-white">
                This position is closed
              </span>
            </div>
          )}
        </div>

        <div className="p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1877f2]">
                {vacancy.employmentType}
                <span className="mx-1.5 text-[#65676b]" aria-hidden="true">·</span>
                {vacancy.trade}
                <span className="mx-1.5 text-[#65676b]" aria-hidden="true">·</span>
                <span className={vacancy.open ? 'text-emerald-700' : 'text-red-600'}>
                  {vacancy.open ? 'Accepting applications' : 'Closed'}
                </span>
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#1c1e21]">
                {vacancy.title}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#1c1e21]">
                <Building2 className="h-4 w-4 text-[#65676b]" />
                {vacancy.companyName}
              </p>
              <p className="mt-2 font-display text-xl font-bold text-[#1c1e21] tabular-nums">
                {formatVacancySalary(vacancy.salaryAmount, vacancy.salaryPeriod, currency)}
              </p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#65676b]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {vacancy.location}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatRelativeDate(vacancy.createdAt)}</span>
                {vacancy.deadline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      Deadline: {vacancy.deadline}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#e4e6eb] pt-5 md:grid-cols-[1.35fr_1fr]">
            <div className="space-y-5">
              <div>
                <h3 className="font-display text-base font-bold text-[#1c1e21]">
                  Job description
                </h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#1c1e21]">
                  {vacancy.description || 'No job description provided yet.'}
                </p>
              </div>
              {vacancy.requirements && (
                <div>
                  <h3 className="font-display text-base font-bold text-[#1c1e21]">
                    Requirements
                  </h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#1c1e21]">
                    {vacancy.requirements}
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-4">
              {(vacancy.contactEmail || vacancy.contactPhone || safeApplyUrl) && (
                <div className="space-y-2.5 rounded-xl bg-[#f0f2f5] p-4">
                  <h3 className="font-display text-base font-bold text-[#1c1e21]">
                    Employer contact
                  </h3>
                  {vacancy.contactPhone && (
                    <p className="flex items-center gap-2 text-sm">
                      <Phone className="h-4 w-4 shrink-0 text-[#65676b]" />
                      <a
                        href={`tel:${vacancy.contactPhone.replace(/[^\d+]/g, '')}`}
                        className="font-medium text-[#1877f2] tabular-nums hover:underline"
                      >
                        {vacancy.contactPhone}
                      </a>
                    </p>
                  )}
                  {vacancy.contactEmail && (
                    <p className="flex items-center gap-2 text-sm">
                      <Mail className="h-4 w-4 shrink-0 text-[#65676b]" />
                      <a
                        href={`mailto:${vacancy.contactEmail}`}
                        className="truncate font-medium text-[#1877f2] hover:underline"
                      >
                        {vacancy.contactEmail}
                      </a>
                    </p>
                  )}
                  {safeApplyUrl && (
                    <a
                      href={safeApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#ced0d4] bg-white px-3 py-2 text-xs font-semibold text-[#1c1e21] transition hover:bg-[#e4e6eb]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open application link
                    </a>
                  )}
                </div>
              )}

              {isOwner ? (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={onEdit}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                    >
                      <Pencil className="h-4 w-4" />
                      Edit vacancy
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
                    onClick={onToggleOpen}
                    className="w-full rounded-lg bg-[#e7f3ff] px-4 py-2 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
                  >
                    {vacancy.open ? 'Mark position closed' : 'Reopen position'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-2.5">
                  <label className="block text-sm font-semibold text-[#1c1e21]">
                    Apply for this role
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Introduce yourself, mention your relevant experience, and share how to reach you."
                    className="w-full rounded-lg border border-[#ced0d4] bg-[#f0f2f5] p-3 text-sm text-[#1c1e21] outline-none focus:border-[#1877f2] focus:bg-white"
                  />
                  <button
                    type="submit"
                    disabled={sendingApplication || !vacancy.open}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
                  >
                    {sendingApplication && <Loader2 className="h-4 w-4 animate-spin" />}
                    {vacancy.open ? 'Submit application' : 'Applications closed'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function VacancyFormModal({
  defaultEmail,
  editingVacancy,
  prefillCompany,
  knownLocations = [],
  currency,
  saving,
  onClose,
  onSubmit,
  onError,
}: {
  defaultEmail: string;
  editingVacancy?: JobVacancy | null;
  prefillCompany?: CompanyPage | null;
  knownLocations?: string[];
  currency: CurrencyInfo;
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: VacancyFormPayload) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const initialTrade = editingVacancy?.trade || prefillCompany?.trade || WORK_TRADES[0].id;
  const isStandardTrade = WORK_TRADES.some((t) => t.id === initialTrade);

  const [title, setTitle] = useState(editingVacancy?.title || '');
  const [companyName, setCompanyName] = useState(
    editingVacancy?.companyName || prefillCompany?.companyName || ''
  );
  const [tradeSelection, setTradeSelection] = useState(
    isStandardTrade ? initialTrade : '__custom__'
  );
  const [customTrade, setCustomTrade] = useState(isStandardTrade ? '' : initialTrade);
  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    EMPLOYMENT_TYPES.includes(editingVacancy?.employmentType as EmploymentType)
      ? (editingVacancy?.employmentType as EmploymentType)
      : 'Full-time'
  );
  const [salaryPeriod, setSalaryPeriod] = useState<SalaryPeriod>(
    editingVacancy?.salaryPeriod || '/mo'
  );
  const [salaryAmount, setSalaryAmount] = useState(
    editingVacancy && editingVacancy.salaryAmount > 0 ? String(editingVacancy.salaryAmount) : ''
  );
  const [location, setLocation] = useState(
    editingVacancy?.location || prefillCompany?.location || ''
  );
  const [deadline, setDeadline] = useState(editingVacancy?.deadline || '');
  const [description, setDescription] = useState(editingVacancy?.description || '');
  const [requirements, setRequirements] = useState(editingVacancy?.requirements || '');
  const [contactEmail, setContactEmail] = useState(
    editingVacancy?.contactEmail || prefillCompany?.email || defaultEmail
  );
  const [contactPhone, setContactPhone] = useState(
    editingVacancy?.contactPhone || prefillCompany?.phone || ''
  );
  const [applyUrl, setApplyUrl] = useState(editingVacancy?.applyUrl || '');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState(
    editingVacancy?.image || prefillCompany?.coverImage || ''
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onError('Please choose an image file.');
      return;
    }
    setImageFile(file);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setImagePreview(dataUrl);
    } catch {
      onError('Could not read the selected image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanCompany = companyName.trim();
    const resolvedTrade =
      tradeSelection === '__custom__' ? customTrade.trim() : tradeSelection;

    if (!cleanTitle) {
      onError('Please enter a job title.');
      return;
    }
    if (!cleanCompany) {
      onError('Please enter your company name.');
      return;
    }
    if (!resolvedTrade) {
      onError('Please select or enter a work trade.');
      return;
    }

    await onSubmit({
      title: cleanTitle,
      companyName: cleanCompany,
      trade: resolvedTrade,
      employmentType,
      salaryAmount:
        salaryPeriod === 'negotiable' ? 0 : Math.max(0, Number(salaryAmount) || 0),
      salaryPeriod,
      location: location.trim() || 'Local area',
      description: description.trim(),
      requirements: requirements.trim(),
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      applyUrl: applyUrl.trim(),
      deadline: deadline.trim(),
      imageFile,
      imagePreview,
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between border-b border-[#e4e6eb] pb-4">
          <h2 className="font-display text-xl font-bold text-[#1c1e21]">
            {editingVacancy ? 'Edit job vacancy' : 'Post a job vacancy'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vacancy form"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Optional Vacancy Banner Photo */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#65676b]">
              Vacancy banner photo (optional)
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleSelectImage}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="relative flex h-36 w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-[#ced0d4] bg-[#f0f2f5] text-[#65676b] transition hover:border-[#1877f2] hover:text-[#1877f2]"
            >
              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Vacancy banner preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <>
                  <ImagePlus className="mb-1.5 h-6 w-6" />
                  <span className="text-xs font-semibold">Upload job photo or company banner</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Job title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Senior Electrician"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Company name *
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Apex Electrical Ltd"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Work trade / department *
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
                <option value="__custom__">Other (specify below)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Employment type *
              </label>
              <select
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              >
                {EMPLOYMENT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {tradeSelection === '__custom__' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Custom trade or department *
              </label>
              <input
                type="text"
                required
                value={customTrade}
                onChange={(e) => setCustomTrade(e.target.value)}
                placeholder="e.g. Solar Installation, Logistics"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Pay period
              </label>
              <select
                value={salaryPeriod}
                onChange={(e) => setSalaryPeriod(e.target.value as SalaryPeriod)}
                className="w-full rounded-lg border border-[#ced0d4] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              >
                {SALARY_PERIODS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Salary / pay ({currency.code})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                disabled={salaryPeriod === 'negotiable'}
                value={salaryAmount}
                onChange={(e) => setSalaryAmount(e.target.value)}
                placeholder={
                  salaryPeriod === 'negotiable'
                    ? 'Negotiable'
                    : `${currency.symbol} 0`
                }
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#1877f2] disabled:bg-[#f0f2f5]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Job location *
              </label>
              <LocationAutocomplete
                value={location}
                onChange={setLocation}
                knownLocations={knownLocations}
                placeholder="City, area, or remote"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Application deadline (optional)
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              Job description *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the day-to-day responsibilities, team environment, and what makes this role great."
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              Requirements & qualifications (optional)
            </label>
            <textarea
              rows={2}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder="Certifications, years of experience, tools, or skills required."
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Contact email
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="jobs@company.com"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Contact phone
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+1 555 000 0000"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              External application URL (optional)
            </label>
            <input
              type="text"
              value={applyUrl}
              onChange={(e) => setApplyUrl(e.target.value)}
              placeholder="https://company.com/careers"
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-[#e4e6eb] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingVacancy ? 'Save changes' : 'Publish vacancy'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
