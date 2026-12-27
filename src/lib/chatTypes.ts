export type AppTab = 'contacts' | 'chat' | 'profile';

export interface SavedContact {
  email: string;
  name: string;
  userId?: string;
}

export interface ChatUser {
  id: string;
  email: string;
  displayName: string;
  photoURL?: string;
  bio?: string;
  statusText?: string;
  savedContacts?: SavedContact[];
  updatedAt?: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  senderName: string;
  senderPhotoURL?: string;
  text: string;
  status: 'sent' | 'read';
  createdAt: string;
  pending?: boolean;
}

export interface ConversationSummary {
  conversationId: string;
  peer: ChatUser;
  lastMessage: ChatMessage;
  unreadCount: number;
}

export function getConversationId(userA: string, userB: string): string {
  return [userA, userB].sort().join('__');
}

export function getInitials(nameOrEmail: string): string {
  const cleaned = (nameOrEmail || '').trim();
  if (!cleaned) return 'U';
  const base = cleaned.includes('@') ? cleaned.split('@')[0] : cleaned;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return base.slice(0, 2).toUpperCase();
}

const AVATAR_TONES = [
  'bg-teal-100 text-teal-800',
  'bg-sky-100 text-sky-800',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-800',
  'bg-slate-200 text-slate-800',
  'bg-emerald-100 text-emerald-800',
];

export function getAvatarTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function formatMessageTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatConversationTimestamp(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDateDivider(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function normalizeChatUser(id: string, raw: Record<string, any> | null | undefined): ChatUser | null {
  if (!id || !raw) return null;
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  const displayName =
    (typeof raw.displayName === 'string' && raw.displayName.trim()) ||
    (email ? email.split('@')[0] : 'Member');
  const savedContacts: SavedContact[] = Array.isArray(raw.savedContacts)
    ? raw.savedContacts
        .filter((c: any) => c && typeof c.email === 'string' && c.email.trim())
        .map((c: any) => ({
          email: String(c.email).trim().toLowerCase(),
          name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : String(c.email).split('@')[0],
          userId: typeof c.userId === 'string' && c.userId ? c.userId : undefined,
        }))
    : [];

  return {
    id,
    email,
    displayName,
    photoURL: typeof raw.photoURL === 'string' && raw.photoURL ? raw.photoURL : undefined,
    bio: typeof raw.bio === 'string' ? raw.bio : '',
    statusText: typeof raw.statusText === 'string' ? raw.statusText : '',
    savedContacts,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function normalizeChatMessage(id: string, raw: Record<string, any> | null | undefined): ChatMessage | null {
  if (!id || !raw || raw.recordType !== 'chat_message') return null;
  const senderId = typeof raw.clientId === 'string' ? raw.clientId : '';
  const recipientId = typeof raw.serviceProviderId === 'string' ? raw.serviceProviderId : '';
  const conversationId =
    typeof raw.serviceId === 'string' && raw.serviceId
      ? raw.serviceId
      : senderId && recipientId
        ? getConversationId(senderId, recipientId)
        : '';
  const text = typeof raw.text === 'string' ? raw.text : '';
  if (!senderId || !recipientId || !conversationId || !text.trim()) return null;
  return {
    id,
    conversationId,
    senderId,
    recipientId,
    senderName: typeof raw.senderName === 'string' && raw.senderName.trim() ? raw.senderName.trim() : 'Member',
    senderPhotoURL: typeof raw.senderPhotoURL === 'string' && raw.senderPhotoURL ? raw.senderPhotoURL : undefined,
    text,
    status: raw.status === 'read' ? 'read' : 'sent',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  };
}
