import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  db,
  onSnapshot,
  type AppAuthUser,
} from '../lib/supabaseData';
import { playBellSound } from '../lib/sounds';
import { isRecordSafe, maskSensitivePrivateText } from '../lib/privacyAndSafety';

export type NotificationKind = 'request' | 'gig' | 'vacancy' | 'seeker' | 'message' | 'business';

export interface AppNotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  subtitle: string;
  targetTab: 'gigs' | 'vacancies' | 'seekers' | 'business';
  createdAt: string;
  unread: boolean;
  seekerListingId?: string;
  peerId?: string;
  peerName?: string;
}

const MAX_NOTIFICATIONS = 30;
const MAX_CLEARED_IDS = 200;

function clearedStorageKey(uid: string): string {
  return `casually_cleared_notifications_${uid}`;
}

function loadClearedIds(uid: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(clearedStorageKey(uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === 'string'));
  } catch {
    return new Set();
  }
}

function saveClearedIds(uid: string, ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const arr = Array.from(ids).slice(-MAX_CLEARED_IDS);
    window.localStorage.setItem(clearedStorageKey(uid), JSON.stringify(arr));
  } catch {
    // Ignore storage quota errors
  }
}

function formatListingCategory(raw: any): string {
  const parts: string[] = [];
  if (typeof raw?.category === 'string' && raw.category.trim()) {
    parts.push(raw.category.trim());
  }
  if (typeof raw?.location === 'string' && raw.location.trim()) {
    parts.push(raw.location.trim());
  }
  return parts.join(' · ');
}

