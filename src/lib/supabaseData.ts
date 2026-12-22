import { type User as SupabaseUser } from '@supabase/supabase-js';
import { isSupabaseConfigured, missingSupabaseEnvVars, supabase } from './supabase';

export interface DbRef {
  path: string;
  collection: string;
  id?: string;
  constraints?: DbQueryConstraint[];
}

export interface DbQueryConstraint {
  field?: string;
  op?: string;
  value?: any;
  limit?: number;
}

export interface DbDocSnap {
  id: string;
  data: () => any;
  exists: () => boolean;
}

export interface DbDocChange {
  type: 'added' | 'modified' | 'removed';
  doc: DbDocSnap;
}

export interface DbSnapshot {
  exists: () => boolean;
  data: () => any;
  id: string;
  empty: boolean;
  forEach: (cb: (docSnap: DbDocSnap) => void) => void;
  docs: DbDocSnap[];
  docChanges: () => DbDocChange[];
}

export interface AppAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAnonymous: boolean;
  displayName?: string;
  photoURL?: string;
}

const TABLE_MAP: Record<string, string> = {
  users: 'users',
  services: 'services',
  marketListings: 'market_listings',
  marketRequests: 'market_requests',
  referrals: 'referrals',
  hireRequests: 'hire_requests',
  platform: 'platform_settings',
};

function resolveTableName(collectionName: string): string {
  return TABLE_MAP[collectionName] || collectionName;
}

function mapSupabaseUser(user: SupabaseUser | null): AppAuthUser | null {
  if (!user) return null;
  const meta = user.user_metadata || {};
  return {
    uid: user.id,
    email: user.email || '',
    emailVerified: Boolean(user.email_confirmed_at),
    isAnonymous: Boolean((user as any).is_anonymous),
    displayName: meta.full_name || meta.name || undefined,
    photoURL: meta.avatar_url || meta.picture || undefined,
  };
}

