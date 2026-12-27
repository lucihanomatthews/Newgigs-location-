import React, { useMemo, useState } from 'react';
import {
  Building2,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { ImportVacanciesModal } from './ImportVacanciesModal';
import type { ImportableVacancy } from '../lib/vacancyImport';
import {
  formatConversationTimestamp,
  type BoardPost,
  type BoardPostKind,
  type ChatUser,
} from '../lib/chatTypes';

interface BoardViewProps {
  kind: BoardPostKind;
  currentUser: ChatUser | null;
  isGuest?: boolean;
  posts: BoardPost[];
  loading: boolean;
  onSavePost: (
    payload: {
      title: string;
      organization: string;
      location: string;
      pay: string;
      description: string;
      status: 'open' | 'closed';
    },
    existingId?: string
  ) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onMessagePoster: (post: BoardPost) => void;
  onImportVacancies?: (items: ImportableVacancy[]) => Promise<number>;
  onRequireSignIn?: () => void;
}

export function BoardView({
  kind,
  currentUser,
  isGuest = false,
  posts,
  loading,
  onSavePost,
  onDeletePost,
  onMessagePoster,
  onImportVacancies,
  onRequireSignIn,
}: BoardViewProps) {
  const isVacancy = kind === 'vacancy';
  const heading = isVacancy ? 'Vacancies' : 'GiGs';
  const singular = isVacancy ? 'vacancy' : 'gig';
  const EmptyIcon = isVacancy ? Building2 : Zap;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open'>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [organization, setOrganization] = useState('');
  const [location, setLocation] = useState('');
  const [pay, setPay] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'open' | 'closed'>('open');
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (statusFilter === 'open' && post.status !== 'open') return false;
      if (!normalizedQuery) return true;
      return (
        post.title.toLowerCase().includes(normalizedQuery) ||
        post.organization.toLowerCase().includes(normalizedQuery) ||
        post.location.toLowerCase().includes(normalizedQuery) ||
        post.pay.toLowerCase().includes(normalizedQuery) ||
        post.description.toLowerCase().includes(normalizedQuery) ||
        post.posterName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [posts, statusFilter, normalizedQuery]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setOrganization('');
    setLocation('');
    setPay('');
    setDescription('');
    setStatus('open');
    setFormOpen(false);
  };

  const openEditForm = (post: BoardPost) => {
    setEditingId(post.id);
    setTitle(post.title);
    setOrganization(post.organization);
    setLocation(post.location);
    setPay(post.pay);
    setDescription(post.description);
    setStatus(post.status);
    setNotice(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setNotice({ type: 'err', text: 'Title is required.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await onSavePost(
        {
          title: title.trim(),
          organization: organization.trim(),
          location: location.trim(),
          pay: pay.trim(),
          description: description.trim(),
          status,
        },
        editingId || undefined
      );
      resetForm();
      setNotice({
        type: 'ok',
        text: editingId ? `${isVacancy ? 'Vacancy' : 'Gig'} updated.` : `New ${singular} posted.`,
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || `Could not save ${singular}.` });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-transparent">
      {/* Sticky Top Header */}
      <div className="shrink-0 border-b border-slate-300/60 bg-white/82 px-4 pt-4 pb-3 backdrop-blur-md sm:px-6">
        <div className="mx-auto max-w-4xl space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {heading}
              </h1>
              <p className="text-xs text-slate-500 tabular-nums">
                {filteredPosts.length}{' '}
                {filteredPosts.length === 1
                  ? singular
                  : isVacancy
                    ? 'vacancies'
                    : 'gigs'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isVacancy && onImportVacancies && (
                <button
                  type="button"
                  onClick={() => {
                    if (isGuest) {
                      onRequireSignIn?.();
                      return;
                    }
                    setImportOpen(true);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900 transition hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-black" />
                  Import
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isGuest) {
                    onRequireSignIn?.();
                    return;
                  }
                  if (formOpen) {
                    resetForm();
                  } else {
                    setEditingId(null);
                    setNotice(null);
                    setFormOpen(true);
                  }
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs font-semibold text-white transition hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                {formOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {formOpen ? 'Close' : `Post ${singular}`}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="relative block flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search ${heading.toLowerCase()}...`}
                aria-label={`Search ${heading.toLowerCase()}`}
                className="h-10 w-full rounded-xl bg-slate-100 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-500 outline-none transition focus:bg-slate-200/70 focus:ring-2 focus:ring-teal-600/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-300/60"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>

            <div className="grid shrink-0 grid-cols-2 rounded-xl bg-slate-100 p-1 sm:w-[172px]">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`min-h-[32px] rounded-lg text-xs font-medium transition ${
                  statusFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('open')}
                className={`min-h-[32px] rounded-lg text-xs font-medium transition ${
                  statusFilter === 'open'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Open
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-4">
          {notice && (
            <div
              role="status"
              className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                notice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notice">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {formOpen && (
            <form
              onSubmit={handleSubmit}
              className="space-y-3.5 rounded-2xl border border-white/70 bg-white/90 p-5 backdrop-blur-md"
            >
              <h2 className="text-sm font-semibold text-slate-900">
                {editingId ? `Edit ${singular}` : `Post a new ${singular}`}
              </h2>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      isVacancy ? 'e.g. Store Assistant' : 'e.g. Help moving boxes this weekend'
                    }
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {isVacancy ? 'Company / Organization' : 'Category'}
                  </label>
                  <input
                    type="text"
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={isVacancy ? 'e.g. Harbor Books' : 'e.g. Errands, Moving, Cleaning'}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">
                    {isVacancy ? 'Salary / Rate' : 'Pay'}
                  </label>
                  <input
                    type="text"
                    value={pay}
                    onChange={(e) => setPay(e.target.value)}
                    placeholder={isVacancy ? 'e.g. $22/hr' : 'e.g. $45 flat'}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Neighborhood or city"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'open' | 'closed')}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-teal-600"
                  >
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700">Details</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={
                      isVacancy
                        ? 'Key responsibilities, schedule, or how to reach out.'
                        : 'What needs to be done and when.'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {editingId ? 'Save changes' : `Post ${singular}`}
                </button>
              </div>
            </form>
          )}

          {loading && posts.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading {heading.toLowerCase()}...
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/70 bg-white/85 px-6 py-16 text-center backdrop-blur-md">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-black">
                <EmptyIcon className="h-6 w-6" />
              </span>
              <p className="text-sm font-semibold text-slate-900">
                {normalizedQuery
                  ? `No ${heading.toLowerCase()} match your search`
                  : `No ${heading.toLowerCase()} posted yet`}
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                {normalizedQuery
                  ? 'Try a different keyword or switch the filter back to All.'
                  : `Post a ${singular} so people in the chat can reach out directly.`}
              </p>
              {!normalizedQuery && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                  {isVacancy && onImportVacancies && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isGuest) {
                          onRequireSignIn?.();
                          return;
                        }
                        setImportOpen(true);
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                    >
                      <Download className="h-4 w-4" />
                      Import vacancies
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (isGuest) {
                        onRequireSignIn?.();
                        return;
                      }
                      setEditingId(null);
                      setFormOpen(true);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white hover:bg-teal-800"
                  >
                    <Plus className="h-4 w-4" />
                    Post {singular}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredPosts.map((post) => {
                const isMine = Boolean(currentUser && post.userId === currentUser.id);
                return (
                  <article
                    key={post.id}
                    className="flex flex-col rounded-2xl border border-white/70 bg-white/88 p-4 backdrop-blur-md sm:p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-900">
                          {post.title}
                        </h3>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {[post.organization, post.source, post.status === 'closed' ? 'Closed' : 'Open']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      {post.pay && (
                        <span className="shrink-0 text-sm font-bold text-slate-900 tabular-nums">
                          {post.pay}
                        </span>
                      )}
                    </div>

                    {post.description && (
                      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-slate-600">
                        {post.description}
                      </p>
                    )}

                    {post.location && (
                      <p className="mt-2.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{post.location}</span>
                      </p>
                    )}

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar
                          name={post.posterName}
                          src={post.posterPhotoURL}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">
                            {isMine ? 'You' : post.posterName}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            {formatConversationTimestamp(post.createdAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {post.applyUrl && (
                          <a
                            href={post.applyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white transition hover:bg-teal-800 whitespace-nowrap"
                          >
                            Apply
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                        {isMine ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(post)}
                              aria-label={`Edit ${post.title}`}
                              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition hover:bg-slate-100 hover:text-black"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeletePost(post.id)}
                              aria-label={`Delete ${post.title}`}
                              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onMessagePoster(post)}
                            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-900 transition hover:bg-slate-200 whitespace-nowrap"
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-black" />
                            Message
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {importOpen && onImportVacancies && (
        <ImportVacanciesModal
          existingPosts={posts}
          onImport={async (items) => {
            const count = await onImportVacancies(items);
            setNotice({
              type: 'ok',
              text: `Imported ${count} ${count === 1 ? 'vacancy' : 'vacancies'}.`,
            });
            return count;
          }}
          onClose={() => setImportOpen(false)}
        />
      )}
    </div>
  );
}