export function useNotifications(user: AppAuthUser | null) {
  const [items, setItems] = useState<AppNotificationItem[]>([]);
  const listingsInitRef = useRef(false);
  const seenListingIdsRef = useRef<Set<string>>(new Set());
  const requestsInitRef = useRef(false);
  const seenRequestStatesRef = useRef<Map<string, string>>(new Map());
  const clearedIdsRef = useRef<Set<string>>(new Set());
  const lastUserIdRef = useRef<string | null>(null);
  const knownItemIdsRef = useRef<Set<string>>(new Set());

  const pushNotifications = useCallback(
    (incoming: AppNotificationItem[], playSound = true) => {
      if (incoming.length === 0) return;
      const freshForSound = incoming.filter(
        (n) => !knownItemIdsRef.current.has(n.id) && !clearedIdsRef.current.has(n.id)
      );
      if (freshForSound.length === 0) return;
      freshForSound.forEach((n) => knownItemIdsRef.current.add(n.id));

      setItems((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const fresh = freshForSound.filter((n) => !existingIds.has(n.id));
        if (fresh.length === 0) return prev;
        return [...fresh, ...prev]
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
          .slice(0, MAX_NOTIFICATIONS);
      });
      if (playSound && freshForSound.length > 0) {
        playBellSound();
      }
    },
    []
  );

  useEffect(() => {
    const uid = user?.uid ?? null;
    if (uid !== lastUserIdRef.current) {
      lastUserIdRef.current = uid;
      listingsInitRef.current = false;
      seenListingIdsRef.current = new Set();
      requestsInitRef.current = false;
      seenRequestStatesRef.current = new Map();
      knownItemIdsRef.current = new Set();
      clearedIdsRef.current = uid ? loadClearedIds(uid) : new Set();
      setItems([]);
    }
    if (!user) return;

    const unsubListings = onSnapshot(collection(db, 'marketListings'), (snap) => {
      const fresh: AppNotificationItem[] = [];
      const isInitial = !listingsInitRef.current;

      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        if (!isRecordSafe(raw)) return;
        const alreadySeen = seenListingIdsRef.current.has(d.id);
        seenListingIdsRef.current.add(d.id);

        if (isInitial || alreadySeen) return;

        const ownerId =
          typeof raw.userId === 'string'
            ? raw.userId
            : typeof raw.user_id === 'string'
              ? raw.user_id
              : '';
        // Skip items the signed-in user just posted themselves
        if (ownerId && ownerId === user.uid) return;

        const type = typeof raw.type === 'string' ? raw.type : '';
        const title =
          typeof raw.title === 'string' && raw.title.trim()
            ? raw.title.trim()
            : '';
        const meta = formatListingCategory(raw);
        const createdAt =
          typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString();

        if (type === 'gig') {
          fresh.push({
            id: `listing-gig-${d.id}`,
            kind: 'gig',
            title: title || 'New GiG posted',
            subtitle: meta || 'New GiG available',
            targetTab: 'gigs',
            createdAt,
            unread: true,
          });
        } else if (
          type === 'vacancy' &&
          String(raw.employmentType || '').toLowerCase() === 'permanent'
        ) {
          fresh.push({
            id: `listing-vacancy-${d.id}`,
            kind: 'vacancy',
            title: title || 'New permanent vacancy',
            subtitle: meta || 'Permanent job vacancy',
            targetTab: 'vacancies',
            createdAt,
            unread: true,
          });
        } else if (type === 'seeker') {
          const seekerName =
            typeof raw.name === 'string' && raw.name.trim()
              ? raw.name.trim()
              : typeof raw.posterName === 'string' && raw.posterName.trim()
                ? raw.posterName.trim()
                : title || 'New seeker joined';
          fresh.push({
            id: `listing-seeker-${d.id}`,
            kind: 'seeker',
            title: seekerName,
            subtitle: meta || 'Joined looking for work',
            targetTab: 'seekers',
            createdAt,
            unread: true,
          });
        } else if (type === 'business') {
          const businessTitle =
            typeof raw.businessName === 'string' && raw.businessName.trim()
              ? raw.businessName.trim()
              : title || 'New business listed';
          fresh.push({
            id: `listing-business-${d.id}`,
            kind: 'business',
            title: businessTitle,
            subtitle: meta || 'New business profile',
            targetTab: 'business',
            createdAt,
            unread: true,
          });
        }
      });

      listingsInitRef.current = true;
      if (fresh.length > 0) {
        pushNotifications(fresh);
      }
    });

    const unsubRequests = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const freshLive: AppNotificationItem[] = [];
      const freshInitial: AppNotificationItem[] = [];
      const isInitial = !requestsInitRef.current;

      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        if (!isRecordSafe(raw)) return;
        const type = typeof raw.type === 'string' ? raw.type : '';

        // Direct inbox messages between Services and Seekers
        if (type === 'direct_message') {
          const prevSeen = seenRequestStatesRef.current.get(d.id);
          seenRequestStatesRef.current.set(d.id, 'dm');
          if (prevSeen !== undefined) return;

          const recipientId = typeof raw.recipientId === 'string' ? raw.recipientId : '';
          if (recipientId !== user.uid) return;

          const notifId = `dm-${d.id}`;
          if (clearedIdsRef.current.has(notifId)) return;

          const alreadyRead = raw.read === true;
          // On initial mount, only surface unread messages so the bell alerts without resurrecting old read chats
          if (isInitial && alreadyRead) return;

          const senderId = typeof raw.senderId === 'string' ? raw.senderId : '';
          const senderName =
            typeof raw.senderName === 'string' && raw.senderName.trim()
              ? raw.senderName.trim()
              : 'New message';
          const seekerListingId =
            typeof raw.seekerListingId === 'string' ? raw.seekerListingId : '';
          const subject = typeof raw.subject === 'string' ? raw.subject.trim() : '';
          const body = typeof raw.body === 'string' ? raw.body.trim() : '';
          const item: AppNotificationItem = {
            id: notifId,
            kind: 'message',
            title: `Message from ${senderName}`,
            subtitle: maskSensitivePrivateText(subject || body) || 'Job opportunity inquiry',
            targetTab: 'seekers',
            createdAt:
              typeof raw.createdAt === 'string'
                ? raw.createdAt
                : new Date().toISOString(),
            unread: true,
            seekerListingId: seekerListingId || undefined,
            peerId: senderId || undefined,
            peerName: senderName,
          };

          if (isInitial) {
            freshInitial.push(item);
          } else {
            freshLive.push(item);
          }
          return;
        }

        if (type !== 'gig_application' && type !== 'vacancy_application') return;

        const status =
          raw.status === 'approved' ||
          raw.status === 'rejected' ||
          raw.status === 'cancelled'
            ? raw.status
            : 'pending';
        const prevStatus = seenRequestStatesRef.current.get(d.id);
        seenRequestStatesRef.current.set(d.id, status);

        if (isInitial) return;

        const ownerId =
          typeof raw.ownerId === 'string'
            ? raw.ownerId
            : typeof raw.owner_id === 'string'
              ? raw.owner_id
              : '';
        const buyerId =
          typeof raw.buyerId === 'string'
            ? raw.buyerId
            : typeof raw.buyer_id === 'string'
              ? raw.buyer_id
              : '';
        const gigTitle =
          typeof raw.gigTitle === 'string' && raw.gigTitle.trim()
            ? raw.gigTitle.trim()
            : type === 'vacancy_application'
              ? 'Permanent Vacancy'
              : 'GiG';
        const applicantName =
          typeof raw.applicantName === 'string' && raw.applicantName.trim()
            ? raw.applicantName.trim()
            : 'Someone';
        const targetTab = type === 'vacancy_application' ? 'vacancies' : 'gigs';
        const createdAt =
          typeof raw.updatedAt === 'string'
            ? raw.updatedAt
            : typeof raw.createdAt === 'string'
              ? raw.createdAt
              : new Date().toISOString();

        // Brand-new incoming request for the owner
        if (prevStatus === undefined && ownerId === user.uid && status === 'pending') {
          freshLive.push({
            id: `req-new-${d.id}`,
            kind: 'request',
            title: `${applicantName} applied`,
            subtitle: gigTitle,
            targetTab,
            createdAt,
            unread: true,
          });
        }

        // Status decision update for the applicant
        if (
          prevStatus !== undefined &&
          prevStatus !== status &&
          (status === 'approved' || status === 'rejected') &&
          buyerId === user.uid
        ) {
          freshLive.push({
            id: `req-status-${d.id}-${status}`,
            kind: 'request',
            title: `Application ${status}`,
            subtitle: gigTitle,
            targetTab,
            createdAt,
            unread: true,
          });
        }

        // Navigation cancelled with reason update for the other person
        if (
          prevStatus !== undefined &&
          prevStatus !== 'cancelled' &&
          status === 'cancelled' &&
          raw.cancelledBy !== user.uid &&
          (ownerId === user.uid || buyerId === user.uid)
        ) {
          const reasonText =
            typeof raw.cancelReason === 'string' ? raw.cancelReason.trim() : '';
          freshLive.push({
            id: `req-cancel-${d.id}`,
            kind: 'request',
            title: `Navigation cancelled`,
            subtitle: reasonText ? `${gigTitle}: ${reasonText}` : gigTitle,
            targetTab: 'gigs',
            createdAt,
            unread: true,
          });
        }
      });

      requestsInitRef.current = true;
      if (freshInitial.length > 0) {
        pushNotifications(freshInitial, false);
      }
      if (freshLive.length > 0) {
        pushNotifications(freshLive, true);
      }
    });

    return () => {
      unsubListings();
      unsubRequests();
    };
  }, [user, pushNotifications]);

  const unreadCount = items.reduce((acc, item) => acc + (item.unread ? 1 : 0), 0);

  const markAllRead = useCallback(() => {
    setItems((prev) =>
      prev.some((n) => n.unread) ? prev.map((n) => ({ ...n, unread: false })) : prev
    );
  }, []);

  const clearSelected = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const toRemove = new Set(ids);
      ids.forEach((id) => clearedIdsRef.current.add(id));
      if (user?.uid) {
        saveClearedIds(user.uid, clearedIdsRef.current);
      }
      setItems((prev) => prev.filter((item) => !toRemove.has(item.id)));
    },
    [user?.uid]
  );

  const clearAll = useCallback(() => {
    setItems((prev) => {
      prev.forEach((item) => clearedIdsRef.current.add(item.id));
      if (user?.uid) {
        saveClearedIds(user.uid, clearedIdsRef.current);
      }
      return [];
    });
  }, [user?.uid]);

  return {
    notifications: items,
    unreadCount,
    markAllRead,
    clearAll,
    clearSelected,
  };
}
