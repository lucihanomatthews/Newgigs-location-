import { type User as SupabaseUser } from '@supabase/supabase-js';
import { ensureSupabaseClient, isSupabaseConfigured, missingSupabaseEnvVars, supabase, supabaseHost } from './supabase';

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

function getLocalAuthUser(): AppAuthUser | null {
  try {
    const raw = localStorage.getItem('osm_current_auth_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setLocalAuthUser(user: AppAuthUser | null) {
  try {
    if (user) {
      localStorage.setItem('osm_current_auth_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('osm_current_auth_user');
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

function Zs(table: string): Array<{ id: string; data: any }> {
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

  let active = true;
  let unsubscribeAuth: (() => void) | null = null;

  const attachSupabaseAuth = (client: NonNullable<typeof supabase>) => {
    if (!active) return;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        if (data?.session?.user) {
          const mapped = mapSupabaseUser(data.session.user);
          auth.currentUser = mapped;
          setLocalAuthUser(mapped);
          callback(mapped);
        } else {
          auth.currentUser = null;
          setLocalAuthUser(null);
          callback(null);
        }
      })
      .catch(() => {
        if (!active) return;
        const current = auth.currentUser || getLocalAuthUser();
        callback(current);
      });

    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const mapped = session?.user ? mapSupabaseUser(session.user) : null;
      auth.currentUser = mapped;
      setLocalAuthUser(mapped);
      callback(mapped);
    });
    unsubscribeAuth = () => subscription.subscription.unsubscribe();
  };

  if (supabase && isSupabaseConfigured) {
    attachSupabaseAuth(supabase);
  } else {
    ensureSupabaseClient().then((client) => {
      if (!active) return;
      if (client) {
        attachSupabaseAuth(client);
      } else {
        const current = auth.currentUser || getLocalAuthUser();
        callback(current);
      }
    });
  }

  return () => {
    active = false;
    localAuthListeners.delete(callback);
    if (unsubscribeAuth) unsubscribeAuth();
  };
}

export async function signInWithGoogleOAuth() {
  const client = (await ensureSupabaseClient()) || supabase;
  if (!client || !isSupabaseConfigured) {
    const missing = missingSupabaseEnvVars.length ? ` (Missing: ${missingSupabaseEnvVars.join(', ')})` : '';
    throw new Error(`Supabase is not configured. Please check your environment variables${missing}.`);
  }

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const redirectTarget = typeof window !== 'undefined' ? window.location.origin : undefined;

  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: redirectTarget,
      queryParams: {
        prompt: 'select_account consent',
        access_type: 'offline',
      },
      skipBrowserRedirect: isInIframe,
    },
  });

  if (error) throw error;

  if (isInIframe && data?.url) {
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
  const client = (await ensureSupabaseClient().catch(() => null)) || supabase;
  if (client) {
    await client.auth.signOut().catch(() => {});
  }
}

function isNetworkFetchError(err: any): boolean {
  const msg = String(err?.message || err || '');
  const status = typeof err?.status === 'number' ? err.status : undefined;
  return status === 0 || /failed to fetch|networkerror|load failed|network request failed/i.test(msg);
}

async function callSameOriginAuthProxy(
  endpoint: '/api/supabase-auth/signup' | '/api/supabase-auth/signin',
  body: Record<string, any>
): Promise<any> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let payload: any = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { message: text || `HTTP ${res.status}` };
  }
  if (!res.ok) {
    const errMsg =
      payload?.msg ||
      payload?.error_description ||
      payload?.message ||
      payload?.error ||
      `Authentication request failed (HTTP ${res.status})`;
    const err = new Error(errMsg) as Error & { status?: number; code?: string };
    err.status = res.status;
    err.code = payload?.error_code || payload?.code;
    throw err;
  }
  return payload;
}

