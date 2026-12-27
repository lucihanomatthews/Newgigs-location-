import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  Globe,
  Loader2,
  MapPin,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  downloadVacancyCsvTemplate,
  parseVacanciesText,
  type ImportableVacancy,
} from '../lib/vacancyImport';
import type { BoardPost } from '../lib/chatTypes';

interface ImportVacanciesModalProps {
  existingPosts: BoardPost[];
  onImport: (items: ImportableVacancy[]) => Promise<number>;
  onClose: () => void;
}

export function ImportVacanciesModal({
  existingPosts,
  onImport,
  onClose,
}: ImportVacanciesModalProps) {
  const [mode, setMode] = useState<'boards' | 'file'>('boards');

  // Live job board search state
  const [searchQuery, setSearchQuery] = useState('');
  const [source, setSource] = useState<'all' | 'remotive' | 'arbeitnow'>('all');
  const [fetching, setFetching] = useState(false);

  // File / Paste CSV or JSON state
  const [pasteText, setPasteText] = useState('');

  // Shared preview state
  const [previewItems, setPreviewItems] = useState<ImportableVacancy[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [importing, setImporting] = useState(false);

  const existingKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const p of existingPosts) {
      if (p.externalId) keys.add(p.externalId.toLowerCase());
      keys.add(`${p.title.trim().toLowerCase()}__${p.organization.trim().toLowerCase()}`);
    }
    return keys;
  }, [existingPosts]);

  const isDuplicate = (item: ImportableVacancy) => {
    if (item.externalId && existingKeys.has(item.externalId.toLowerCase())) return true;
    return existingKeys.has(
      `${item.title.trim().toLowerCase()}__${item.organization.trim().toLowerCase()}`
    );
  };

  const applyPreview = (items: ImportableVacancy[]) => {
    setPreviewItems(items);
    const nextSelected = new Set<string>();
    for (const item of items) {
      if (!isDuplicate(item)) nextSelected.add(item.externalId);
    }
    setSelectedIds(nextSelected);
  };

  const handleFetchLive = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setFetching(true);
    setError('');
    setWarnings([]);
    try {
      const params = new URLSearchParams({
        source,
        limit: '20',
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await fetch(`/api/import-vacancies?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not fetch vacancies right now.');
      }
      const list = Array.isArray(data?.vacancies) ? (data.vacancies as ImportableVacancy[]) : [];
      if (Array.isArray(data?.warnings) && data.warnings.length > 0) {
        setWarnings(data.warnings);
      }
      applyPreview(list);
      if (list.length === 0) {
        setError('No matching vacancies found. Try a broader keyword or switch source.');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not fetch vacancies from job boards.');
    } finally {
      setFetching(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setWarnings([]);
    try {
      const text = await file.text();
      const label = file.name.toLowerCase().endsWith('.json') ? 'JSON import' : 'CSV import';
      const parsed = parseVacanciesText(text, label);
      if (parsed.length === 0) {
        setError('No valid vacancy rows found in this file.');
        setPreviewItems([]);
        return;
      }
      applyPreview(parsed);
    } catch (err: any) {
      setError(err?.message || 'Could not read that file. Please use valid CSV or JSON.');
    }
  };

  const handleParsePaste = () => {
    setError('');
    setWarnings([]);
    try {
      const parsed = parseVacanciesText(pasteText, 'Pasted import');
      if (parsed.length === 0) {
        setError('Paste CSV rows (with a header row) or a JSON array of vacancies.');
        setPreviewItems([]);
        return;
      }
      applyPreview(parsed);
    } catch (err: any) {
      setError(err?.message || 'Could not parse pasted text.');
    }
  };

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectableItems = previewItems.filter((item) => !isDuplicate(item));
  const allSelected =
    selectableItems.length > 0 && selectableItems.every((item) => selectedIds.has(item.externalId));

  const handleImportSubmit = async () => {
    const chosen = previewItems.filter((item) => selectedIds.has(item.externalId) && !isDuplicate(item));
    if (chosen.length === 0) return;
    setImporting(true);
    setError('');
    try {
      await onImport(chosen);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to import vacancies.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import vacancies"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900">Import vacancies</h2>
            <p className="text-xs text-slate-500">
              Pull live listings from free job boards or upload a CSV/JSON file
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="border-b border-slate-100 px-5 py-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('boards');
                setError('');
              }}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                mode === 'boards' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              Live job boards
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('file');
                setError('');
              }}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                mode === 'file' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              CSV / JSON file
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="shrink-0 space-y-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
          {mode === 'boards' ? (
            <form onSubmit={(e) => void handleFetchLive(e)} className="flex flex-col gap-2 sm:flex-row">
              <label className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Keyword (e.g. designer, support, developer)..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                />
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as 'all' | 'remotive' | 'arbeitnow')}
                aria-label="Job board source"
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 outline-none focus:border-teal-600"
              >
                <option value="all">All sources</option>
                <option value="remotive">Remotive</option>
                <option value="arbeitnow">Arbeitnow</option>
              </select>
              <button
                type="submit"
                disabled={fetching}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
              >
                {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Fetch
              </button>
            </form>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs font-semibold text-white transition hover:bg-teal-800">
                  <Upload className="h-3.5 w-3.5" />
                  Choose CSV or JSON
                  <input
                    type="file"
                    accept=".csv,.json,text/csv,application/json"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={downloadVacancyCsvTemplate}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV template
                </button>
              </div>
              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Or paste CSV/JSON text here..."
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={handleParsePaste}
                  disabled={!pasteText.trim()}
                  className="h-auto shrink-0 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                >
                  Preview
                </button>
              </div>
            </div>
          )}

          {warnings.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs text-amber-800">
              {warnings.join(' ')}
            </p>
          )}
          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
              {error}
            </p>
          )}
        </div>

        {/* Preview List */}
        <div className="min-h-[180px] flex-1 overflow-y-auto px-5 py-3">
          {previewItems.length === 0 ? (
            <div className="flex h-full min-h-[160px] flex-col items-center justify-center text-center text-slate-500">
              {mode === 'boards' ? (
                <>
                  <Globe className="mb-2 h-7 w-7 text-slate-300" />
                  <p className="text-xs font-semibold text-slate-700">
                    Search live public vacancies
                  </p>
                  <p className="mt-0.5 max-w-xs text-[11px]">
                    Click Fetch to load real open roles from Remotive and Arbeitnow, then choose which ones to import.
                  </p>
                </>
              ) : (
                <>
                  <FileSpreadsheet className="mb-2 h-7 w-7 text-slate-300" />
                  <p className="text-xs font-semibold text-slate-700">
                    Upload or paste your vacancies
                  </p>
                  <p className="mt-0.5 max-w-xs text-[11px]">
                    Columns supported: title, company, location, salary, description, url, status.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-xs font-semibold text-slate-700 tabular-nums">
                  {previewItems.length} found · {selectedIds.size} selected
                </span>
                {selectableItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (allSelected) {
                        setSelectedIds(new Set());
                      } else {
                        setSelectedIds(new Set(selectableItems.map((i) => i.externalId)));
                      }
                    }}
                    className="text-xs font-semibold text-teal-700 hover:underline"
                  >
                    {allSelected ? 'Deselect all' : 'Select all'}
                  </button>
                )}
              </div>

              {previewItems.map((item) => {
                const dup = isDuplicate(item);
                const checked = !dup && selectedIds.has(item.externalId);
                return (
                  <button
                    key={item.externalId}
                    type="button"
                    disabled={dup}
                    onClick={() => toggleItem(item.externalId)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      dup
                        ? 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-60'
                        : checked
                          ? 'border-teal-500 bg-teal-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                        dup
                          ? 'border-slate-200 bg-slate-200 text-slate-500'
                          : checked
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-300 bg-white'
                      }`}
                    >
                      {(checked || dup) && <Check className="h-3.5 w-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.title}
                        </p>
                        {item.pay && (
                          <span className="shrink-0 text-xs font-semibold text-slate-800 tabular-nums">
                            {item.pay}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        {item.organization && <span>{item.organization}</span>}
                        {item.location && (
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-3 w-3" />
                            {item.location}
                          </span>
                        )}
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {dup ? 'Already added' : item.source}
                        </span>
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || selectedIds.size === 0}
            onClick={() => void handleImportSubmit()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-45"
          >
            {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Import selected ({selectedIds.size})
          </button>
        </div>
      </div>
    </div>
  );
}
