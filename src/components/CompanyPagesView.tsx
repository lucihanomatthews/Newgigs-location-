import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Building2,
  ChevronRight,
  Clock,
  Globe,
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
import { ServiceThumbnail } from './ServicesView';
import { WORK_TRADES, getWorkTradeGradient, type CompanyService } from '../lib/workTrades';
import { formatServiceRate, type CurrencyInfo } from '../lib/currency';

export interface CompanyPage {
  id: string;
  userId?: string;
  companyName: string;
  trade: string;
  tagline?: string;
  about: string;
  coverImage?: string;
  logoImage?: string;
  location: string;
  hours?: string;
  phone?: string;
  email?: string;
  website?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CompanyPageFormPayload {
  companyName: string;
  trade: string;
  tagline: string;
  about: string;
  location: string;
  hours: string;
  phone: string;
  email: string;
  website: string;
  coverFile: File | null;
  coverPreview: string;
  logoFile: File | null;
  logoPreview: string;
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

export function normalizeCompanyPageRecord(id: string, raw: Record<string, any>): CompanyPage | null {
  if (raw.recordType !== 'company_page') return null;
  const companyName = String(raw.companyName || raw.title || '').trim();
  if (!companyName) return null;
  return {
    id,
    userId: raw.userId || raw.user_id || undefined,
    companyName,
    trade: String(raw.trade || 'General Services').trim(),
    tagline: String(raw.tagline || '').trim(),
    about: String(raw.about || raw.description || '').trim(),
    coverImage: raw.coverImage || undefined,
    logoImage: raw.logoImage || undefined,
    location: String(raw.location || 'Local service area').trim(),
    hours: String(raw.hours || '').trim(),
    phone: String(raw.phone || '').trim(),
    email: String(raw.email || '').trim(),
    website: String(raw.website || '').trim(),
    createdAt: raw.createdAt || raw.created_at || undefined,
    updatedAt: raw.updatedAt || raw.updated_at || undefined,
  };
}

function CoverImage({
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

  if (!src || failed) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${gradient.bg} ${className}`}
      >
        <Building2 className={`h-10 w-10 opacity-40 ${gradient.text}`} />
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

function LogoAvatar({
  src,
  name,
  className = '',
  textClassName = 'text-xl',
}: {
  src?: string;
  name: string;
  className?: string;
  textClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#1877f2] font-display font-extrabold text-white ${textClassName} ${className}`}
      >
        {(name || 'C').slice(0, 1).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${name} logo`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-white ${className}`}
    />
  );
}

export function CompanyPagesView({
  pages,
  loading,
  error,
  searchQuery,
  onSearchQueryChange,
  onSelectPage,
  onOpenCreate,
  onRefresh,
  currentUserId,
  onEditPage,
  onDeletePage,
}: {
  pages: CompanyPage[];
  loading: boolean;
  error: string;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  onSelectPage: (page: CompanyPage) => void;
  onOpenCreate: () => void;
  onRefresh: () => void;
  currentUserId?: string;
  onEditPage: (page: CompanyPage) => void;
  onDeletePage: (page: CompanyPage) => void;
}) {
  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? [...pages]
      : pages.filter(
          (p) =>
            p.companyName.toLowerCase().includes(q) ||
            p.trade.toLowerCase().includes(q) ||
            p.location.toLowerCase().includes(q) ||
            (p.phone || '').toLowerCase().includes(q) ||
            (p.email || '').toLowerCase().includes(q) ||
            (p.tagline || '').toLowerCase().includes(q) ||
            p.about.toLowerCase().includes(q)
        );
    return list.sort((a, b) => a.companyName.localeCompare(b.companyName));
  }, [pages, searchQuery]);

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      {/* Pinned Header Bar */}
      <div className="lg:sticky lg:top-14 lg:z-20 -mx-4 border-b border-[#e4e6eb] bg-white px-4 py-3.5 shadow-xs sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-xl lg:border lg:px-6 lg:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1c1e21]">
              Company pages
            </h1>
            <p className="mt-0.5 text-sm text-[#65676b]">
              Company directory and contact list. Select any company to view its full page and backcover.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh company pages"
              title="Refresh company pages"
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#e4e6eb] text-[#1c1e21] transition hover:bg-[#d8dadf]"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onOpenCreate}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1877f2] px-4 text-sm font-semibold text-white transition hover:bg-[#166fe5] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Create company page
            </button>
          </div>
        </div>

        <label className="relative mt-3.5 hidden max-w-xl lg:block">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search company pages by name, trade, or location"
            className="w-full rounded-full border border-[#ced0d4] bg-[#f0f2f5] py-2.5 pr-4 pl-11 text-sm text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:border-[#1877f2] focus:bg-white"
          />
        </label>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={onRefresh} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="divide-y divide-[#e4e6eb] overflow-hidden rounded-xl border border-[#e4e6eb] bg-white">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-4">
              <div className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-[#e4e6eb]" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-44 animate-pulse rounded bg-[#e4e6eb]" />
                <div className="h-3 w-64 animate-pulse rounded bg-[#e4e6eb]" />
              </div>
              <div className="hidden h-4 w-36 animate-pulse rounded bg-[#e4e6eb] md:block" />
            </div>
          ))}
        </div>
      ) : filteredPages.length === 0 ? (
        <div className="rounded-xl bg-white p-10 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#e7f3ff] text-[#1877f2]">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="font-display text-xl font-bold text-[#1c1e21]">
            {pages.length === 0 ? 'No company pages yet' : 'No matching company pages'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#65676b]">
            {pages.length === 0
              ? 'Launch your business profile with a backcover image, full company overview, work trade, and contact details.'
              : 'Try a different search term or create a new company page.'}
          </p>
          <button
            type="button"
            onClick={onOpenCreate}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
          >
            <Plus className="h-4 w-4" />
            Create company page
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#e4e6eb] bg-white">
          <div className="flex items-center justify-between border-b border-[#e4e6eb] bg-[#f8f9fa] px-5 py-2.5 text-xs font-semibold text-[#65676b]">
            <span>Company contacts ({filteredPages.length})</span>
            <span className="hidden md:inline">Contact information</span>
          </div>
          <ul className="divide-y divide-[#e4e6eb]" role="list">
            {filteredPages.map((page) => {
              const isOwner = Boolean(currentUserId && page.userId && page.userId === currentUserId);
              const safeWebsite = sanitizeSafeUrl(page.website);
              return (
                <li
                  key={page.id}
                  className="flex flex-col gap-3 px-4 py-3.5 transition hover:bg-[#f7f8fa] sm:px-5 md:flex-row md:items-center md:justify-between md:gap-4"
                >
                  {/* Contact Identity */}
                  <button
                    type="button"
                    onClick={() => onSelectPage(page)}
                    className="flex min-w-0 flex-1 items-center gap-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                  >
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full border border-[#e4e6eb]">
                      <LogoAvatar
                        src={page.logoImage}
                        name={page.companyName}
                        className="h-full w-full"
                        textClassName="text-base"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-[15px] font-bold text-[#1c1e21]">
                        {page.companyName}
                      </p>
                      <p className="truncate text-xs text-[#65676b]">
                        {page.trade}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {page.location}
                      </p>
                    </div>
                  </button>

                  {/* Direct Contact Details */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-[58px] text-xs text-[#1c1e21] md:max-w-[44%] md:justify-end md:pl-0">
                    {page.phone && (
                      <a
                        href={`tel:${page.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1.5 font-medium text-[#1877f2] tabular-nums hover:underline"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0 text-[#65676b]" />
                        <span>{page.phone}</span>
                      </a>
                    )}
                    {page.email && (
                      <a
                        href={`mailto:${page.email}`}
                        className="inline-flex max-w-[220px] items-center gap-1.5 truncate font-medium text-[#1877f2] hover:underline"
                      >
                        <Mail className="h-3.5 w-3.5 shrink-0 text-[#65676b]" />
                        <span className="truncate">{page.email}</span>
                      </a>
                    )}
                    {safeWebsite && (
                      <a
                        href={safeWebsite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-[160px] items-center gap-1.5 truncate text-[#65676b] hover:text-[#1877f2] hover:underline"
                      >
                        <Globe className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{page.website}</span>
                      </a>
                    )}
                    {!page.phone && !page.email && !safeWebsite && (
                      <span className="text-[#65676b]">No contact info added</span>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex items-center justify-end gap-1.5 pl-[58px] shrink-0 md:pl-0">
                    {isOwner && (
                      <>
                        <button
                          type="button"
                          onClick={() => onEditPage(page)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#e7f3ff] px-3 py-1.5 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePage(page)}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectPage(page)}
                      aria-label={`Open ${page.companyName} page`}
                      className="flex h-8 w-8 items-center justify-center rounded-full text-[#65676b] transition hover:bg-[#e4e6eb] hover:text-[#1c1e21]"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export function CompanyPageDetailModal({
  page,
  isOwner,
  services,
  vacancyCount = 0,
  currency,
  onClose,
  onEdit,
  onDelete,
  onSelectService,
  onViewVacancies,
  onPostVacancy,
}: {
  page: CompanyPage;
  isOwner: boolean;
  services: CompanyService[];
  vacancyCount?: number;
  currency: CurrencyInfo;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onSelectService: (svc: CompanyService) => void;
  onViewVacancies?: () => void;
  onPostVacancy?: () => void;
}) {
  const safeWebsite = sanitizeSafeUrl(page.website);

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
          aria-label="Close company page"
          className="absolute top-3 right-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#1c1e21] shadow-md transition hover:bg-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Backcover Banner */}
        <div className="relative h-52 w-full bg-[#e4e6eb] sm:h-64">
          <CoverImage
            src={page.coverImage}
            alt={`${page.companyName} backcover`}
            trade={page.trade}
          />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/45 to-transparent" />
        </div>

        {/* Company Identity Header */}
        <div className="relative px-6 pb-6">
          <div className="-mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full border-4 border-white bg-white shadow-md">
                <LogoAvatar
                  src={page.logoImage}
                  name={page.companyName}
                  className="h-full w-full"
                  textClassName="text-3xl"
                />
              </div>
              <div className="pb-1">
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#1c1e21]">
                  {page.companyName}
                </h2>
                <p className="text-sm text-[#65676b]">
                  {page.trade}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {page.location}
                </p>
              </div>
            </div>

            {isOwner && (
              <div className="flex flex-wrap items-center gap-2 shrink-0 pb-1">
                {onPostVacancy && (
                  <button
                    type="button"
                    onClick={onPostVacancy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1877f2] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#166fe5]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Post vacancy
                  </button>
                )}
                <button
                  type="button"
                  onClick={onEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#e7f3ff] px-4 py-2 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit page
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-4 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            )}
          </div>

          {page.tagline && (
            <p className="mt-4 text-sm font-medium text-[#1c1e21]">{page.tagline}</p>
          )}

          {/* Company Information & Contact Grid */}
          <div className="mt-6 grid grid-cols-1 gap-6 border-t border-[#e4e6eb] pt-5 md:grid-cols-[1.35fr_1fr]">
            <div>
              <h3 className="font-display text-base font-bold text-[#1c1e21]">
                Company information
              </h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#1c1e21]">
                {page.about || 'No company description added yet.'}
              </p>
            </div>

            <div className="space-y-3 rounded-xl bg-[#f0f2f5] p-4">
              <h3 className="font-display text-base font-bold text-[#1c1e21]">
                Contact information
              </h3>
              <div className="space-y-2.5 text-sm">
                <p className="flex items-start gap-2.5 text-[#1c1e21]">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#65676b]" />
                  <span>{page.location}</span>
                </p>
                {page.phone && (
                  <p className="flex items-center gap-2.5">
                    <Phone className="h-4 w-4 shrink-0 text-[#65676b]" />
                    <a
                      href={`tel:${page.phone.replace(/[^\d+]/g, '')}`}
                      className="font-medium text-[#1877f2] tabular-nums hover:underline"
                    >
                      {page.phone}
                    </a>
                  </p>
                )}
                {page.email && (
                  <p className="flex items-center gap-2.5">
                    <Mail className="h-4 w-4 shrink-0 text-[#65676b]" />
                    <a
                      href={`mailto:${page.email}`}
                      className="truncate font-medium text-[#1877f2] hover:underline"
                    >
                      {page.email}
                    </a>
                  </p>
                )}
                {safeWebsite && (
                  <p className="flex items-center gap-2.5">
                    <Globe className="h-4 w-4 shrink-0 text-[#65676b]" />
                    <a
                      href={safeWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate font-medium text-[#1877f2] hover:underline"
                    >
                      {page.website}
                    </a>
                  </p>
                )}
                {page.hours && (
                  <p className="flex items-start gap-2.5 text-[#1c1e21]">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#65676b]" />
                    <span>{page.hours}</span>
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Matching Services Offered by this Company */}
          {services.length > 0 && (
            <div className="mt-6 border-t border-[#e4e6eb] pt-5">
              <h3 className="mb-3 font-display text-base font-bold text-[#1c1e21]">
                Services offered ({services.length})
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {services.map((svc) => (
                  <button
                    key={`${svc.source}:${svc.id}`}
                    type="button"
                    onClick={() => onSelectService(svc)}
                    className="overflow-hidden rounded-lg border border-[#e4e6eb] bg-white text-left transition hover:shadow-sm"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#e4e6eb]">
                      <ServiceThumbnail
                        src={svc.images[0]}
                        alt={svc.title}
                        trade={svc.trade}
                        companyName={svc.companyName}
                      />
                    </div>
                    <div className="p-2.5">
                      <p className="font-display text-sm font-bold text-[#1c1e21] tabular-nums">
                        {formatServiceRate(svc.rateAmount, svc.rateUnit, svc.rateDisplay, currency)}
                      </p>
                      <p className="truncate text-xs font-medium text-[#1c1e21]">{svc.title}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Link to Company's Vacancies in the Vacancies Tab */}
          {vacancyCount > 0 && onViewVacancies && (
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#e4e6eb] pt-5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1c1e21]">
                <Briefcase className="h-4 w-4 text-[#1877f2]" />
                <span>
                  {vacancyCount} {vacancyCount === 1 ? 'vacancy' : 'vacancies'} posted in Vacancies
                </span>
              </div>
              <button
                type="button"
                onClick={onViewVacancies}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#e7f3ff] px-4 py-2 text-xs font-semibold text-[#1877f2] transition hover:bg-[#dbeafe]"
              >
                View in Vacancies
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CompanyPageFormModal({
  defaultEmail,
  editingPage,
  knownLocations = [],
  saving,
  onClose,
  onSubmit,
  onError,
}: {
  defaultEmail: string;
  editingPage?: CompanyPage | null;
  knownLocations?: string[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (payload: CompanyPageFormPayload) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const initialTrade = editingPage?.trade || WORK_TRADES[0].id;
  const isStandardTrade = WORK_TRADES.some((t) => t.id === initialTrade);

  const [companyName, setCompanyName] = useState(editingPage?.companyName || '');
  const [tradeSelection, setTradeSelection] = useState(
    isStandardTrade ? initialTrade : '__custom__'
  );
  const [customTrade, setCustomTrade] = useState(isStandardTrade ? '' : initialTrade);
  const [tagline, setTagline] = useState(editingPage?.tagline || '');
  const [about, setAbout] = useState(editingPage?.about || '');
  const [location, setLocation] = useState(
    editingPage?.location && !/^local service area$/i.test(editingPage.location)
      ? editingPage.location
      : ''
  );
  const [hours, setHours] = useState(editingPage?.hours || '');
  const [phone, setPhone] = useState(editingPage?.phone || '');
  const [email, setEmail] = useState(editingPage?.email || defaultEmail);
  const [website, setWebsite] = useState(editingPage?.website || '');

  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState(editingPage?.coverImage || '');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState(editingPage?.logoImage || '');

  const coverRef = useRef<HTMLInputElement | null>(null);
  const logoRef = useRef<HTMLInputElement | null>(null);

  const pickImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'cover' | 'logo'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onError('Please choose an image file.');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (kind === 'cover') {
        setCoverFile(file);
        setCoverPreview(dataUrl);
      } else {
        setLogoFile(file);
        setLogoPreview(dataUrl);
      }
    } catch {
      onError('Unable to read the selected image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTrade =
      tradeSelection === '__custom__' ? customTrade.trim() : tradeSelection;
    if (!companyName.trim()) {
      onError('Please enter your company name.');
      return;
    }
    if (!resolvedTrade) {
      onError('Please choose or enter a work trade.');
      return;
    }
    await onSubmit({
      companyName: companyName.trim(),
      trade: resolvedTrade,
      tagline: tagline.trim(),
      about: about.trim(),
      location: location.trim() || 'Local service area',
      hours: hours.trim(),
      phone: phone.trim(),
      email: email.trim(),
      website: website.trim(),
      coverFile,
      coverPreview,
      logoFile,
      logoPreview,
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <div className="mb-5 flex items-center justify-between border-b border-[#e4e6eb] pb-3.5">
          <h2 className="font-display text-xl font-bold text-[#1c1e21]">
            {editingPage ? 'Edit company page' : 'Create company page'}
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
          {/* Backcover Photo Upload */}
          <div>
            <p className="mb-1.5 text-xs font-semibold text-[#65676b]">Backcover photo</p>
            <input
              ref={coverRef}
              type="file"
              accept="image/*"
              onChange={(e) => void pickImage(e, 'cover')}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => coverRef.current?.click()}
              className="relative flex h-44 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#ced0d4] bg-[#f0f2f5] transition hover:border-[#1877f2]"
            >
              {coverPreview ? (
                <img
                  src={coverPreview}
                  alt="Company backcover preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-[#65676b]">
                  <ImagePlus className="h-8 w-8" />
                  <span className="text-sm font-semibold text-[#1c1e21]">Upload backcover photo</span>
                  <span className="text-xs">Wide banner displayed across your company page</span>
                </div>
              )}
            </button>
          </div>

          {/* Optional Logo + Company Name */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="shrink-0">
              <p className="mb-1.5 text-xs font-semibold text-[#65676b]">Logo (optional)</p>
              <input
                ref={logoRef}
                type="file"
                accept="image/*"
                onChange={(e) => void pickImage(e, 'logo')}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => logoRef.current?.click()}
                className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border border-dashed border-[#ced0d4] bg-[#f0f2f5] text-[#65676b] transition hover:border-[#1877f2]"
                aria-label="Upload company logo"
              >
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="Company logo preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Building2 className="h-7 w-7" />
                )}
              </button>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                  Company name
                </label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Harbor Electrical Group"
                  className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                  Work trade / industry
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
          </div>

          {tradeSelection === '__custom__' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Custom trade / industry
              </label>
              <input
                type="text"
                required
                value={customTrade}
                onChange={(e) => setCustomTrade(e.target.value)}
                placeholder="e.g. Solar Engineering, Interior Design"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              Short tagline
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Licensed residential & commercial specialists since 2016"
              className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#65676b]">
              Company information
            </label>
            <textarea
              rows={4}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder="Tell customers about your company, certifications, team, and specialties."
              className="w-full rounded-lg border border-[#ced0d4] p-3 text-sm outline-none focus:border-[#1877f2]"
            />
          </div>

          <div className="border-t border-[#e4e6eb] pt-4">
            <p className="mb-3 text-xs font-semibold text-[#1c1e21]">Contact information</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                  Address / location
                </label>
                <LocationAutocomplete
                  value={location}
                  onChange={setLocation}
                  knownLocations={knownLocations}
                  placeholder="City, street, or service area"
                  ariaLabel="Company location"
                  inputClassName="py-2.5"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                  Business hours
                </label>
                <input
                  type="text"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  placeholder="e.g. Mon–Fri, 8:00 AM – 6:00 PM"
                  className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                  Phone number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 (555) 123-4567"
                  className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm tabular-nums outline-none focus:border-[#1877f2]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                  Contact email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contact@company.com"
                  className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="mb-1 block text-xs font-semibold text-[#65676b]">
                Website (optional)
              </label>
              <input
                type="text"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                placeholder="https://yourcompany.com"
                className="w-full rounded-lg border border-[#ced0d4] px-3 py-2.5 text-sm outline-none focus:border-[#1877f2]"
              />
            </div>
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
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5] disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingPage ? 'Save changes' : 'Publish company page'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