export async function signUpWithEmailPassword(_authObj: any, email: string, password: string): Promise<{
  user: AppAuthUser | null;
  session: any;
  needsEmailConfirmation: boolean;
  alreadyRegistered: boolean;
}> {
  const cleanEmail = email.trim();
  const client = (await ensureSupabaseClient()) || supabase;
  if (!client || !isSupabaseConfigured) {
    const missing = missingSupabaseEnvVars.length ? ` (Missing: ${missingSupabaseEnvVars.join(', ')})` : '';
    throw new Error(`Supabase is not configured. Please check your environment variables${missing}.`);
  }

  const redirectTarget = typeof window !== 'undefined' ? window.location.origin : undefined;
  let user: any = null;
  let session: any = null;

  const { data, error } = await client.auth.signUp({
    email: cleanEmail,
    password,
    options: redirectTarget ? { emailRedirectTo: redirectTarget } : undefined,
  });

  if (error) {
    if (!isNetworkFetchError(error)) {
      throw error;
    }

    try {
      const proxyData = await callSameOriginAuthProxy('/api/supabase-auth/signup', {
        email: cleanEmail,
        password,
        emailRedirectTo: redirectTarget,
      });

      // GoTrue /auth/v1/signup returns either { user, session } or a flat user object (when email confirmation is required)
      user = proxyData?.user || (proxyData?.id ? proxyData : null);
      if (proxyData?.access_token && proxyData?.refresh_token) {
        session = {
          access_token: proxyData.access_token,
          refresh_token: proxyData.refresh_token,
          user,
        };
      } else if (proxyData?.session?.access_token && proxyData?.session?.refresh_token) {
        session = proxyData.session;
      }

      if (session?.access_token && session?.refresh_token) {
        await client.auth.setSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        });
      }
    } catch (proxyErr: any) {
      if (isNetworkFetchError(proxyErr)) {
        const target = supabaseHost || 'Supabase';
        throw new Error(`Could not connect to ${target}. Please check your internet connection, disable ad blockers/VPN, and hard-refresh the app.`);
      }
      throw proxyErr;
    }
  } else {
    user = data.user;
    session = data.session;
  }

  // Supabase returns an obfuscated user with empty identities if the email is already registered
  const alreadyRegistered = Boolean(
    user && Array.isArray(user.identities) && user.identities.length === 0
  );

  if (alreadyRegistered) {
    return {
      user: null,
      session: null,
      needsEmailConfirmation: false,
      alreadyRegistered: true,
    };
  }

  const mapped = mapSupabaseUser(user);

  // Only set active auth session if Supabase returned a real session (i.e. email confirmation disabled or auto-confirmed)
  if (session && mapped) {
    notifyLocalAuth(mapped);
    return {
      user: mapped,
      session,
      needsEmailConfirmation: false,
      alreadyRegistered: false,
    };
  }

  return {
    user: mapped,
    session: null,
    needsEmailConfirmation: Boolean(user && !session),
    alreadyRegistered: false,
  };
}

export async function signInWithEmailPassword(_authObj: any, email: string, password: string) {
  const cleanEmail = email.trim();
  const client = (await ensureSupabaseClient()) || supabase;
  if (!client || !isSupabaseConfigured) {
    const missing = missingSupabaseEnvVars.length ? ` (Missing: ${missingSupabaseEnvVars.join(', ')})` : '';
    throw new Error(`Supabase is not configured. Please check your environment variables${missing}.`);
  }

  let user: any = null;
  let session: any = null;

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error) {
    if (!isNetworkFetchError(error)) {
      throw error;
    }

    try {
      const proxyData = await callSameOriginAuthProxy('/api/supabase-auth/signin', {
        email: cleanEmail,
        password,
      });
      user = proxyData?.user || null;
      if (proxyData?.access_token && proxyData?.refresh_token) {
        session = {
          access_token: proxyData.access_token,
          refresh_token: proxyData.refresh_token,
          user,
        };
        await client.auth.setSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        });
      }
    } catch (proxyErr: any) {
      if (isNetworkFetchError(proxyErr)) {
        const target = supabaseHost || 'Supabase';
        throw new Error(`Could not connect to ${target}. Please check your internet connection, disable ad blockers/VPN, and hard-refresh the app.`);
      }
      throw proxyErr;
    }
  } else {
    user = data.user;
    session = data.session;
  }

  const mapped = mapSupabaseUser(user);
  if (mapped && session) {
    notifyLocalAuth(mapped);
  }
  return { user: mapped, session };
}

export function doc(_dbObj: any, collection: string, id: string): DbRef {
  return { path: `${collection}/${id}`, collection, id };
}

export function collection(_dbObj: any, collectionName: string): DbRef {
  return { path: collectionName, collection: collectionName };
}

export function query(colRef: DbRef, ...constraints: DbQueryConstraint[]): DbRef {
  return { ...colRef, constraints };
}

export function where(field: string, op: string, value: any): DbQueryConstraint {
  return { field, op, value };
}

export function limit(l: number): DbQueryConstraint {
  return { limit: l };
}