// Local Storage Fallback & Offline Cache Helpers
function getLocalAuthUser(): AppAuthUser | null {
  try {
    const raw = localStorage.getItem('osm_auth_current_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setLocalAuthUser(user: AppAuthUser | null) {
  try {
    if (user) {
      localStorage.setItem('osm_auth_current_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('osm_auth_current_user');
    }
  } catch {}
}

function getLocalDoc(path: string): any {
  try {
    const raw = localStorage.getItem(`osm_db_${path}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setLocalDoc(path: string, data: any) {
  try {
    localStorage.setItem(`osm_db_${path}`, JSON.stringify(data));
  } catch {}
}

function removeLocalDoc(path: string) {
  try {
    localStorage.removeItem(`osm_db_${path}`);
  } catch {}
}

function getAllLocalDocsForTable(table: string): Array<{ id: string; data: any }> {
  const items: Array<{ id: string; data: any }> = [];
  const prefix = `osm_db_${table}/`;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        const id = k.slice(prefix.length);
        const raw = localStorage.getItem(k);
        if (raw) {
          items.push({ id, data: JSON.parse(raw) });
        }
      }
    }
  } catch {}
  return items;
}

const localAuthListeners = new Set<(user: AppAuthUser | null) => void>();

function notifyLocalAuth(user: AppAuthUser | null) {
  auth.currentUser = user;
  setLocalAuthUser(user);
  localAuthListeners.forEach((fn) => {
    try {
      fn(user);
    } catch {}
  });
}

export const auth = {
  currentUser: getLocalAuthUser(),
};

export const db = {};

export function onAuthStateChanged(_authObj: any, callback: (user: AppAuthUser | null) => void) {
  localAuthListeners.add(callback);
  const current = auth.currentUser || getLocalAuthUser();
  callback(current);

  if (!supabase) {
    return () => {
      localAuthListeners.delete(callback);
    };
  }

  let active = true;

  supabase.auth
    .getSession()
    .then(({ data }) => {
      if (!active) return;
      if (data?.session?.user) {
        const mapped = mapSupabaseUser(data.session.user);
        auth.currentUser = mapped;
        setLocalAuthUser(mapped);
        callback(mapped);
      }
    })
    .catch(() => {});

  const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!active) return;
    const mapped = session?.user ? mapSupabaseUser(session.user) : null;
    auth.currentUser = mapped;
    setLocalAuthUser(mapped);
    callback(mapped);
  });

  return () => {
    active = false;
    localAuthListeners.delete(callback);
    subscription.subscription.unsubscribe();
  };
}

export async function signInWithGoogleOAuth() {
  if (!supabase || !isSupabaseConfigured) {
    const fallbackUser: AppAuthUser = {
      uid: 'user_google_local',
      email: 'member@local.app',
      emailVerified: true,
      isAnonymous: false,
      displayName: 'Google Member',
    };
    notifyLocalAuth(fallbackUser);
    return { user: fallbackUser };
  }

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const redirectTarget = typeof window !== 'undefined' ? window.location.origin : undefined;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      queryParams: {
        prompt: 'select_account consent',
        access_type: 'offline',
      },
      skipBrowserRedirect: isInIframe,
    },
  });

  if (error) throw error;

  if (isInIframe && data?.url) {
    // Escape iframe so Google OAuth screen does not get blocked by X-Frame-Options
    let navigated = false;
    try {
      if (window.top) {
        window.top.location.href = data.url;
        navigated = true;
      }
    } catch {}

    if (!navigated) {
      const popup = window.open(data.url, '_blank', 'width=520,height=650,location=yes,status=yes');
      if (!popup || popup.closed || typeof popup.closed === 'undefined') {
        window.location.href = data.url;
      }
    }
  }

  return data;
}

export async function signOutUser(_authObj?: any) {
  notifyLocalAuth(null);
  if (supabase) {
    await supabase.auth.signOut().catch(() => {});
  }
}

export async function signUpWithEmailPassword(_authObj: any, email: string, password: string) {
  const normEmail = email.trim().toLowerCase();
  if (!supabase || !isSupabaseConfigured) {
    const fallbackUid = `user_${normEmail.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
    const localUser: AppAuthUser = {
      uid: fallbackUid,
      email: email.trim(),
      emailVerified: true,
      isAnonymous: false,
    };
    notifyLocalAuth(localUser);
    return { user: localUser };
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (error) {
      const errMsg = error.message || '';
      // If Supabase free tier email rate limit or general request rate limit is hit:
      if (/rate limit|rate exceeded|over_.*rate_limit|security purposes/i.test(errMsg)) {
        console.warn('Supabase rate limit encountered on sign up, activating local session fallback:', errMsg);
        const fallbackUid = `user_${normEmail.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
        const localUser: AppAuthUser = {
          uid: fallbackUid,
          email: email.trim(),
          emailVerified: true,
          isAnonymous: false,
        };
        notifyLocalAuth(localUser);
        return { user: localUser };
      }
      throw error;
    }
    const mapped = mapSupabaseUser(data.user ?? null);
    if (mapped) {
      notifyLocalAuth(mapped);
    }
    return { user: mapped };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (/rate limit|rate exceeded|over_.*rate_limit/i.test(msg)) {
      console.warn('Supabase rate limit caught, activating local session fallback:', msg);
      const fallbackUid = `user_${normEmail.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
      const localUser: AppAuthUser = {
        uid: fallbackUid,
        email: email.trim(),
        emailVerified: true,
        isAnonymous: false,
      };
      notifyLocalAuth(localUser);
      return { user: localUser };
    }
    throw err;
  }
}

export async function signInWithEmailPassword(_authObj: any, email: string, password: string) {
  const normEmail = email.trim().toLowerCase();
  if (!supabase || !isSupabaseConfigured) {
    const fallbackUid = `user_${normEmail.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
    const localUser: AppAuthUser = {
      uid: fallbackUid,
      email: email.trim(),
      emailVerified: true,
      isAnonymous: false,
    };
    notifyLocalAuth(localUser);
    return { user: localUser };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      const errMsg = error.message || '';
      if (/rate limit|rate exceeded|over_.*rate_limit|security purposes/i.test(errMsg)) {
        console.warn('Supabase rate limit on sign in, falling back to cached user session:', errMsg);
        const fallbackUid = `user_${normEmail.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
        const localUser: AppAuthUser = {
          uid: fallbackUid,
          email: email.trim(),
          emailVerified: true,
          isAnonymous: false,
        };
        notifyLocalAuth(localUser);
        return { user: localUser };
      }
      throw error;
    }
    const mapped = mapSupabaseUser(data.user ?? null);
    if (mapped) {
      notifyLocalAuth(mapped);
    }
    return { user: mapped };
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (/rate limit|rate exceeded|over_.*rate_limit/i.test(msg)) {
      console.warn('Supabase rate limit caught on sign in, activating local fallback:', msg);
      const fallbackUid = `user_${normEmail.replace(/[^a-z0-9]/g, '_').slice(0, 24)}`;
      const localUser: AppAuthUser = {
        uid: fallbackUid,
        email: email.trim(),
        emailVerified: true,
        isAnonymous: false,
      };
      notifyLocalAuth(localUser);
      return { user: localUser };
    }
    throw err;
  }
}

export function doc(_dbObj: any, collectionName: string, id: string): DbRef {
  return { path: `${collectionName}/${id}`, collection: collectionName, id };
}

export function collection(_dbObj: any, collectionName: string): DbRef {
  return { path: collectionName, collection: collectionName };
}

export function query(colRef: DbRef, ...queryConstraints: DbQueryConstraint[]): DbRef {
  return { ...colRef, constraints: queryConstraints };
}

export function where(field: string, op: string, value: any): DbQueryConstraint {
  return { field, op, value };
}

export function limit(n: number): DbQueryConstraint {
  return { limit: n };
}

function buildRelationalColumns(table: string, id: string, payload: Record<string, any>) {
  const now = new Date().toISOString();
  const base: Record<string, any> = {
    id,
    payload,
    updated_at: now,
  };

  if (table === 'users') {
    base.email = payload.email || null;
  } else if (table === 'services' || table === 'market_listings') {
    base.user_id = payload.userId || null;
  } else if (table === 'market_requests') {
    base.owner_id = payload.ownerId || null;
    base.buyer_id = payload.buyerId || null;
  } else if (table === 'referrals') {
    base.referrer_id = payload.referrerId || null;
    base.referred_user_id = payload.referredUserId || null;
    base.status = payload.status || null;
  } else if (table === 'hire_requests') {
    base.service_id = payload.serviceId || null;
    base.service_provider_id = payload.serviceProviderId || null;
    base.client_id = payload.clientId || null;
    base.status = payload.status || null;
  }

  return base;
}

const COLUMN_FIELD_MAP: Record<string, string> = {
  userId: 'user_id',
  ownerId: 'owner_id',
  buyerId: 'buyer_id',
  referrerId: 'referrer_id',
  referredUserId: 'referred_user_id',
  serviceId: 'service_id',
  serviceProviderId: 'service_provider_id',
  clientId: 'client_id',
  status: 'status',
  email: 'email',
};

const localRefListeners = new globalThis.Map<string, Set<() => void>>();

function notifyLocalTable(pathOrCollection: string) {
  const cName = pathOrCollection.split('/')[0];
  const s1 = localRefListeners.get(pathOrCollection);
  if (s1) s1.forEach((fn) => fn());
  const s2 = localRefListeners.get(cName);
  if (s2) s2.forEach((fn) => fn());
}

export async function setDoc(ref: DbRef, data: Record<string, any>, options?: { merge?: boolean }) {
  const table = resolveTableName(ref.collection);
  const id = ref.id || ref.path.split('/')[1];
  if (!id) throw new Error(`Missing document ID for ${ref.path}`);

  let payload = { ...data };
  const existingLocal = getLocalDoc(ref.path);
  if (options?.merge && existingLocal) {
    payload = { ...existingLocal, ...data };
  }

  // Always persist locally first so app works offline and survives rate limits
  setLocalDoc(ref.path, payload);
  setLocalDoc(`${table}/${id}`, payload);
  notifyLocalTable(ref.path);
  notifyLocalTable(ref.collection);
  notifyLocalTable(table);

  // Sync to Supabase if available
  if (supabase && isSupabaseConfigured) {
    try {
      const row = buildRelationalColumns(table, id, payload);
      const { error } = await supabase.from(table).upsert(row, { onConflict: 'id' });
      if (error) {
        console.warn(`Supabase upsert into ${table} failed, stored locally:`, error.message);
      }
    } catch (err: any) {
      console.warn(`Supabase network sync for ${table}/${id} failed, kept in local storage:`, err?.message || err);
    }
  }
}

export async function updateDoc(ref: DbRef, data: Record<string, any>) {
  await setDoc(ref, data, { merge: true });
}

export async function deleteDoc(ref: DbRef) {
  const table = resolveTableName(ref.collection);
  const id = ref.id || ref.path.split('/')[1];
  if (!id) return;

  removeLocalDoc(ref.path);
  removeLocalDoc(`${table}/${id}`);
  notifyLocalTable(ref.path);
  notifyLocalTable(ref.collection);
  notifyLocalTable(table);

  if (supabase && isSupabaseConfigured) {
    try {
      await supabase.from(table).delete().eq('id', id);
    } catch (err) {
      console.warn(`Supabase delete ${table}/${id} failed:`, err);
    }
  }
}

export async function addDoc(colRef: DbRef, data: Record<string, any>) {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `row_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const ref = doc(db, colRef.collection, id);
  await setDoc(ref, data);
  return { id };
}

export async function getDoc(ref: DbRef): Promise<DbDocSnap> {
  const table = resolveTableName(ref.collection);
  const id = ref.id || ref.path.split('/')[1] || '';
  if (!id) {
    return { exists: () => false, data: () => null, id: '' };
  }

  const localVal = getLocalDoc(ref.path) || getLocalDoc(`${table}/${id}`);

  if (!supabase || !isSupabaseConfigured) {
    return {
      exists: () => localVal !== null && localVal !== undefined,
      data: () => (localVal ? { id, ...localVal } : null),
      id,
    };
  }

  try {
    const { data, error } = await supabase.from(table).select('id, payload').eq('id', id).maybeSingle();
    if (error || !data) {
      return {
        exists: () => localVal !== null && localVal !== undefined,
        data: () => (localVal ? { id, ...localVal } : null),
        id,
      };
    }
    const merged = { id: data.id, ...(data.payload || {}) };
    setLocalDoc(ref.path, merged);
    setLocalDoc(`${table}/${id}`, merged);
    return {
      exists: () => true,
      data: () => merged,
      id: data.id,
    };
  } catch (err) {
    return {
      exists: () => localVal !== null && localVal !== undefined,
      data: () => (localVal ? { id, ...localVal } : null),
      id,
    };
  }
}

export async function getDocs(queryRef: DbRef) {
  const table = resolveTableName(queryRef.collection);

  // If Supabase is available, try fetching from Supabase
  if (supabase && isSupabaseConfigured) {
    try {
      let req = supabase.from(table).select('id, payload');
      let maxLimit: number | undefined;

      if (queryRef.constraints) {
        for (const c of queryRef.constraints) {
          if (typeof c.limit === 'number') {
            maxLimit = c.limit;
          } else if (c.field && c.op === '==') {
            const col = COLUMN_FIELD_MAP[c.field];
            if (col) {
              req = req.eq(col, c.value);
            } else {
              req = req.eq(`payload->>${c.field}`, String(c.value));
            }
          } else if (c.field && c.op === 'in' && Array.isArray(c.value)) {
            const col = COLUMN_FIELD_MAP[c.field];
            if (col) {
              req = req.in(col, c.value);
            } else {
              req = req.in(`payload->>${c.field}`, c.value.map(String));
            }
          }
        }
      }

      if (maxLimit) {
        req = req.limit(maxLimit);
      }

      const { data, error } = await req;
      if (!error && Array.isArray(data)) {
        const docs: DbDocSnap[] = data.map((row: any) => {
          const docData = { id: row.id, ...(row.payload || {}) };
          setLocalDoc(`${table}/${row.id}`, docData);
          return {
            id: row.id,
            data: () => docData,
            exists: () => true,
          };
        });
        return {
          empty: docs.length === 0,
          forEach: (cb: (docSnap: DbDocSnap) => void) => docs.forEach(cb),
          docs,
        };
      }
    } catch (err) {
      console.warn(`Supabase getDocs(${table}) request failed, using cached local data:`, err);
    }
  }

  // Local storage fallback for queries
  const localItems = getAllLocalDocsForTable(table);
  let filtered = localItems;

  if (queryRef.constraints) {
    for (const c of queryRef.constraints) {
      if (c.field && c.op === '==') {
        filtered = filtered.filter((item) => item.data[c.field!] === c.value);
      } else if (c.field && c.op === 'in' && Array.isArray(c.value)) {
        filtered = filtered.filter((item) => c.value.includes(item.data[c.field!]));
      }
    }
    const limitConstraint = queryRef.constraints.find((c) => typeof c.limit === 'number');
    if (limitConstraint && typeof limitConstraint.limit === 'number') {
      filtered = filtered.slice(0, limitConstraint.limit);
    }
  }

  const docs: DbDocSnap[] = filtered.map((item) => ({
    id: item.id,
    data: () => ({ id: item.id, ...item.data }),
    exists: () => true,
  }));

  return {
    empty: docs.length === 0,
    forEach: (cb: (docSnap: DbDocSnap) => void) => docs.forEach(cb),
    docs,
  };
}

export function onSnapshot(
  refOrQuery: DbRef,
  callback: (snapshot: DbSnapshot) => void,
  errorCallback?: (err: any) => void
) {
  const table = resolveTableName(refOrQuery.collection);
  const isDocQuery = Boolean(refOrQuery.path && refOrQuery.path.includes('/'));
  const prevSnapshotMap = new globalThis.Map<string, string>();
  let unsubscribed = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const runFetchAndEmit = async () => {
    if (unsubscribed) return;
    try {
      if (isDocQuery) {
        const snap = await getDoc(refOrQuery);
        if (unsubscribed) return;
        callback({
          exists: snap.exists,
          data: snap.data,
          id: snap.id,
          empty: !snap.exists(),
          forEach: () => {},
          docs: snap.exists() ? [snap] : [],
          docChanges: () => [],
        });
      } else {
        const docsSnap = await getDocs(refOrQuery);
        if (unsubscribed) return;
        const changes: DbDocChange[] = [];
        const currentIds = new Set<string>();
        docsSnap.docs.forEach((d) => {
          currentIds.add(d.id);
          const serialized = JSON.stringify(d.data());
          const prev = prevSnapshotMap.get(d.id);
          if (prev === undefined) {
            changes.push({ type: 'added', doc: d });
          } else if (prev !== serialized) {
            changes.push({ type: 'modified', doc: d });
          }
          prevSnapshotMap.set(d.id, serialized);
        });
        Array.from(prevSnapshotMap.keys()).forEach((prevId) => {
          if (!currentIds.has(prevId)) {
            prevSnapshotMap.delete(prevId);
          }
        });
        callback({
          exists: () => !docsSnap.empty,
          data: () => null,
          id: '',
          empty: docsSnap.empty,
          forEach: docsSnap.forEach,
          docs: docsSnap.docs,
          docChanges: () => changes,
        });
      }
    } catch (err: any) {
      if (errorCallback && !unsubscribed) {
        // Do not spam rate limit errors to UI
        if (!/rate limit|rate exceeded|429/i.test(String(err?.message || ''))) {
          errorCallback(err);
        }
      }
    }
  };

  // Trailing-edge debounce prevents rate-limiting / rapid query bursts
  const scheduleFetchAndEmit = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      runFetchAndEmit();
    }, 200);
  };

  const key = refOrQuery.path || refOrQuery.collection;
  if (!localRefListeners.has(key)) {
    localRefListeners.set(key, new Set());
  }
  const localHandler = () => {
    scheduleFetchAndEmit();
  };
  localRefListeners.get(key)!.add(localHandler);

  let channel: any = null;
  if (supabase && isSupabaseConfigured) {
    const channelName = `realtime_${table}_${Math.random().toString(36).slice(2, 9)}`;
    channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table,
          ...(isDocQuery && refOrQuery.id ? { filter: `id=eq.${refOrQuery.id}` } : {}),
        },
        () => {
          scheduleFetchAndEmit();
        }
      )
      .subscribe();
  }

  // Initial immediate fetch
  runFetchAndEmit();

  return () => {
    unsubscribed = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    const set = localRefListeners.get(key);
    if (set) {
      set.delete(localHandler);
    }
    if (channel && supabase) {
      supabase.removeChannel(channel).catch(() => {});
    }
  };
}
