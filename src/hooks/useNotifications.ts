import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  db,
  onSnapshot,
  type AppAuthUser,
} from '../lib/supabaseData';
import { playBellSound } from '../lib/sounds';

export type NotificationKind = 'request' | 'gig' | 'vacancy' | 'seeker' | 'message';

export interface AppNotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  subtitle: string;
  targetTab: 'gigs' | 'vacancies' | 'seekers';
  createdAt: string;
  unread: boolean;
}

const MAX_NOTIFICATIONS = 30;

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
  const lastUserIdRef = useRef<string | null>(null);

  const pushNotifications = useCallback((incoming: AppNotificationItem[]) => {
    if (incoming.length === 0) return;
    setItems((prev) => {
      const existingIds = new Set(prev.map((n) => n.id));
      const fresh = incoming.filter((n) => !existingIds.has(n.id));
      if (fresh.length === 0) return prev;
      return [...fresh, ...prev].slice(0, MAX_NOTIFICATIONS);
    });
    playBellSound();
  }, []);

  useEffect(() => {
    const uid = user?.uid ?? null;
    if (uid !== lastUserIdRef.current) {
      lastUserIdRef.current = uid;
      listingsInitRef.current = false;
      seenListingIdsRef.current = new Set();
      requestsInitRef.current = false;
      seenRequestStatesRef.current = new Map();
      setItems([]);
    }
    if (!user) return;

    const unsubListings = onSnapshot(collection(db, 'marketListings'), (snap) => {
      const fresh: AppNotificationItem[] = [];
      const isInitial = !listingsInitRef.current;

      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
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
        }
      });

      listingsInitRef.current = true;
      if (fresh.length > 0) {
        pushNotifications(fresh);
      }
    });

    const unsubRequests = onSnapshot(collection(db, 'marketRequests'), (snap) => {
      const fresh: AppNotificationItem[] = [];
      const isInitial = !requestsInitRef.current;

      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        const type = typeof raw.type === 'string' ? raw.type : '';

        // Direct inbox messages from Services to Seekers
        if (type === 'direct_message') {
          const prevSeen = seenRequestStatesRef.current.get(d.id);
          seenRequestStatesRef.current.set(d.id, 'dm');
          if (isInitial || prevSeen !== undefined) return;

          const recipientId = typeof raw.recipientId === 'string' ? raw.recipientId : '';
          if (recipientId !== user.uid) return;

          const senderName =
            typeof raw.senderName === 'string' && raw.senderName.trim()
              ? raw.senderName.trim()
              : 'New message';
          const subject = typeof raw.subject === 'string' ? raw.subject.trim() : '';
          const body = typeof raw.body === 'string' ? raw.body.trim() : '';
          fresh.push({
            id: `dm-${d.id}`,
            kind: 'message',
            title: `Message from ${senderName}`,
            subtitle: subject || body || 'Job opportunity inquiry',
            targetTab: 'seekers',
            createdAt:
              typeof raw.createdAt === 'string'
                ? raw.createdAt
                : new Date().toISOString(),
            unread: true,
          });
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
          fresh.push({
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
          fresh.push({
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
          fresh.push({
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
      if (fresh.length > 0) {
        pushNotifications(fresh);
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

  const clearAll = useCallback(() => {
    setItems([]);
  }, []);

  return {
    notifications: items,
    unreadCount,
    markAllRead,
    clearAll,
  };
}