const COL_TO_RELATIONAL_COL: Record<string, string> = {
  userId: 'user_id',
  user_id: 'user_id',
  ownerId: 'owner_id',
  owner_id: 'owner_id',
  buyerId: 'buyer_id',
  buyer_id: 'buyer_id',
  referrerId: 'referrer_id',
  referrer_id: 'referrer_id',
  referredUserId: 'referred_user_id',
  referred_user_id: 'referred_user_id',
  serviceId: 'service_id',
  service_id: 'service_id',
  serviceProviderId: 'service_provider_id',
  service_provider_id: 'service_provider_id',
  clientId: 'client_id',
  client_id: 'client_id',
  status: 'status',
  email: 'email',
};

function buildRelationalColumns(table: string, id: string, payload: Record<string, any>) {
  const row: Record<string, any> = {
    id,
    payload,
    updated_at: new Date().toISOString(),
  };

  if (table === 'users') {
    if (payload.email !== undefined) row.email = payload.email || null;
  } else if (table === 'services' || table === 'market_listings') {
    const uid = payload.userId || payload.user_id;
    if (uid !== undefined) row.user_id = uid || null;
  } else if (table === 'market_requests') {
    const oid = payload.ownerId || payload.owner_id;
    const bid = payload.buyerId || payload.buyer_id;
    if (oid !== undefined) row.owner_id = oid || null;
    if (bid !== undefined) row.buyer_id = bid || null;
  } else if (table === 'referrals') {
    const rid = payload.referrerId || payload.referrer_id;
    const ruid = payload.referredUserId || payload.referred_user_id;
    if (rid !== undefined) row.referrer_id = rid || null;
    if (ruid !== undefined) row.referred_user_id = ruid || null;
    if (payload.status !== undefined) row.status = payload.status || null;
  } else if (table === 'hire_requests') {
    const sid = payload.serviceId || payload.service_id;
    const spid = payload.serviceProviderId || payload.service_provider_id;
    const cid = payload.clientId || payload.client_id;
    if (sid !== undefined) row.service_id = sid || null;
    if (spid !== undefined) row.service_provider_id = spid || null;
    if (cid !== undefined) row.client_id = cid || null;
    if (payload.status !== undefined) row.status = payload.status || null;
  }
  return row;
}

const localRefListeners = new globalThis.Map<string, Set<() => void>>();

function notifyLocalTable(pathOrCollection: string) {
  const cName = pathOrCollection.split('/')[0];
  const s1 = localRefListeners.get(pathOrCollection);
  if (s1) s1.forEach((fn) => fn());
  const s2 = localRefListeners.get(cName);
  if (s2) s2.forEach((fn) => fn());
}

function mergeRelationalRow(table: string, row: Record<string, any>) {
  const basePayload = row?.payload && typeof row.payload === 'object' ? row.payload : {};
  const merged: Record<string, any> = {
    ...basePayload,
    id: row.id,
  };
  if (table === 'referrals') {
    if (typeof row.status === 'string' && row.status.trim()) {
      merged.status = row.status.trim().toLowerCase();
    } else if (typeof merged.status === 'string') {
      merged.status = merged.status.trim().toLowerCase();
    }
    if (row.referred_user_id && !merged.referredUserId) {
      merged.referredUserId = row.referred_user_id;
    }
    if (row.referrer_id && !merged.referrerId) {
      merged.referrerId = row.referrer_id;
    }
  }
  return merged;
}

function getSelectColumns(table: string): string {
  return table === 'referrals' ? 'id, payload, status, referred_user_id, referrer_id' : 'id, payload';
}

function mergeIceCandidates(
  existingList: any[] | undefined,
  incomingList: any[] | undefined
): any[] {
  const seen = new Set<string>();
  const out: any[] = [];
  const pushAll = (list?: any[]) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      const key = typeof item?.candidate === 'string' ? item.candidate : '';
      if (key && !seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
  };
  pushAll(existingList);
  pushAll(incomingList);
  return out;
}

