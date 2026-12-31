import { useEffect, useState } from 'react';
import {
  collection,
  db,
  doc,
  onSnapshot,
  setDoc,
  type AppAuthUser,
} from '../lib/supabaseData';

const HEARTBEAT_INTERVAL_MS = 30 * 1000;
const ONLINE_WINDOW_MS = 2 * 60 * 1000;

interface PresenceEntry {
  isOnline: boolean;
  lastSeenMs: number;
}

export async function markUserOffline(userId: string | undefined | null): Promise<void> {
  if (!userId) return;
  try {
    await setDoc(
      doc(db, 'users', userId),
      {
        isOnline: false,
        lastSeenAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch {
    // Ignore transient network errors during sign-out
  }
}

export function usePresenceHeartbeat(user: AppAuthUser | null): void {
  useEffect(() => {
    if (!user?.uid) return;
    const uid = user.uid;

    const writePresence = (online: boolean) => {
      void setDoc(
        doc(db, 'users', uid),
        {
          isOnline: online,
          lastSeenAt: new Date().toISOString(),
        },
        { merge: true }
      ).catch(() => {});
    };

    const handleVisibility = () => {
      writePresence(document.visibilityState === 'visible');
    };

    const handlePageHide = () => {
      writePresence(false);
    };

    writePresence(document.visibilityState === 'visible');

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        writePresence(true);
      }
    }, HEARTBEAT_INTERVAL_MS);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [user?.uid]);
}

function computeOnlineMap(entries: Record<string, PresenceEntry>): Record<string, boolean> {
  const now = Date.now();
  const next: Record<string, boolean> = {};
  for (const [uid, entry] of Object.entries(entries)) {
    if (entry.isOnline && entry.lastSeenMs > 0 && now - entry.lastSeenMs <= ONLINE_WINDOW_MS) {
      next[uid] = true;
    }
  }
  return next;
}

export function useOnlineUsersMap(enabled: boolean): Record<string, boolean> {
  const [onlineMap, setOnlineMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!enabled) {
      setOnlineMap({});
      return;
    }

    let latestEntries: Record<string, PresenceEntry> = {};

    const unsub = onSnapshot(collection(db, 'users'), (snap) => {
      const nextEntries: Record<string, PresenceEntry> = {};
      snap.docs.forEach((d) => {
        const raw = d.data();
        if (!raw || typeof raw !== 'object') return;
        const lastSeenStr = typeof raw.lastSeenAt === 'string' ? raw.lastSeenAt : '';
        const parsed = lastSeenStr ? Date.parse(lastSeenStr) : 0;
        nextEntries[d.id] = {
          isOnline: Boolean(raw.isOnline),
          lastSeenMs: Number.isFinite(parsed) ? parsed : 0,
        };
      });
      latestEntries = nextEntries;
      setOnlineMap(computeOnlineMap(latestEntries));
    });

    const expiryTimer = window.setInterval(() => {
      setOnlineMap(computeOnlineMap(latestEntries));
    }, 20 * 1000);

    return () => {
      unsub();
      window.clearInterval(expiryTimer);
    };
  }, [enabled]);

  return onlineMap;
}
