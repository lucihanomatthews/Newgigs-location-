import React, { useMemo, useState } from 'react';
import { Loader2, MessageSquare, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Avatar } from './Avatar';
import type { ChatUser, SavedContact } from '../lib/chatTypes';

interface ContactsViewProps {
  currentUserId: string;
  directoryUsers: ChatUser[];
  savedContacts: SavedContact[];
  loading: boolean;
  onStartChat: (user: ChatUser) => void;
  onAddSavedContact: (name: string, email: string) => Promise<void>;
  onRemoveSavedContact: (email: string) => Promise<void>;
}

export function ContactsView({
  currentUserId,
  directoryUsers,
  savedContacts,
  loading,
  onStartChat,
  onAddSavedContact,
  onRemoveSavedContact,
}: ContactsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const otherUsers = useMemo(
    () =>
      directoryUsers
        .filter((u) => u.id !== currentUserId)
        .sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [directoryUsers, currentUserId]
  );

  const otherUsersByEmail = useMemo(() => {
    const map = new Map<string, ChatUser>();
    for (const u of otherUsers) {
      if (u.email) map.set(u.email.toLowerCase(), u);
    }
    return map;
  }, [otherUsers]);

  // Saved contacts who haven't signed up yet (those who have are matched inside otherUsers)
  const pendingSavedContacts = useMemo(
    () => savedContacts.filter((c) => !otherUsersByEmail.has(c.email.toLowerCase())),
    [savedContacts, otherUsersByEmail]
  );

  const filteredUsers = useMemo(() => {
    if (!normalizedQuery) return otherUsers;
    return otherUsers.filter(
      (u) =>
        u.displayName.toLowerCase().includes(normalizedQuery) ||
        u.email.toLowerCase().includes(normalizedQuery) ||
        (u.statusText || '').toLowerCase().includes(normalizedQuery)
    );
  }, [otherUsers, normalizedQuery]);

  const filteredPending = useMemo(() => {
    if (!normalizedQuery) return pendingSavedContacts;
    return pendingSavedContacts.filter(
      (c) =>
        c.name.toLowerCase().includes(normalizedQuery) ||
        c.email.toLowerCase().includes(normalizedQuery)
    );
  }, [pendingSavedContacts, normalizedQuery]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = contactEmail.trim().toLowerCase();
    const cleanName = contactName.trim() || cleanEmail.split('@')[0];
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormMsg({ type: 'err', text: 'Enter a valid email address.' });
      return;
    }
    setSaving(true);
    setFormMsg(null);
    try {
      await onAddSavedContact(cleanName, cleanEmail);
      setContactName('');
      setContactEmail('');
      setShowAddForm(false);
      setFormMsg({ type: 'ok', text: `${cleanName} added to your contacts.` });
    } catch (err: any) {
      setFormMsg({ type: 'err', text: err?.message || 'Could not save contact.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-white">
      {/* Header & Search */}
      <div className="shrink-0 space-y-3 border-b border-slate-100 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
              Contacts
            </h1>
            <p className="text-xs text-slate-500 tabular-nums">
              {otherUsers.length} {otherUsers.length === 1 ? 'person' : 'people'} available
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setFormMsg(null);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-xs font-semibold text-white transition hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            {showAddForm ? <X className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            {showAddForm ? 'Close' : 'Add'}
          </button>
        </div>

        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search contacts..."
            aria-label="Search contacts"
            className="h-10 w-full rounded-xl bg-slate-100 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-500 outline-none transition focus:bg-slate-200/70 focus:ring-2 focus:ring-teal-600/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear contact search"
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-300/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>

        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5"
          >
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Name (optional)"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
            />
            <input
              type="email"
              required
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="Contact email address"
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-teal-600"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-xs font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save contact
            </button>
          </form>
        )}

        {formMsg && (
          <p
            role="status"
            className={`rounded-xl px-3 py-2 text-xs font-medium ${
              formMsg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-red-50 text-red-700'
            }`}
          >
            {formMsg.text}
          </p>
        )}
      </div>

      {/* Scrollable Directory */}
      <div className="flex-1 overflow-y-auto">
        {loading && otherUsers.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading contacts...
          </div>
        ) : filteredUsers.length === 0 && filteredPending.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Users className="h-6 w-6" />
            </span>
            <p className="text-sm font-semibold text-slate-900">
              {normalizedQuery ? 'No matching contacts' : 'No contacts yet'}
            </p>
            <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-slate-500">
              {normalizedQuery
                ? 'Try a different name or email address.'
                : 'Other people will appear here as soon as they sign up, or add an email above.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredUsers.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => onStartChat(person)}
                className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 active:bg-slate-100"
              >
                <Avatar name={person.displayName} src={person.photoURL} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-slate-900">
                    {person.displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {person.statusText || person.email || 'Available to chat'}
                  </p>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                  <MessageSquare className="h-4 w-4" />
                </span>
              </button>
            ))}

            {filteredPending.length > 0 && (
              <div className="pt-2">
                <p className="px-4 py-2 text-xs font-semibold text-slate-400">
                  Saved emails (not joined yet)
                </p>
                <div className="divide-y divide-slate-100">
                  {filteredPending.map((contact) => (
                    <div
                      key={contact.email}
                      className="flex min-h-[64px] items-center gap-3 px-4 py-2.5"
                    >
                      <Avatar name={contact.name} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {contact.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">{contact.email}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void onRemoveSavedContact(contact.email)}
                        aria-label={`Remove ${contact.name}`}
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
