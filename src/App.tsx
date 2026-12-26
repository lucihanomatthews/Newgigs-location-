import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Database,
  HardDriveUpload,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  checkSupabaseConnection,
  ensureSupabaseClient,
  supabaseHost,
  uploadDocumentToStorage,
  uploadProfilePictureToStorage,
} from './lib/supabase';
import { AuthScreen } from './components/AuthScreen';
import {
  addDoc,
  auth,
  collection,
  db,
  deleteDoc,
  doc,
  onAuthStateChanged,
  onSnapshot,
  signInWithEmailPassword,
  signInWithGoogleOAuth,
  signOutUser,
  signUpWithEmailPassword,
  updateDoc,
  type AppAuthUser,
} from './lib/supabaseData';

type SupabaseTab = 'auth' | 'database' | 'storage';
type DocumentFolder = 'id-documents' | 'payment-proofs' | 'market-images';

const SUPABASE_TABLES = [
  { key: 'users', label: 'users' },
  { key: 'services', label: 'services' },
  { key: 'marketListings', label: 'market_listings' },
  { key: 'marketRequests', label: 'market_requests' },
  { key: 'referrals', label: 'referrals' },
  { key: 'hireRequests', label: 'hire_requests' },
  { key: 'platform', label: 'platform_settings' },
] as const;

interface TableRecord {
  id: string;
  data: Record<string, any>;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<SupabaseTab>('auth');

  // Connection state
  const [connStatus, setConnStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [connError, setConnError] = useState('');
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);
  const [activeHost, setActiveHost] = useState(supabaseHost || '');

  // Auth state
  const [user, setUser] = useState<AppAuthUser | null>(auth.currentUser);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Database state
  const [selectedTable, setSelectedTable] = useState<string>(SUPABASE_TABLES[0].key);
  const [rows, setRows] = useState<TableRecord[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [dbMessage, setDbMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [newJson, setNewJson] = useState('{\n  "title": "Sample item"\n}');
  const [savingRow, setSavingRow] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editJson, setEditJson] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Storage state
  const [docFolder, setDocFolder] = useState<DocumentFolder>('market-images');
  const [uploadingProfile, setUploadingProfile] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [uploadedProfileUrl, setUploadedProfileUrl] = useState('');
  const [uploadedDocUrl, setUploadedDocUrl] = useState('');
  const [storageMessage, setStorageMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const verifyConnection = useCallback(async () => {
    setConnStatus('checking');
    setConnError('');
    setMissingEnvVars([]);
    const result = await checkSupabaseConnection();
    setActiveHost(supabaseHost || '');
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
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
    });
    return () => unsub();
  }, [verifyConnection]);

