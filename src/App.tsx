import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Bell, Building2, MessageSquare, User, Zap } from 'lucide-react';
import { checkSupabaseConnection } from './lib/supabase';
import { playSound } from './lib/sound';
import { stopLadyVoice } from './lib/voice';
import {
  collection,
  db,
  deleteDoc,
  doc,
  onAuthStateChanged,
  onSnapshot,
  setDoc,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  updateDoc,
  type AppAuthUser,
} from './lib/supabaseData';
import {
  getConversationId,
  normalizeBoardPost,
  normalizeChatMessage,
  normalizeChatUser,
  normalizeGigRequest,
  type AppTab,
  type BoardPost,
  type BoardPostKind,
  type ChatMessage,
  type ChatUser,
  type ConversationSummary,
  type GigRequest,
  type SavedContact,
} from './lib/chatTypes';
import { AuthScreen } from './components/AuthScreen';
import { ChatListView } from './components/ChatListView';
import { ChatThreadView } from './components/ChatThreadView';
import { BoardView } from './components/BoardView';
import { GigsMarketplaceView } from './components/GigsMarketplaceView';
import { GigRequestPopup } from './components/GigRequestPopup';
import { CancelNavModal } from './components/CancelNavModal';
import { NotificationsView } from './components/NotificationsView';
import { OsmNavigationMap } from './components/OsmNavigationMap';
import { ProfileView } from './components/ProfileView';
import { ToolsWallpaper } from './components/ToolsWallpaper';
import type { ImportableVacancy } from './lib/vacancyImport';

