import React, { useMemo, useState } from 'react';
import { Loader2, MessageSquare, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Avatar } from './Avatar';
import {
  formatConversationTimestamp,
  type ChatUser,
  type ConversationSummary,
  type SavedContact,
} from '../lib/chatTypes';

interface ChatListViewProps {
  currentUserId: string;
  directoryUsers: ChatUser[];
  savedContacts: SavedContact[];
  conversations: ConversationSummary[];
  activePeerId: string | null;
  activeConversationId: string | null;
  loadingUsers: boolean;
  loadingMessages: boolean;
  onStartChat: (user: ChatUser) => void;
  onSelectConversation: (conv: ConversationSummary) => void;
  onAddSavedContact: (name: string, email: string) => Promise<void>;
  onRemoveSavedContact: (email: string) => Promise<void>;
}

export function ChatListView({
  currentUserId,
  directoryUsers,
  savedContacts,
  conversations,
  activePeerId,
  activeConversationId,
  loadingUsers,
  loadingMessages,
  onStartChat,
  onSelectConversation,
  onAddSavedContact,
  onRemoveSavedContact,
}: ChatListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllContacts, setShowAllContacts] = useState(false);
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

  const pendingSavedContacts = useMemo(
    () => savedContacts.filter((c) => !otherUsersByEmail.has(c.email.toLowerCase())),
    [savedContacts, otherUsersByEmail]
  );

  const filteredContacts = useMemo(() => {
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

  const filteredConversations = useMemo(() => {
    if (!normalizedQuery) return conversations;
    return conversations.filter(
      (c) =>
        c.peer.displayName.toLowerCase().includes(normalizedQuery) ||
        c.peer.email.toLowerCase().includes(normalizedQuery) ||
        c.lastMessage.text.toLowerCase().includes(normalizedQuery)
    );
  }, [conversations, normalizedQuery]);

  const unreadByPeerId = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of conversations) {
      if (c.unreadCount > 0) map.set(c.peer.id, c.unreadCount);
    }
    return map;
  }, [conversations]);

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
    <div className="flex h-full flex-col bg-white/80 backdrop-blur-md">
      {/* Header & Search */}
      <div className="shrink-0 space-y-3 border-b border-slate-200/80 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">
              {showAllContacts ? 'All contacts' : 'Chat'}
            </h1>
            <p className="text-xs text-slate-600 tabular-nums">
              {showAllContacts
                ? `${otherUsers.length + pendingSavedContacts.length} total`
                : `${conversations.length} ${conversations.length === 1 ? 'chat' : 'chats'}`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAllContacts((prev) => !prev)}
              aria-label="Show all contacts"
              aria-pressed={showAllContacts}
              title={showAllContacts ? 'Back to Chat view' : 'Show all contacts'}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition ${
                showAllContacts
                  ? 'border-slate-400 bg-slate-200/90 text-black'
                  : 'border-slate-200/90 bg-white/90 text-black hover:bg-slate-100'
              }`}
            >
              <Users className="h-[18px] w-[18px] text-black" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setFormMsg(null);
              }}
              aria-label={showAddForm ? 'Close add contact' : 'Add contact'}
              title={showAddForm ? 'Close' : 'Add contact'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white transition hover:bg-teal-800"
            >
              {showAddForm ? <X className="h-[18px] w-[18px]" /> : <UserPlus className="h-[18px] w-[18px]" />}
            </button>
          </div>
        </div>

        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search contacts or messages..."
            aria-label="Search contacts or messages"
            className="h-10 w-full rounded-xl bg-white/90 pr-9 pl-10 text-sm text-slate-900 placeholder:text-slate-500 border border-slate-200/80 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/70"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>

        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-white/95 p-3.5"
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

      {/* Default Chat View: only contacts the user has chatted with. All Contacts View: every contact. */}
      <div className="flex-1 overflow-y-auto">
        {showAllContacts ? (
          <section>
            <div className="flex items-center justify-between px-4 pt-3 pb-1.5 text-xs font-semibold text-slate-500">
              <span>All contacts</span>
              <button
                type="button"
                onClick={() => setShowAllContacts(false)}
                className="font-medium text-teal-700 hover:underline"
              >
                Back to chats
              </button>
            </div>

            {loadingUsers && otherUsers.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading contacts...
              </div>
            ) : filteredContacts.length === 0 && filteredPending.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <span className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-black">
                  <Users className="h-5 w-5" />
                </span>
                <p className="text-sm font-semibold text-slate-900">
                  {normalizedQuery ? 'No matching contacts' : 'No contacts yet'}
                </p>
                <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-slate-600">
                  {normalizedQuery
                    ? 'Try another name or email address.'
                    : 'People appear here as soon as they sign up, or add an email above.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200/60">
                {filteredContacts.map((person) => {
                  const active = person.id === activePeerId;
                  const unread = unreadByPeerId.get(person.id) || 0;
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => {
                        setShowAllContacts(false);
                        onStartChat(person);
                      }}
                      className={`flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left transition ${
                        active ? 'bg-teal-50/85' : 'hover:bg-white/70 active:bg-slate-100/80'
                      }`}
                    >
                      <Avatar name={person.displayName} src={person.photoURL} size="md" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14.5px] font-semibold text-slate-900">
                          {person.displayName}
                        </p>
                        <p className="truncate text-xs text-slate-600">
                          {person.statusText || person.email || 'Tap to start chat'}
                        </p>
                      </div>
                      {unread > 0 ? (
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-black px-1.5 text-[11px] font-bold text-white tabular-nums">
                          {unread}
                        </span>
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100/90 text-black">
                          <MessageSquare className="h-4 w-4" />
                        </span>
                      )}
                    </button>
                  );
                })}

                {filteredPending.length > 0 && (
                  <div className="pt-1">
                    <p className="px-4 py-1.5 text-[11px] font-medium text-slate-500">
                      Saved emails (not joined yet)
                    </p>
                    {filteredPending.map((contact) => (
                      <div
                        key={contact.email}
                        className="flex min-h-[58px] items-center gap-3 px-4 py-2"
                      >
                        <Avatar name={contact.name} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-900">
                            {contact.name}
                          </p>
                          <p className="truncate text-[11px] text-slate-600">{contact.email}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void onRemoveSavedContact(contact.email)}
                          aria-label={`Remove ${contact.name}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        ) : loadingMessages && conversations.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-16 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Syncing chats...
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-black">
              <MessageSquare className="h-6 w-6" />
            </span>
            <p className="text-sm font-semibold text-slate-900">
              {normalizedQuery ? 'No matching chats' : 'No chats yet'}
            </p>
            <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-slate-600">
              {normalizedQuery
                ? 'Try a different name or keyword.'
                : 'Tap the contacts icon above to pick someone and start chatting.'}
            </p>
            {!normalizedQuery && (
              <button
                type="button"
                onClick={() => setShowAllContacts(true)}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white transition hover:bg-teal-800"
              >
                <Users className="h-3.5 w-3.5" />
                View all contacts
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200/60">
            {filteredConversations.map((conv) => {
              const active = conv.conversationId === activeConversationId;
              const isMine = conv.lastMessage.senderId === currentUserId;
              return (
                <button
                  key={conv.conversationId}
                  type="button"
                  onClick={() => onSelectConversation(conv)}
                  className={`flex min-h-[68px] w-full items-center gap-3 px-4 py-2.5 text-left transition ${
                    active ? 'bg-teal-50/85' : 'hover:bg-white/70 active:bg-slate-100/80'
                  }`}
                >
                  <Avatar name={conv.peer.displayName} src={conv.peer.photoURL} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[14.5px] font-semibold text-slate-900">
                        {conv.peer.displayName}
                      </p>
                      <span
                        className={`shrink-0 text-[11px] tabular-nums ${
                          conv.unreadCount > 0 ? 'font-semibold text-black' : 'text-slate-500'
                        }`}
                      >
                        {formatConversationTimestamp(conv.lastMessage.createdAt)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      <p
                        className={`truncate text-xs ${
                          conv.unreadCount > 0 ? 'font-medium text-slate-900' : 'text-slate-600'
                        }`}
                      >
                        {isMine ? 'You: ' : ''}
                        {conv.lastMessage.text}
                      </p>
                      {conv.unreadCount > 0 && (
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-black px-1.5 text-[11px] font-bold text-white tabular-nums">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