function mergeActiveCallPayload(existingCall: any, incomingCall: any) {
  if (incomingCall === null) return null;
  if (!incomingCall || typeof incomingCall !== 'object') return existingCall;
  if (!existingCall || typeof existingCall !== 'object') return incomingCall;
  if (existingCall.callId && incomingCall.callId && existingCall.callId !== incomingCall.callId) {
    const prevTs = existingCall.updatedAt ? new Date(existingCall.updatedAt).getTime() : 0;
    const nextTs = incomingCall.updatedAt ? new Date(incomingCall.updatedAt).getTime() : 0;
    return nextTs >= prevTs ? incomingCall : existingCall;
  }

  const rank: Record<string, number> = {
    ringing: 1,
    accepted: 2,
    rejected: 3,
    ended: 3,
  };
  const prevRank = rank[existingCall.status] || 0;
  const nextRank = rank[incomingCall.status] || 0;
  const resolvedStatus = prevRank > nextRank ? existingCall.status : (incomingCall.status || existingCall.status);

  return {
    ...existingCall,
    ...incomingCall,
    status: resolvedStatus,
    mode: incomingCall.mode === 'video' || existingCall.mode === 'video' ? 'video' : (incomingCall.mode || existingCall.mode),
    offerSdp: incomingCall.offerSdp?.sdp ? incomingCall.offerSdp : (existingCall.offerSdp ?? null),
    answerSdp: incomingCall.answerSdp?.sdp ? incomingCall.answerSdp : (existingCall.answerSdp ?? null),
    callerIce: mergeIceCandidates(existingCall.callerIce, incomingCall.callerIce),
    calleeIce: mergeIceCandidates(existingCall.calleeIce, incomingCall.calleeIce),
    callerMuted: typeof incomingCall.callerMuted === 'boolean' ? incomingCall.callerMuted : Boolean(existingCall.callerMuted),
    callerCameraOff: typeof incomingCall.callerCameraOff === 'boolean' ? incomingCall.callerCameraOff : Boolean(existingCall.callerCameraOff),
    calleeMuted: typeof incomingCall.calleeMuted === 'boolean' ? incomingCall.calleeMuted : Boolean(existingCall.calleeMuted),
    calleeCameraOff: typeof incomingCall.calleeCameraOff === 'boolean' ? incomingCall.calleeCameraOff : Boolean(existingCall.calleeCameraOff),
  };
}

function mergeChatMessages(
  existingList: any[] | undefined,
  incomingList: any[] | undefined
): any[] {
  const byId = new globalThis.Map<string, any>();
  const pushAll = (list?: any[]) => {
    if (!Array.isArray(list)) return;
    for (const item of list) {
      if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
        byId.set(item.id, item);
      }
    }
  };
  pushAll(existingList);
  pushAll(incomingList);
  return Array.from(byId.values()).sort((a, b) => {
    const ta = typeof a?.createdAt === 'number' ? a.createdAt : 0;
    const tb = typeof b?.createdAt === 'number' ? b.createdAt : 0;
    return ta - tb;
  });
}

const docWriteQueues = new globalThis.Map<string, Promise<void>>();

export async function setDoc(ref: DbRef, data: Record<string, any>, options?: { merge?: boolean }) {
  const queueKey = ref.path || `${ref.collection}/${ref.id || ''}`;
  const prev = docWriteQueues.get(queueKey) || Promise.resolve();
  const run = prev.catch(() => {}).then(() => performSetDoc(ref, data, options));
  docWriteQueues.set(queueKey, run);
  try {
    await run;
  } finally {
    if (docWriteQueues.get(queueKey) === run) {
      docWriteQueues.delete(queueKey);
    }
  }
}