  useEffect(() => {
    if (activeTab !== 'database') return;
    setLoadingRows(true);
    setEditingId(null);
    setConfirmDeleteId(null);
    const colRef = collection(db, selectedTable);
    const unsub = onSnapshot(
      colRef,
      (snap) => {
        const list: TableRecord[] = snap.docs.map((d) => ({
          id: d.id,
          data: d.data() || {},
        }));
        setRows(list);
        setLoadingRows(false);
      },
      (err) => {
        setLoadingRows(false);
        setDbMessage({ type: 'err', text: err?.message || 'Failed to subscribe to table.' });
      }
    );
    return () => unsub();
  }, [activeTab, selectedTable]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        await signInWithEmailPassword(auth, email, password);
        setPassword('');
        setAuthMessage({ type: 'ok', text: 'Signed in successfully.' });
      } else {
        const res = await signUpWithEmailPassword(auth, email, password);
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
          setAuthMessage({ type: 'ok', text: 'Account created and signed in.' });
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
      await signOutUser(auth);
      setEmail('');
      setPassword('');
      setSearchQuery('');
      setAuthMode('signup');
      setAuthMessage({ type: 'ok', text: 'Signed out.' });
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAddRow = async (e: React.FormEvent) => {
    e.preventDefault();
    setDbMessage(null);
    let parsed: Record<string, any>;
    try {
      const value = JSON.parse(newJson);
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('JSON must be an object.');
      }
      parsed = value;
    } catch (err: any) {
      setDbMessage({ type: 'err', text: err?.message || 'Invalid JSON payload.' });
      return;
    }

    setSavingRow(true);
    try {
      const payload = {
        ...parsed,
        ...(user?.uid && !parsed.userId ? { userId: user.uid } : {}),
        createdAt: parsed.createdAt || new Date().toISOString(),
      };
      const created = await addDoc(collection(db, selectedTable), payload);
      setDbMessage({ type: 'ok', text: `Inserted row ${created.id}.` });
    } catch (err: any) {
      setDbMessage({ type: 'err', text: err?.message || 'Failed to insert row.' });
    } finally {
      setSavingRow(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    setDbMessage(null);
    let parsed: Record<string, any>;
    try {
      const value = JSON.parse(editJson);
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('JSON must be an object.');
      }
      parsed = value;
    } catch (err: any) {
      setDbMessage({ type: 'err', text: err?.message || 'Invalid JSON payload.' });
      return;
    }

    setSavingRow(true);
    try {
      await updateDoc(doc(db, selectedTable, id), parsed);
      setEditingId(null);
      setEditJson('');
      setDbMessage({ type: 'ok', text: `Updated row ${id}.` });
    } catch (err: any) {
      setDbMessage({ type: 'err', text: err?.message || 'Failed to update row.' });
    } finally {
      setSavingRow(false);
    }
  };

  const handleDeleteRow = async (id: string) => {
    setDbMessage(null);
    try {
      await deleteDoc(doc(db, selectedTable, id));
      setConfirmDeleteId(null);
      setDbMessage({ type: 'ok', text: `Deleted row ${id}.` });
    } catch (err: any) {
      setDbMessage({ type: 'err', text: err?.message || 'Failed to delete row.' });
    }
  };

  const handleProfileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!user?.uid) {
      setStorageMessage({ type: 'err', text: 'Sign in first to upload to Supabase Storage.' });
      return;
    }
    setUploadingProfile(true);
    setStorageMessage(null);
    try {
      await ensureSupabaseClient();
      const dataUrl = await readFileAsDataUrl(file);
      const resultUrl = await uploadProfilePictureToStorage(user.uid, dataUrl, file.name);
      setUploadedProfileUrl(resultUrl);
      setStorageMessage({
        type: 'ok',
        text: resultUrl.startsWith('data:')
          ? 'Storage upload skipped (check bucket policy). Returned local preview URL.'
          : 'Uploaded profile picture to Supabase Storage.',
      });
    } catch (err: any) {
      setStorageMessage({ type: 'err', text: err?.message || 'Profile upload failed.' });
    } finally {
      setUploadingProfile(false);
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!user?.uid) {
      setStorageMessage({ type: 'err', text: 'Sign in first to upload to Supabase Storage.' });
      return;
    }
    setUploadingDoc(true);
    setStorageMessage(null);
    try {
      await ensureSupabaseClient();
      const dataUrl = await readFileAsDataUrl(file);
      const resultUrl = await uploadDocumentToStorage(
        user.uid,
        docFolder,
        dataUrl,
        file.name,
        file.type || undefined
      );
      setUploadedDocUrl(resultUrl);
      setStorageMessage({
        type: 'ok',
        text: resultUrl.startsWith('data:')
          ? 'Storage upload skipped (check bucket policy). Returned local preview URL.'
          : `Uploaded file to documents/${docFolder}.`,
      });
    } catch (err: any) {
      setStorageMessage({ type: 'err', text: err?.message || 'Document upload failed.' });
    } finally {
      setUploadingDoc(false);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleRows = normalizedQuery
    ? rows.filter(
        (row) =>
          row.id.toLowerCase().includes(normalizedQuery) ||
          JSON.stringify(row.data).toLowerCase().includes(normalizedQuery)
      )
    : rows;

  if (!user) {
    return (
      <AuthScreen
        authMode={authMode}
        email={email}
        password={password}
        authBusy={authBusy}
        authMessage={authMessage}
        connStatus={connStatus}
        connError={connError}
        missingEnvVars={missingEnvVars}
        onModeChange={(nextMode) => {
          setAuthMode(nextMode);
          setAuthMessage(null);
        }}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onSubmit={handleAuthSubmit}
        onGoogleSignIn={() => void handleGoogleSignIn()}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f5f7] text-[#111827]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white">
        <div className="mx-auto flex min-h-14 max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:flex-nowrap sm:gap-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <Database className="h-5 w-5 shrink-0 text-emerald-600" />
            <h1 className="truncate text-base font-bold tracking-tight">Supabase</h1>
          </div>

          {user && (
            <div className="order-3 w-full sm:order-2 sm:max-w-md sm:flex-1">
              <label className="relative block">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSearchQuery(next);
                    if (next.trim() && activeTab !== 'database') {
                      setActiveTab('database');
                    }
                  }}
                  placeholder={`Search ${SUPABASE_TABLES.find((t) => t.key === selectedTable)?.label || 'records'}...`}
                  aria-label="Search Supabase records"
                  className="w-full rounded-full border border-gray-200 bg-gray-50 py-2 pr-9 pl-10 text-sm text-gray-900 placeholder-gray-400 outline-none transition focus:border-emerald-600 focus:bg-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </label>
            </div>
          )}

          <div className="order-2 flex items-center gap-2 shrink-0 sm:order-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                connStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-700'
                  : connStatus === 'error'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-gray-100 text-gray-600'
              }`}
            >
              {connStatus === 'connected' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : connStatus === 'error' ? (
                <XCircle className="h-3.5 w-3.5" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {connStatus === 'connected'
                ? 'Connected'
                : connStatus === 'error'
                  ? 'Disconnected'
                  : 'Checking'}
            </span>
            <button
              type="button"
              onClick={() => void verifyConnection()}
              aria-label="Recheck Supabase connection"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 text-gray-600 transition hover:bg-gray-100"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${connStatus === 'checking' ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {/* Connection summary */}
        <section className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <span className="text-gray-500">Project host: </span>
              <span className="font-mono text-xs font-medium text-gray-900">
                {activeHost || 'Not configured'}
              </span>
            </div>
            <div className="text-xs text-gray-500">
              Session:{' '}
              <span className="font-medium text-gray-900">
                {user ? user.email || user.uid : 'Signed out'}
              </span>
            </div>
          </div>
          {connStatus === 'error' && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {connError}
              {missingEnvVars.length > 0 && (
                <span className="ml-1 font-mono">({missingEnvVars.join(', ')})</span>
              )}
            </div>
          )}
        </section>

        {/* Feature switcher */}
        <nav className="flex flex-wrap gap-2" aria-label="Supabase features">
          {[
            { id: 'auth' as const, label: 'Auth', icon: ShieldCheck },
            { id: 'database' as const, label: 'Database', icon: Database },
            { id: 'storage' as const, label: 'Storage', icon: HardDriveUpload },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* AUTH */}
        {activeTab === 'auth' && (
          <section className="max-w-lg rounded-xl border border-gray-200 bg-white p-6">
            <h2 className="text-lg font-bold">Authentication</h2>
            <p className="mt-1 text-sm text-gray-500">
              Sign in, create an account, or continue with Google using Supabase Auth.
            </p>

            {user ? (
              <div className="mt-5 space-y-4">
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
                  <p className="font-semibold text-gray-900">{user.displayName || user.email}</p>
                  <p className="mt-0.5 text-xs text-gray-600">{user.email}</p>
                  <p className="mt-2 font-mono text-[11px] text-gray-500">UID: {user.uid}</p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    Email verified: {user.emailVerified ? 'Yes' : 'No'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3">
                <div className="grid grid-cols-2 rounded-lg bg-gray-100 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signin');
                      setAuthMessage(null);
                    }}
                    className={`rounded-md py-2 transition ${
                      authMode === 'signin' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      setAuthMessage(null);
                    }}
                    className={`rounded-md py-2 transition ${
                      authMode === 'signup' ? 'bg-white text-gray-900 shadow-xs' : 'text-gray-600'
                    }`}
                  >
                    Sign up
                  </button>
                </div>

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                />

                <button
                  type="submit"
                  disabled={authBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {authBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {authMode === 'signin' ? 'Sign in' : 'Create account'}
                </button>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-900 transition hover:bg-gray-50 disabled:opacity-50"
                >
                  Continue with Google
                </button>
              </form>
            )}

            {authMessage && (
              <p
                className={`mt-3 text-xs font-medium ${
                  authMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {authMessage.text}
              </p>
            )}
          </section>
        )}

        {/* DATABASE */}
        {activeTab === 'database' && (
          <section className="space-y-4">
            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex flex-wrap gap-2">
                {SUPABASE_TABLES.map((tbl) => (
                  <button
                    key={tbl.key}
                    type="button"
                    onClick={() => setSelectedTable(tbl.key)}
                    className={`rounded-full px-3.5 py-1.5 font-mono text-xs font-semibold transition ${
                      selectedTable === tbl.key
                        ? 'bg-emerald-600 text-white'
                        : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {tbl.label}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={handleAddRow}
              className="rounded-xl border border-gray-200 bg-white p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">
                  Insert row into{' '}
                  <span className="font-mono text-emerald-700">
                    {SUPABASE_TABLES.find((t) => t.key === selectedTable)?.label}
                  </span>
                </h2>
                <button
                  type="submit"
                  disabled={savingRow}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {savingRow ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  Insert
                </button>
              </div>
              <textarea
                value={newJson}
                onChange={(e) => setNewJson(e.target.value)}
                rows={4}
                spellCheck={false}
                className="w-full rounded-lg border border-gray-300 bg-gray-50 p-3 font-mono text-xs text-gray-900 outline-none focus:border-emerald-600"
              />
              {dbMessage && (
                <p
                  className={`text-xs font-medium ${
                    dbMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {dbMessage.text}
                </p>
              )}
            </form>

            <div className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  Live rows{' '}
                  <span className="text-gray-400">
                    ({normalizedQuery ? `${visibleRows.length} of ${rows.length}` : rows.length})
                  </span>
                </h3>
                {loadingRows && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
              </div>

              {visibleRows.length === 0 && !loadingRows ? (
                <p className="py-8 text-center text-sm text-gray-500">
                  {normalizedQuery
                    ? `No rows match "${searchQuery.trim()}".`
                    : 'No rows found in this table.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {visibleRows.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-lg border border-gray-200 bg-gray-50 p-3"
                    >
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-gray-800">
                          {row.id}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {editingId === row.id ? (
                            <>
                              <button
                                type="button"
                                disabled={savingRow}
                                onClick={() => void handleSaveEdit(row.id)}
                                className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditJson('');
                                }}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-gray-300 bg-white text-gray-600 hover:bg-gray-100"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : confirmDeleteId === row.id ? (
                            <>
                              <span className="text-xs font-medium text-red-700">Delete?</span>
                              <button
                                type="button"
                                onClick={() => void handleDeleteRow(row.id)}
                                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(row.id);
                                  setEditJson(JSON.stringify(row.data, null, 2));
                                  setConfirmDeleteId(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(row.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {editingId === row.id ? (
                        <textarea
                          value={editJson}
                          onChange={(e) => setEditJson(e.target.value)}
                          rows={6}
                          spellCheck={false}
                          className="w-full rounded-md border border-gray-300 bg-white p-2.5 font-mono text-xs outline-none focus:border-emerald-600"
                        />
                      ) : (
                        <pre className="max-h-52 overflow-auto rounded-md bg-white p-2.5 font-mono text-[11px] text-gray-700">
                          {JSON.stringify(row.data, null, 2)}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* STORAGE */}
        {activeTab === 'storage' && (
          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold">Profile Pictures Bucket</h2>
                <p className="mt-0.5 font-mono text-xs text-gray-500">profile-pictures</p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700">
                {uploadingProfile ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Upload image
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleProfileUpload}
                  disabled={uploadingProfile}
                  className="sr-only"
                />
              </label>
              {uploadedProfileUrl && (
                <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <img
                    src={uploadedProfileUrl}
                    alt="Uploaded profile"
                    className="h-32 w-32 rounded-lg object-cover border border-gray-200"
                  />
                  <p className="break-all font-mono text-[11px] text-gray-600">
                    {uploadedProfileUrl.startsWith('data:')
                      ? 'Returned local data URL'
                      : uploadedProfileUrl}
                  </p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold">Documents Bucket</h2>
                <p className="mt-0.5 font-mono text-xs text-gray-500">documents/{docFolder}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(['market-images', 'id-documents', 'payment-proofs'] as const).map((folder) => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setDocFolder(folder)}
                    className={`rounded-full px-3 py-1 font-mono text-xs font-semibold transition ${
                      docFolder === folder
                        ? 'bg-gray-900 text-white'
                        : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {folder}
                  </button>
                ))}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700">
                {uploadingDoc ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                Upload file
                <input
                  type="file"
                  onChange={handleDocumentUpload}
                  disabled={uploadingDoc}
                  className="sr-only"
                />
              </label>
              {uploadedDocUrl && (
                <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <p className="break-all font-mono text-[11px] text-gray-600">
                    {uploadedDocUrl.startsWith('data:')
                      ? 'Returned local data URL'
                      : uploadedDocUrl}
                  </p>
                </div>
              )}
            </div>

            {storageMessage && (
              <p
                className={`md:col-span-2 text-xs font-medium ${
                  storageMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                }`}
              >
                {storageMessage.text}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