export default function App() {
  // Supabase connection check
  const [connStatus, setConnStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [connError, setConnError] = useState('');
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);

  // Auth state
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [skippedAuth, setSkippedAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [signupName, setSignupName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Navigation state
  const [activeTab, setActiveTab] = useState<AppTab>('chat');
  const [activePeerId, setActivePeerId] = useState<string | null>(null);

  // Live Supabase data
  const [directoryUsers, setDirectoryUsers] = useState<ChatUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [optimisticMessages, setOptimisticMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);
  const [boardPosts, setBoardPosts] = useState<BoardPost[]>([]);
  const [loadingBoardPosts, setLoadingBoardPosts] = useState(true);
  const [gigRequests, setGigRequests] = useState<GigRequest[]>([]);
  const [activeNavRequest, setActiveNavRequest] = useState<GigRequest | null>(null);
  const [isMapMinimized, setIsMapMinimized] = useState(false);
  const [cancelTargetRequest, setCancelTargetRequest] = useState<GigRequest | null>(null);
  const [cancelNotice, setCancelNotice] = useState<GigRequest | null>(null);
  const [dismissedPopupIds, setDismissedPopupIds] = useState<string[]>([]);

  const syncedProfileUidRef = useRef<string | null>(null);
  const pendingSignupNameRef = useRef<string>('');
  const markedReadIdsRef = useRef<Set<string>>(new Set());
  const prevRequestStatusRef = useRef<Map<string, string>>(new Map());
  const hydratedRequestsRef = useRef(false);
  const activeNavRequestIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeNavRequestIdRef.current = activeNavRequest?.id || null;
  }, [activeNavRequest]);

  const verifyConnection = useCallback(async () => {
    setConnStatus('checking');
    setConnError('');
    setMissingEnvVars([]);
    const result = await checkSupabaseConnection();
    if (result.connected) {
      setConnStatus('connected');
    } else {
      setConnStatus('error');
      setMissingEnvVars(result.missingEnvVars || []);
      setConnError(result.error || 'Could not connect to Supabase.');
    }
  }, []);

  useEffect(() => {
    void verifyConnection();
    const unsub = onAuthStateChanged(null, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, [verifyConnection]);

  // Play a crisp subtle sound when clicking any interactive icon, button, or feature
  useEffect(() => {
    const handleGlobalClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const interactive = target.closest(
        'button, a, [role="button"], select, summary, input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"]'
      ) as HTMLElement | null;
      if (!interactive) return;
      if ((interactive as HTMLButtonElement).disabled) return;
      if (interactive.dataset.sound === 'none') return;
      const variant = interactive.dataset.sound === 'nav' ? 'nav' : 'tap';
      playSound(variant);
    };
    document.addEventListener('click', handleGlobalClick, true);
    return () => document.removeEventListener('click', handleGlobalClick, true);
  }, []);

  // Ensure the signed-in user has a profile record in `public.users`
  useEffect(() => {
    if (!user) {
      syncedProfileUidRef.current = null;
      markedReadIdsRef.current.clear();
      prevRequestStatusRef.current.clear();
      hydratedRequestsRef.current = false;
      setActivePeerId(null);
      setActiveNavRequest(null);
      setIsMapMinimized(false);
      setCancelTargetRequest(null);
      setCancelNotice(null);
      setDismissedPopupIds([]);
      setGigRequests([]);
      setOptimisticMessages([]);
      return;
    }
    if (syncedProfileUidRef.current === user.uid) return;
    syncedProfileUidRef.current = user.uid;

    const chosenName =
      pendingSignupNameRef.current.trim() ||
      user.displayName?.trim() ||
      user.email.split('@')[0] ||
      'Member';
    pendingSignupNameRef.current = '';

    void setDoc(
      doc(db, 'users', user.uid),
      {
        email: user.email,
        displayName: chosenName,
        ...(user.photoURL ? { photoURL: user.photoURL } : {}),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    ).catch(() => {
      // Non-fatal; user can still update their profile manually.
    });
  }, [user]);

  // Subscribe live to `users` table for Contacts & Profiles
  useEffect(() => {
    if (!user) {
      setDirectoryUsers([]);
      setLoadingUsers(false);
      return;
    }
    setLoadingUsers(true);
    const unsub = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list: ChatUser[] = [];
        const seen = new Set<string>();
        for (const d of snap.docs) {
          if (seen.has(d.id)) continue;
          const normalized = normalizeChatUser(d.id, d.data());
          if (normalized) {
            seen.add(d.id);
            list.push(normalized);
          }
        }
        setDirectoryUsers(list);
        setLoadingUsers(false);
      },
      () => {
        setLoadingUsers(false);
      }
    );
    return () => unsub();
  }, [user]);

  // Subscribe live to chat messages AND gig requests stored in `hire_requests`
  useEffect(() => {
    if (!user) {
      setMessages([]);
      setGigRequests([]);
      setLoadingMessages(false);
      return;
    }
    setLoadingMessages(true);
    const unsub = onSnapshot(
      collection(db, 'hireRequests'),
      (snap) => {
        const byId = new Map<string, ChatMessage>();
        const reqsById = new Map<string, GigRequest>();
        for (const d of snap.docs) {
          const data = d.data();
          const msg = normalizeChatMessage(d.id, data);
          if (msg && (msg.senderId === user.uid || msg.recipientId === user.uid)) {
            byId.set(msg.id, msg);
            continue;
          }
          const req = normalizeGigRequest(d.id, data);
          if (req && (req.requesterId === user.uid || req.ownerId === user.uid)) {
            reqsById.set(req.id, req);
          }
        }
        const sorted = Array.from(byId.values()).sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        );
        const sortedReqs = Array.from(reqsById.values()).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );

        // Auto-open OpenStreetMap navigation when accepted, and notify + close when cancelled by the other party
        if (hydratedRequestsRef.current) {
          for (const req of sortedReqs) {
            const prevStatus = prevRequestStatusRef.current.get(req.id);
            if (
              req.requesterId === user.uid &&
              req.status === 'accepted' &&
              prevStatus !== 'accepted'
            ) {
              playSound('success');
              setIsMapMinimized(false);
              setActiveNavRequest(req);
            } else if (
              req.status === 'cancelled' &&
              prevStatus === 'accepted' &&
              req.cancelledBy &&
              req.cancelledBy !== user.uid
            ) {
              if (activeNavRequestIdRef.current === req.id) {
                stopLadyVoice();
                setActiveNavRequest(null);
                setIsMapMinimized(false);
              }
              playSound('tap');
              setCancelNotice(req);
            }
          }
        } else {
          hydratedRequestsRef.current = true;
        }
        const nextStatusMap = new Map<string, string>();
        for (const req of sortedReqs) {
          nextStatusMap.set(req.id, req.status);
        }
        prevRequestStatusRef.current = nextStatusMap;

        setMessages(sorted);
        setGigRequests(sortedReqs);
        setOptimisticMessages((prev) => prev.filter((opt) => !byId.has(opt.id)));
        setLoadingMessages(false);
      },
      () => {
        setLoadingMessages(false);
      }
    );
    return () => unsub();
  }, [user]);

  // Subscribe live to `services` table for Vacancies & GiGs (readable by guests too)
  useEffect(() => {
    if (!user && !skippedAuth) {
      setBoardPosts([]);
      setLoadingBoardPosts(false);
      return;
    }
    setLoadingBoardPosts(true);
    const unsub = onSnapshot(
      collection(db, 'services'),
      (snap) => {
        const list: BoardPost[] = [];
        const seen = new Set<string>();
        for (const d of snap.docs) {
          if (seen.has(d.id)) continue;
          const post = normalizeBoardPost(d.id, d.data());
          if (post) {
            seen.add(d.id);
            list.push(post);
          }
        }
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setBoardPosts(list);
        setLoadingBoardPosts(false);
      },
      () => {
        setLoadingBoardPosts(false);
      }
    );
    return () => unsub();
  }, [user, skippedAuth]);

  // Combine confirmed server messages + pending optimistic messages idempotently
  const allMessages = useMemo(() => {
    const byId = new Map<string, ChatMessage>();
    for (const m of messages) byId.set(m.id, m);
    for (const opt of optimisticMessages) {
      if (!byId.has(opt.id)) byId.set(opt.id, opt);
    }
    return Array.from(byId.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }, [messages, optimisticMessages]);

  const usersById = useMemo(() => {
    const map = new Map<string, ChatUser>();
    for (const u of directoryUsers) map.set(u.id, u);
    return map;
  }, [directoryUsers]);

  const currentProfile: ChatUser | null = useMemo(() => {
    if (!user) return null;
    const existing = usersById.get(user.uid);
    if (existing) return existing;
    return {
      id: user.uid,
      email: user.email,
      displayName: user.displayName || user.email.split('@')[0] || 'Member',
      photoURL: user.photoURL,
      bio: '',
      statusText: '',
      savedContacts: [],
    };
  }, [user, usersById]);

  const conversations: ConversationSummary[] = useMemo(() => {
    if (!user) return [];
    const grouped = new Map<string, { peerId: string; lastMessage: ChatMessage; unreadCount: number }>();

    for (const msg of allMessages) {
      const peerId = msg.senderId === user.uid ? msg.recipientId : msg.senderId;
      const existing = grouped.get(msg.conversationId);
      const isUnread = msg.recipientId === user.uid && msg.status !== 'read';
      if (!existing) {
        grouped.set(msg.conversationId, {
          peerId,
          lastMessage: msg,
          unreadCount: isUnread ? 1 : 0,
        });
      } else {
        const latest =
          msg.createdAt >= existing.lastMessage.createdAt ? msg : existing.lastMessage;
        grouped.set(msg.conversationId, {
          peerId,
          lastMessage: latest,
          unreadCount: existing.unreadCount + (isUnread ? 1 : 0),
        });
      }
    }

    const list: ConversationSummary[] = [];
    grouped.forEach((entry, conversationId) => {
      const knownPeer = usersById.get(entry.peerId);
      const peer: ChatUser = knownPeer || {
        id: entry.peerId,
        email: '',
        displayName:
          entry.lastMessage.senderId === entry.peerId
            ? entry.lastMessage.senderName
            : 'Contact',
        photoURL:
          entry.lastMessage.senderId === entry.peerId
            ? entry.lastMessage.senderPhotoURL
            : undefined,
      };
      list.push({
        conversationId,
        peer,
        lastMessage: entry.lastMessage,
        unreadCount: entry.unreadCount,
      });
    });

    return list.sort((a, b) => b.lastMessage.createdAt.localeCompare(a.lastMessage.createdAt));
  }, [user, allMessages, usersById]);

  const totalUnreadCount = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations]
  );

  const pendingIncomingGigRequests = useMemo(
    () =>
      user
        ? gigRequests.filter((r) => r.ownerId === user.uid && r.status === 'pending')
        : [],
    [gigRequests, user]
  );

  const pendingIncomingGigRequestsCount = pendingIncomingGigRequests.length;

  const popupGigRequest = useMemo(
    () =>
      pendingIncomingGigRequests.find((r) => !dismissedPopupIds.includes(r.id)) || null,
    [pendingIncomingGigRequests, dismissedPopupIds]
  );

  const vacancyPosts = useMemo(
    () => boardPosts.filter((p) => p.kind === 'vacancy'),
    [boardPosts]
  );

  const gigPosts = useMemo(
    () => boardPosts.filter((p) => p.kind === 'gig'),
    [boardPosts]
  );

  const activeConversationId = useMemo(
    () => (user && activePeerId ? getConversationId(user.uid, activePeerId) : null),
    [user, activePeerId]
  );

  const activePeer: ChatUser | null = useMemo(() => {
    if (!activePeerId) return null;
    const fromDir = usersById.get(activePeerId);
    if (fromDir) return fromDir;
    const fromConv = conversations.find((c) => c.peer.id === activePeerId)?.peer;
    return fromConv || null;
  }, [activePeerId, usersById, conversations]);

  const activeThreadMessages = useMemo(() => {
    if (!activeConversationId) return [];
    return allMessages.filter((m) => m.conversationId === activeConversationId);
  }, [allMessages, activeConversationId]);

  // Mark incoming messages as read when their conversation is open
  useEffect(() => {
    if (!user || !activeConversationId || activeTab !== 'chat') return;
    const toMark = messages.filter(
      (m) =>
        m.conversationId === activeConversationId &&
        m.recipientId === user.uid &&
        m.status !== 'read' &&
        !markedReadIdsRef.current.has(m.id)
    );
    if (toMark.length === 0) return;

    for (const m of toMark) {
      markedReadIdsRef.current.add(m.id);
      void updateDoc(doc(db, 'hireRequests', m.id), {
        status: 'read',
        readAt: new Date().toISOString(),
      }).catch(() => {
        markedReadIdsRef.current.delete(m.id);
      });
    }
  }, [user, activeConversationId, activeTab, messages]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        await signInWithEmailPassword(null, email, password);
        setPassword('');
      } else {
        pendingSignupNameRef.current = signupName.trim();
        const res = await signUpWithEmailPassword(null, email, password);
        if (res.alreadyRegistered) {
          setAuthMessage({
            type: 'err',
            text: 'An account with this email already exists. Switch to Sign in.',
          });
        } else if (res.needsEmailConfirmation) {
          setPassword('');
          setAuthMessage({
            type: 'ok',
            text: 'Account created. Check your email to confirm your address.',
          });
        } else {
          setPassword('');
        }
      }
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Authentication failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      await signInWithGoogleOAuth();
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Google sign-in failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      await signOutUser(null);
      setEmail('');
      setPassword('');
      setSignupName('');
      setActivePeerId(null);
      setActiveTab('chat');
      setSkippedAuth(false);
      setAuthMode('signup');
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const openSignInScreen = (reason?: string) => {
    setSkippedAuth(false);
    setAuthMode('signup');
    if (reason) {
      setAuthMessage({ type: 'err', text: reason });
    }
  };

  const handleStartChat = (peer: ChatUser) => {
    setActivePeerId(peer.id);
    setActiveTab('chat');
  };

  const handleSendMessage = async (text: string) => {
    if (!user || !activePeer || !currentProfile) return;
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const createdAt = new Date().toISOString();
    const conversationId = getConversationId(user.uid, activePeer.id);

    const optimistic: ChatMessage = {
      id,
      conversationId,
      senderId: user.uid,
      recipientId: activePeer.id,
      senderName: currentProfile.displayName,
      senderPhotoURL: currentProfile.photoURL,
      text,
      status: 'sent',
      createdAt,
      pending: true,
    };

    setOptimisticMessages((prev) => [...prev, optimistic]);
    playSound('send');
    try {
      await setDoc(doc(db, 'hireRequests', id), {
        recordType: 'chat_message',
        serviceId: conversationId,
        clientId: user.uid,
        serviceProviderId: activePeer.id,
        senderName: currentProfile.displayName,
        ...(currentProfile.photoURL ? { senderPhotoURL: currentProfile.photoURL } : {}),
        text,
        status: 'sent',
        createdAt,
      });
    } catch (err) {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== id));
      throw err;
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    await deleteDoc(doc(db, 'hireRequests', messageId));
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    bio: string;
    statusText: string;
    photoURL?: string;
  }) => {
    if (!user) return;
    await setDoc(
      doc(db, 'users', user.uid),
      {
        email: user.email,
        displayName: updates.displayName,
        bio: updates.bio,
        statusText: updates.statusText,
        ...(updates.photoURL ? { photoURL: updates.photoURL } : {}),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  };

  const handleAddSavedContact = async (name: string, contactEmail: string) => {
    if (!user || !currentProfile) return;
    const cleanEmail = contactEmail.trim().toLowerCase();
    const existing = currentProfile.savedContacts || [];
    if (existing.some((c) => c.email.toLowerCase() === cleanEmail)) {
      throw new Error('This email is already in your contacts.');
    }
    const next: SavedContact[] = [...existing, { name, email: cleanEmail }];
    await setDoc(
      doc(db, 'users', user.uid),
      { savedContacts: next, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  };

  const handleRemoveSavedContact = async (contactEmail: string) => {
    if (!user || !currentProfile) return;
    const target = contactEmail.trim().toLowerCase();
    const next = (currentProfile.savedContacts || []).filter(
      (c) => c.email.toLowerCase() !== target
    );
    await setDoc(
      doc(db, 'users', user.uid),
      { savedContacts: next, updatedAt: new Date().toISOString() },
      { merge: true }
    );
  };

  const handleSaveBoardPost = async (
    kind: BoardPostKind,
    payload: {
      title: string;
      organization: string;
      location: string;
      destLat?: number;
      destLng?: number;
      pay: string;
      whenText?: string;
      images?: string[];
      description: string;
      status: 'open' | 'closed';
    },
    existingId?: string
  ) => {
    if (!user || !currentProfile) return;
    const now = new Date().toISOString();
    const docId =
      existingId ||
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `post_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`);

    await setDoc(
      doc(db, 'services', docId),
      {
        recordType: kind === 'gig' ? 'casual_gig' : 'vacancy',
        userId: user.uid,
        posterName: currentProfile.displayName,
        posterEmail: currentProfile.email,
        ...(currentProfile.photoURL ? { posterPhotoURL: currentProfile.photoURL } : {}),
        title: payload.title,
        organization: payload.organization,
        ...(kind === 'gig' ? { category: payload.organization } : {}),
        location: payload.location,
        destLat: typeof payload.destLat === 'number' ? payload.destLat : null,
        destLng: typeof payload.destLng === 'number' ? payload.destLng : null,
        pay: payload.pay,
        ...(payload.whenText !== undefined ? { whenText: payload.whenText } : {}),
        ...(payload.images !== undefined ? { images: payload.images } : {}),
        description: payload.description,
        status: payload.status,
        ...(existingId ? {} : { createdAt: now }),
        updatedAt: now,
      },
      { merge: Boolean(existingId) }
    );
  };

  const handleDeleteBoardPost = async (postId: string) => {
    await deleteDoc(doc(db, 'services', postId));
  };

  const handleImportVacancies = async (items: ImportableVacancy[]): Promise<number> => {
    if (!user || !currentProfile) {
      openSignInScreen('Sign in or create an account to import vacancies.');
      return 0;
    }
    const now = new Date().toISOString();
    let count = 0;

    for (const item of items) {
      const safeKey = item.externalId
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '_')
        .slice(0, 72);
      const docId = safeKey
        ? `imp_vac_${safeKey}`
        : `imp_vac_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

      await setDoc(doc(db, 'services', docId), {
        recordType: 'vacancy',
        userId: user.uid,
        posterName: currentProfile.displayName,
        posterEmail: currentProfile.email,
        ...(currentProfile.photoURL ? { posterPhotoURL: currentProfile.photoURL } : {}),
        title: item.title,
        organization: item.organization,
        location: item.location,
        pay: item.pay,
        description: item.description,
        ...(item.applyUrl ? { applyUrl: item.applyUrl } : {}),
        source: item.source,
        externalId: item.externalId,
        status: item.status === 'closed' ? 'closed' : 'open',
        createdAt: item.createdAt || now,
        updatedAt: now,
      });
      count++;
    }

    playSound('success');
    return count;
  };

  const handleRequestGig = async (post: BoardPost) => {
    if (!user || !currentProfile) {
      openSignInScreen('Sign in or create an account to request this gig.');
      return;
    }
    if (!post.userId || post.userId === user.uid) return;
    const existing = gigRequests.find(
      (r) => r.gigId === post.id && r.requesterId === user.uid
    );
    const reqId = existing ? existing.id : `greq_${post.id}_${user.uid}`;
    const now = new Date().toISOString();
    await setDoc(doc(db, 'hireRequests', reqId), {
      recordType: 'gig_request',
      serviceId: post.id,
      serviceProviderId: post.userId,
      clientId: user.uid,
      gigTitle: post.title,
      gigLocation: post.location,
      gigPay: post.pay,
      ownerName: post.posterName,
      ...(post.posterPhotoURL ? { ownerPhotoURL: post.posterPhotoURL } : {}),
      requesterName: currentProfile.displayName,
      ...(currentProfile.photoURL ? { requesterPhotoURL: currentProfile.photoURL } : {}),
      ...(typeof post.destLat === 'number' && typeof post.destLng === 'number'
        ? { destLat: post.destLat, destLng: post.destLng }
        : {}),
      status: 'pending',
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    playSound('success');
  };

  const handleCancelGigRequest = async (requestId: string) => {
    await deleteDoc(doc(db, 'hireRequests', requestId));
  };

  const handleRespondGigRequest = async (
    request: GigRequest,
    status: 'accepted' | 'declined'
  ) => {
    const now = new Date().toISOString();
    const matchingGig = boardPosts.find((p) => p.id === request.gigId);
    const destLat =
      typeof matchingGig?.destLat === 'number' ? matchingGig.destLat : request.destLat;
    const destLng =
      typeof matchingGig?.destLng === 'number' ? matchingGig.destLng : request.destLng;

    await updateDoc(doc(db, 'hireRequests', request.id), {
      status,
      ...(matchingGig?.location ? { gigLocation: matchingGig.location } : {}),
      ...(typeof destLat === 'number' && typeof destLng === 'number'
        ? { destLat, destLng }
        : {}),
      ...(status === 'accepted' ? { acceptedAt: now } : {}),
      updatedAt: now,
    });
    if (status === 'accepted') {
      playSound('success');
    }
  };

  const handleCancelNavigation = async (request: GigRequest, reason: string) => {
    if (!user || !currentProfile) return;
    const now = new Date().toISOString();
    const otherPeerId = user.uid === request.ownerId ? request.requesterId : request.ownerId;
    const cleanReason = reason.trim();

    await updateDoc(doc(db, 'hireRequests', request.id), {
      status: 'cancelled',
      cancelledBy: user.uid,
      cancelledByName: currentProfile.displayName,
      cancelReason: cleanReason,
      cancelledAt: now,
      updatedAt: now,
    });

    // Also deliver the cancellation reason directly to the other party's chat thread
    const msgId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const conversationId = getConversationId(user.uid, otherPeerId);
    await setDoc(doc(db, 'hireRequests', msgId), {
      recordType: 'chat_message',
      serviceId: conversationId,
      clientId: user.uid,
      serviceProviderId: otherPeerId,
      senderName: currentProfile.displayName,
      ...(currentProfile.photoURL ? { senderPhotoURL: currentProfile.photoURL } : {}),
      text: `Cancelled navigation for "${request.gigTitle}". Reason: ${cleanReason}`,
      status: 'sent',
      createdAt: now,
    });

    if (activeNavRequest?.id === request.id) {
      stopLadyVoice();
      setActiveNavRequest(null);
      setIsMapMinimized(false);
    }
  };

  const handleMessagePoster = (post: BoardPost) => {
    if (!user) {
      openSignInScreen('Sign in or create an account to message this poster.');
      return;
    }
    if (!post.userId || post.userId === user.uid) return;
    setActivePeerId(post.userId);
    setActiveTab('chat');
  };

  if (!authReady) {
    return (
      <>
        <ToolsWallpaper />
        <div className="relative z-10 flex h-dvh items-center justify-center text-sm font-medium text-slate-700">
          Loading...
        </div>
      </>
    );
  }

  if ((!user || !currentProfile) && !skippedAuth) {
    return (
      <>
        <ToolsWallpaper />
        <AuthScreen
          authMode={authMode}
          displayName={signupName}
          email={email}
          password={password}
          authBusy={authBusy}
          authMessage={authMessage}
          connStatus={connStatus}
          connError={connError}
          missingEnvVars={missingEnvVars}
          onModeChange={(mode) => {
            setAuthMode(mode);
            setAuthMessage(null);
          }}
          onDisplayNameChange={setSignupName}
          onEmailChange={setEmail}
          onPasswordChange={setPassword}
          onSubmit={handleAuthSubmit}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onSkip={() => {
            setSkippedAuth(true);
            setActiveTab('gigs');
          }}
        />
      </>
    );
  }

  // On mobile, hide bottom menu bar while actively inside a chat thread so the composer owns the thumb zone.
  const hideBottomBarOnMobile = activeTab === 'chat' && Boolean(activePeer) && Boolean(user);

  const navItems: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'notifications', label: 'Alerts', icon: Bell, badge: totalUnreadCount + pendingIncomingGigRequestsCount },
    { id: 'chat', label: 'Chat', icon: MessageSquare, badge: totalUnreadCount },
    { id: 'gigs', label: 'GiGs', icon: Zap, badge: pendingIncomingGigRequestsCount },
    { id: 'vacancies', label: 'Vacancies', icon: Building2 },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const renderGuestGate = (title: string, description: string, Icon: React.ComponentType<{ className?: string }>) => (
    <div className="flex h-full flex-col items-center justify-center bg-transparent px-6 text-center">
      <div className="flex max-w-sm flex-col items-center rounded-3xl border border-white/70 bg-white/86 px-7 py-10 backdrop-blur-md">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-black">
          <Icon className="h-7 w-7" />
        </span>
        <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">{title}</h2>
        <p className="mt-1.5 text-sm text-slate-600">{description}</p>
        <button
          type="button"
          onClick={() => openSignInScreen()}
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-6 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Sign up or sign in
        </button>
      </div>
    </div>
  );

  return (
    <>
      <ToolsWallpaper />
      <div className="relative z-10 flex h-dvh w-full flex-col overflow-hidden bg-transparent">
      {/* Main Content Area */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {activeTab === 'profile' ? (
          <main className="min-w-0 flex-1 overflow-hidden">
            {user && currentProfile ? (
              <ProfileView
                authUser={user}
                profile={currentProfile}
                authBusy={authBusy}
                onSaveProfile={handleSaveProfile}
                onSignOut={() => void handleSignOut()}
              />
            ) : (
              renderGuestGate(
                'Your profile',
                'Create an account or sign in to personalize your profile and upload a photo.',
                User
              )
            )}
          </main>
        ) : activeTab === 'gigs' ? (
          <main className="min-w-0 flex-1 overflow-hidden">
            <GigsMarketplaceView
              currentUser={currentProfile}
              isGuest={!user}
              posts={gigPosts}
              gigRequests={gigRequests}
              loading={loadingBoardPosts}
              onSaveGig={(payload, existingId) => handleSaveBoardPost('gig', payload, existingId)}
              onDeleteGig={handleDeleteBoardPost}
              onMessagePoster={handleMessagePoster}
              onRequestGig={handleRequestGig}
              onCancelGigRequest={handleCancelGigRequest}
              onRespondGigRequest={handleRespondGigRequest}
              onOpenNavigation={(req) => {
                setIsMapMinimized(false);
                setActiveNavRequest(req);
              }}
              onRequestCancel={(req) => setCancelTargetRequest(req)}
              onRequireSignIn={() =>
                openSignInScreen('Sign in or create an account to post a casual gig.')
              }
            />
          </main>
        ) : activeTab === 'vacancies' ? (
          <main className="min-w-0 flex-1 overflow-hidden">
            <BoardView
              kind="vacancy"
              currentUser={currentProfile}
              isGuest={!user}
              posts={vacancyPosts}
              loading={loadingBoardPosts}
              onSavePost={(payload, existingId) => handleSaveBoardPost('vacancy', payload, existingId)}
              onDeletePost={handleDeleteBoardPost}
              onMessagePoster={handleMessagePoster}
              onImportVacancies={handleImportVacancies}
              onRequireSignIn={() =>
                openSignInScreen('Sign in or create an account to post a vacancy.')
              }
            />
          </main>
        ) : !user || !currentProfile ? (
          <main className="min-w-0 flex-1 overflow-hidden">
            {activeTab === 'notifications'
              ? renderGuestGate(
                  'Notifications',
                  'Sign in or create an account to receive alerts for messages, GiGs, and Vacancies.',
                  Bell
                )
              : renderGuestGate(
                  'Chat',
                  'Sign in or create an account to see your contacts and send live messages.',
                  MessageSquare
                )}
          </main>
        ) : activeTab === 'notifications' ? (
          <main className="min-w-0 flex-1 overflow-hidden">
            <NotificationsView
              currentUserId={user.uid}
              conversations={conversations}
              boardPosts={boardPosts}
              gigRequests={gigRequests}
              onOpenChat={(peerId) => {
                setActivePeerId(peerId);
                setActiveTab('chat');
              }}
              onOpenBoard={(kind) => {
                setActiveTab(kind === 'gig' ? 'gigs' : 'vacancies');
              }}
              onRespondGigRequest={handleRespondGigRequest}
              onOpenNavigation={(req) => {
                setIsMapMinimized(false);
                setActiveNavRequest(req);
              }}
              onRequestCancel={(req) => setCancelTargetRequest(req)}
            />
          </main>
        ) : (
          <>
            {/* Left List Pane: Contacts FIRST, then Recent Chats */}
            <aside
              className={`min-h-0 w-full shrink-0 border-r border-slate-300/60 bg-transparent lg:w-[360px] ${
                activeTab === 'chat' && activePeer ? 'hidden lg:block' : 'block'
              }`}
            >
              <ChatListView
                currentUserId={user.uid}
                directoryUsers={directoryUsers}
                savedContacts={currentProfile.savedContacts || []}
                conversations={conversations}
                activePeerId={activePeerId}
                activeConversationId={activeConversationId}
                loadingUsers={loadingUsers}
                loadingMessages={loadingMessages}
                onStartChat={handleStartChat}
                onSelectConversation={(conv) => setActivePeerId(conv.peer.id)}
                onAddSavedContact={handleAddSavedContact}
                onRemoveSavedContact={handleRemoveSavedContact}
              />
            </aside>

            {/* Right Thread Pane */}
            <main
              className={`min-h-0 min-w-0 flex-1 overflow-hidden ${
                activeTab === 'chat' && activePeer ? 'block' : 'hidden lg:block'
              }`}
            >
              {activePeer ? (
                <ChatThreadView
                  currentUserId={user.uid}
                  peer={activePeer}
                  messages={activeThreadMessages}
                  onBack={() => setActivePeerId(null)}
                  onSendMessage={handleSendMessage}
                  onDeleteMessage={handleDeleteMessage}
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-8 text-center">
                  <div className="flex max-w-sm flex-col items-center rounded-3xl border border-white/70 bg-white/82 px-8 py-10 backdrop-blur-md">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-black">
                      <MessageSquare className="h-7 w-7" />
                    </span>
                    <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                      Select a contact to chat
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-600">
                      Click any contact on the left to start a real-time conversation.
                    </p>
                  </div>
                </div>
              )}
            </main>
          </>
        )}
      </div>

      {/* Bottom Menu Bar: Alerts (Bell) · Chat · GiGs · Vacancies · Profile */}
      <nav
        aria-label="Primary navigation"
        className={`shrink-0 border-t border-slate-300/60 bg-white/85 backdrop-blur-md pb-safe ${
          hideBottomBarOnMobile ? 'hidden lg:block' : 'block'
        }`}
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5 items-center px-1 sm:px-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-sound="nav"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 transition-colors text-black ${
                  active ? 'bg-slate-100' : 'hover:bg-slate-50'
                }`}
              >
                <span className="relative flex items-center justify-center text-black">
                  <Icon
                    className={`h-[21px] w-[21px] text-black ${
                      active ? 'stroke-[2.4]' : 'stroke-[1.8]'
                    }`}
                  />
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-black px-1 text-[10px] font-bold text-white tabular-nums">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`whitespace-nowrap text-[10px] leading-none tracking-tight text-black sm:text-[11px] ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>

      {/* Centered Gig Request Popup for Gig Owners */}
      {popupGigRequest && (
        <GigRequestPopup
          request={popupGigRequest}
          pendingCount={pendingIncomingGigRequests.length}
          onAccept={async (req) => {
            await handleRespondGigRequest(req, 'accepted');
            setDismissedPopupIds((prev) => [...prev, req.id]);
          }}
          onDecline={async (req) => {
            await handleRespondGigRequest(req, 'declined');
            setDismissedPopupIds((prev) => [...prev, req.id]);
          }}
          onDismiss={() => setDismissedPopupIds((prev) => [...prev, popupGigRequest.id])}
        />
      )}

      {/* Automatic OpenStreetMap Road-Directions Navigation Overlay (supports minimize) */}
      {activeNavRequest && user && (() => {
        const latestGig = boardPosts.find((p) => p.id === activeNavRequest.gigId);
        const destLat =
          typeof latestGig?.destLat === 'number' ? latestGig.destLat : activeNavRequest.destLat;
        const destLng =
          typeof latestGig?.destLng === 'number' ? latestGig.destLng : activeNavRequest.destLng;
        const destOverride =
          typeof destLat === 'number' && typeof destLng === 'number'
            ? { lat: destLat, lng: destLng }
            : null;
        return (
          <OsmNavigationMap
            request={activeNavRequest}
            currentUserId={user.uid}
            isMinimized={isMapMinimized}
            destinationOverride={destOverride}
            destinationLabelOverride={latestGig?.location || activeNavRequest.gigLocation}
            onToggleMinimize={setIsMapMinimized}
            onRequestCancel={(req) => setCancelTargetRequest(req)}
            onMessagePeer={(peerId) => {
              if (peerId !== user.uid) {
                setActivePeerId(peerId);
                setActiveTab('chat');
              }
            }}
          />
        );
      })()}

      {/* Cancel Navigation Reason Modal */}
      {cancelTargetRequest && user && (
        <CancelNavModal
          request={cancelTargetRequest}
          otherPartyName={
            user.uid === cancelTargetRequest.ownerId
              ? cancelTargetRequest.requesterName
              : cancelTargetRequest.ownerName
          }
          onConfirm={(reason) => handleCancelNavigation(cancelTargetRequest, reason)}
          onClose={() => setCancelTargetRequest(null)}
        />
      )}

      {/* Centered Notice when the Other Party Cancels Navigation */}
      {cancelNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation cancelled"
          className="fixed inset-0 z-[96] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setCancelNotice(null)}
        >
          <div
            className="w-full max-w-[340px] rounded-2xl bg-white p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-red-600">
              <AlertCircle className="h-5 w-5" />
            </span>
            <h3 className="text-base font-bold text-[#1c1e21]">Navigation cancelled</h3>
            <p className="mt-1 text-xs text-[#65676b]">
              <span className="font-semibold text-[#1c1e21]">
                {cancelNotice.cancelledByName || 'The other member'}
              </span>{' '}
              cancelled <span className="font-semibold text-[#1c1e21]">{cancelNotice.gigTitle}</span>.
            </p>
            {cancelNotice.cancelReason && (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-left text-xs font-medium text-red-700">
                Reason: {cancelNotice.cancelReason}
              </div>
            )}
            <button
              type="button"
              onClick={() => setCancelNotice(null)}
              className="mt-4 h-10 w-full rounded-xl bg-black text-xs font-semibold text-white hover:bg-slate-800"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </>
  );
}