async function performSetDoc(ref: DbRef, data: Record<string, any>, options?: { merge?: boolean }) {
  const table = resolveTableName(ref.collection);
  const id = ref.id || ref.path.split('/')[1];
  if (!id) throw new Error(`Missing document ID for ${ref.path}`);

  const client = (await ensureSupabaseClient()) || supabase;
  let remotePayload: Record<string, any> | null = null;
  if (options?.merge && client && isSupabaseConfigured) {
    try {
      const { data: existingRow } = await client
        .from(table)
        .select(getSelectColumns(table))
        .eq('id', id)
        .maybeSingle();
      if (existingRow) {
        remotePayload = mergeRelationalRow(table, existingRow);
      }
    } catch {}
  }

  let payload = { ...data };
  const existingLocal = getLocalDoc(ref.path);
  if (options?.merge) {
    payload = {
      ...(existingLocal || {}),
      ...(remotePayload || {}),
      ...data,
    };
    if (table === 'hire_requests') {
      const hasIncomingActiveCall = Object.prototype.hasOwnProperty.call(data, 'activeCall');
      if (!hasIncomingActiveCall) {
        if (remotePayload && Object.prototype.hasOwnProperty.call(remotePayload, 'activeCall')) {
          payload.activeCall = remotePayload.activeCall;
        }
      } else {
        const baseCall = remotePayload?.activeCall ?? existingLocal?.activeCall ?? null;
        payload.activeCall = mergeActiveCallPayload(baseCall, data.activeCall);
      }

      const hasIncomingChat = Object.prototype.hasOwnProperty.call(data, 'chatMessages');
      if (!hasIncomingChat) {
        if (remotePayload && Array.isArray(remotePayload.chatMessages)) {
          payload.chatMessages = mergeChatMessages(existingLocal?.chatMessages, remotePayload.chatMessages);
        }
      } else {
        const baseChat = mergeChatMessages(existingLocal?.chatMessages, remotePayload?.chatMessages);
        payload.chatMessages = mergeChatMessages(baseChat, data.chatMessages);
      }
    }
  }

  setLocalDoc(ref.path, payload);
  setLocalDoc(`${table}/${id}`, payload);
  notifyLocalTable(ref.path);
  notifyLocalTable(ref.collection);
  notifyLocalTable(table);

  if (client && isSupabaseConfigured) {
    try {
      const row = buildRelationalColumns(table, id, payload);
      const { error } = await client.from(table).upsert(row, { onConflict: 'id' });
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

  const client = (await ensureSupabaseClient()) || supabase;
  if (client && isSupabaseConfigured) {
    try {
      await client.from(table).delete().eq('id', id);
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
  const client = (await ensureSupabaseClient()) || supabase;

  if (!client || !isSupabaseConfigured) {
    return {
      exists: () => localVal !== null && localVal !== undefined,
      data: () => (localVal ? { id, ...localVal } : null),
      id,
    };
  }

  try {
    const { data, error } = await client
      .from(table)
      .select(getSelectColumns(table))
      .eq('id', id)
      .maybeSingle();
    if (error || !data) {
      return {
        exists: () => localVal !== null && localVal !== undefined,
        data: () => (localVal ? { id, ...localVal } : null),
        id,
      };
    }
    const merged = mergeRelationalRow(table, data);
    setLocalDoc(ref.path, merged);
    setLocalDoc(`${table}/${id}`, merged);
    return {
      exists: () => true,
      data: () => merged,
      id: merged.id,
    };
  } catch (err) {
    return {
      exists: () => localVal !== null && localVal !== undefined,
      data: () => (localVal ? { id, ...localVal } : null),
      id,
    };
  }
}

export async function getDocs(ref: DbRef): Promise<DbSnapshot> {
  const table = resolveTableName(ref.collection);
  const client = (await ensureSupabaseClient()) || supabase;

  if (client && isSupabaseConfigured) {
    try {
      let queryBuilder = client.from(table).select(getSelectColumns(table));
      let limitVal: number | undefined;

      if (ref.constraints) {
        for (const c of ref.constraints) {
          if (typeof c.limit === 'number') {
            limitVal = c.limit;
          } else if (c.field && c.op === '==') {
            const relCol = COL_TO_RELATIONAL_COL[c.field];
            queryBuilder = relCol
              ? queryBuilder.eq(relCol, c.value)
              : queryBuilder.eq(`payload->>${c.field}`, String(c.value));
          } else if (c.field && c.op === 'in' && Array.isArray(c.value)) {
            const relCol = COL_TO_RELATIONAL_COL[c.field];
            queryBuilder = relCol
              ? queryBuilder.in(relCol, c.value)
              : queryBuilder.in(`payload->>${c.field}`, c.value.map(String));
          }
        }
      }

      if (limitVal !== undefined) {
        queryBuilder = queryBuilder.limit(limitVal);
      }

      const { data, error } = await queryBuilder;
      if (!error && Array.isArray(data)) {
        const docs = data.map((row) => {
          const docData = mergeRelationalRow(table, row);
          setLocalDoc(`${table}/${docData.id}`, docData);
          return {
            id: docData.id,
            data: () => docData,
            exists: () => true,
          };
        });
        return {
          exists: () => docs.length > 0,
          data: () => null,
          id: '',
          empty: docs.length === 0,
          forEach: (cb) => docs.forEach(cb),
          docs,
          docChanges: () => [],
        };
      }
    } catch (err) {
      console.warn(`Supabase getDocs(${table}) request failed, using cached local data:`, err);
    }
  }

  let items = Zs(table);
  if (ref.constraints) {
    for (const c of ref.constraints) {
      if (c.field && c.op === '==') {
        items = items.filter((i) => i.data[c.field!] === c.value);
      } else if (c.field && c.op === 'in' && Array.isArray(c.value)) {
        items = items.filter((i) => c.value.includes(i.data[c.field!]));
      }
    }
    const lim = ref.constraints.find((c) => typeof c.limit === 'number');
    if (lim && typeof lim.limit === 'number') {
      items = items.slice(0, lim.limit);
    }
  }

  const docs = items.map((item) => ({
    id: item.id,
    data: () => ({ id: item.id, ...item.data }),
    exists: () => true,
  }));

  return {
    exists: () => docs.length > 0,
    data: () => null,
    id: '',
    empty: docs.length === 0,
    forEach: (cb) => docs.forEach(cb),
    docs,
    docChanges: () => [],
  };
}

export function onSnapshot(
  refOrQuery: DbRef,
  callback: (snapshot: DbSnapshot) => void,
  onError?: (err: any) => void
): () => void {
  const table = resolveTableName(refOrQuery.collection);
  const isDoc = Boolean(refOrQuery.path && refOrQuery.path.includes('/'));
  const cacheMap = new globalThis.Map<string, string>();
  let isUnsubscribed = false;
  let debounceTimer: any = null;

  const fetchAndDiff = async () => {
    if (isUnsubscribed) return;
    try {
      if (isDoc) {
        const snap = await getDoc(refOrQuery);
        if (isUnsubscribed) return;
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
        const snap = await getDocs(refOrQuery);
        if (isUnsubscribed) return;

        const changes: DbDocChange[] = [];
        const currentIds = new Set<string>();

        snap.docs.forEach((d) => {
          currentIds.add(d.id);
          const serialized = JSON.stringify(d.data());
          const oldSerialized = cacheMap.get(d.id);
          if (oldSerialized === undefined) {
            changes.push({ type: 'added', doc: d });
          } else if (oldSerialized !== serialized) {
            changes.push({ type: 'modified', doc: d });
          }
          cacheMap.set(d.id, serialized);
        });

        cacheMap.forEach((_, id) => {
          if (!currentIds.has(id)) {
            cacheMap.delete(id);
          }
        });

        callback({
          exists: () => !snap.empty,
          data: () => null,
          id: '',
          empty: snap.empty,
          forEach: snap.forEach,
          docs: snap.docs,
          docChanges: () => changes,
        });
      }
    } catch (err: any) {
      if (onError && !isUnsubscribed) {
        if (/rate limit|rate exceeded|429/i.test(String(err?.message || ''))) {
          onError(err);
        }
      }
    }
  };

  const scheduleFetch = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      fetchAndDiff();
    }, 220);
  };

  const uKey = refOrQuery.path || refOrQuery.collection;
  if (!localRefListeners.has(uKey)) {
    localRefListeners.set(uKey, new Set());
  }
  const localCb = () => {
    scheduleFetch();
  };
  localRefListeners.get(uKey)!.add(localCb);

  let realtimeChannel: any = null;
  let activeClient: typeof supabase = null;

  const subscribeRealtime = (client: NonNullable<typeof supabase>) => {
    if (isUnsubscribed || realtimeChannel) return;
    activeClient = client;
    const channelName = `realtime_${table}_${Math.random().toString(36).slice(2, 9)}`;
    realtimeChannel = client
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: table,
          ...(isDoc && refOrQuery.id ? { filter: `id=eq.${refOrQuery.id}` } : {}),
        },
        () => {
          scheduleFetch();
        }
      )
      .subscribe();
  };

  if (supabase && isSupabaseConfigured) {
    subscribeRealtime(supabase);
  } else {
    ensureSupabaseClient().then((client) => {
      if (client) {
        subscribeRealtime(client);
      }
    });
  }

  const handleStorage = (e: StorageEvent) => {
    if (!e.key || e.key.startsWith(`osm_db_${table}/`) || e.key.startsWith(`osm_db_${refOrQuery.collection}/`)) {
      scheduleFetch();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }

  fetchAndDiff();

  return () => {
    isUnsubscribed = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
    const setObj = localRefListeners.get(uKey);
    if (setObj) setObj.delete(localCb);
    if (realtimeChannel && activeClient) {
      activeClient.removeChannel(realtimeChannel).catch(() => {});
    }
  };
}
