import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HardDriveUpload,
  Inbox,
  Loader2,
  LogOut,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Tag,
  Trash2,
  Upload,
  User,
  Users,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import {
  checkSupabaseConnection,
  ensureSupabaseClient,
  supabaseHost,
  uploadDocumentToStorage,
  uploadProfilePictureToStorage,
} from './lib/supabase';
import { AuthScreen } from './components/AuthScreen';
import { CreateListingModal, type ListingPayload } from './components/CreateListingModal';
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

type WorkspaceSection = 'database' | 'storage' | 'auth';
type DocumentFolder = 'id-documents' | 'payment-proofs' | 'market-images';

const SUPABASE_TABLES: Array<{
  key: string;
  label: string;
  title: string;
  icon: LucideIcon;
}> = [
  { key: 'marketListings', label: 'market_listings', title: 'Marketplace', icon: Store },
  { key: 'services', label: 'services', title: 'Services', icon: Briefcase },
  { key: 'marketRequests', label: 'market_requests', title: 'Requests', icon: Inbox },
  { key: 'hireRequests', label: 'hire_requests', title: 'Hire requests', icon: Inbox },
  { key: 'users', label: 'users', title: 'Users', icon: Users },
  { key: 'referrals', label: 'referrals', title: 'Referrals', icon: Users },
  { key: 'platform', label: 'platform_settings', title: 'Settings', icon: Settings },
];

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

function getRecordImages(data: Record<string, any>): string[] {
  const out: string[] = [];
  if (Array.isArray(data.images)) {
    for (const val of data.images) {
      if (typeof val === 'string' && val.trim() && !out.includes(val.trim())) {
        out.push(val.trim());
      }
    }
  }
  const single = [data.image, data.imageUrl, data.coverImage, data.photoURL, data.avatarUrl, data.avatar];
  for (const val of single) {
    if (typeof val === 'string' && val.trim() && !out.includes(val.trim())) {
      out.push(val.trim());
    }
  }
  return out;
}

function getRecordImage(data: Record<string, any>): string {
  return getRecordImages(data)[0] || '';
}

function getRecordTitle(data: Record<string, any>, fallbackId: string): string {
  const candidates = [
    data.title,
    data.name,
    data.companyName,
    data.serviceName,
    data.jobTitle,
    data.listingTitle,
    data.email,
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return fallbackId;
}

function getRecordPrice(data: Record<string, any>): string {
  if (typeof data.priceOrReward === 'string' && data.priceOrReward.trim()) {
    return data.priceOrReward.trim();
  }
  if (data.price !== undefined && data.price !== null && String(data.price).trim() !== '') {
    return typeof data.price === 'number' ? data.price.toLocaleString() : String(data.price);
  }
  if (data.rate !== undefined && data.rate !== null && String(data.rate).trim() !== '') {
    return String(data.rate);
  }
  if (data.salary !== undefined && data.salary !== null && String(data.salary).trim() !== '') {
    return String(data.salary);
  }
  return '';
}

function getRecordMeta(data: Record<string, any>): string {
  const parts = [data.location, data.category || data.trade, data.status]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .slice(0, 2);
  return parts.join(' · ');
}

function RecordThumbnail({
  src,
  alt,
  Icon,
}: {
  src: string;
  alt: string;
  Icon: LucideIcon;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#e4e6eb] text-[#65676b]">
        <Icon className="h-10 w-10 stroke-[1.5]" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
    />
  );
}

export default function App() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('database');

  // Connection state
  const [connStatus, setConnStatus] = useState<'checking' | 'connected' | 'error'>('checking');
  const [connError, setConnError] = useState('');
  const [missingEnvVars, setMissingEnvVars] = useState<string[]>([]);
  const [activeHost, setActiveHost] = useState(supabaseHost || '');

  // Auth state
  const [user, setUser] = useState<AppAuthUser | null>(auth.currentUser);
  const [skippedAuth, setSkippedAuth] = useState(false);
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
  const [searchQuery, setSearchQuery] = useState('');

  // Create & Detail modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [listingModalOpen, setListingModalOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<TableRecord | null>(null);
  const [newJson, setNewJson] = useState('{\n  "title": "",\n  "price": 0,\n  "location": ""\n}');
  const [savingRow, setSavingRow] = useState(false);
  const [selectedRow, setSelectedRow] = useState<TableRecord | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [editingRow, setEditingRow] = useState(false);
  const [editJson, setEditJson] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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
    if (!user && !skippedAuth) return;
    setLoadingRows(true);
    setSelectedRow(null);
    setEditingRow(false);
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
  }, [user, skippedAuth, selectedTable]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        await signInWithEmailPassword(auth, email, password);
        setPassword('');
        setActiveSection('database');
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
          setActiveSection('database');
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
      setSkippedAuth(false);
      setSelectedRow(null);
      setAuthMode('signup');
      setAuthMessage({ type: 'ok', text: 'Signed out.' });
    } catch (err: any) {
      setAuthMessage({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenCreate = () => {
    setDbMessage(null);
    if (selectedTable === 'marketListings' || activeSection !== 'database') {
      if (!user) {
        setSkippedAuth(false);
        setAuthMode('signup');
        setAuthMessage({ type: 'err', text: 'Sign in or create an account to post a listing.' });
        return;
      }
      setEditingListing(null);
      setListingModalOpen(true);
    } else {
      setCreateOpen(true);
    }
  };

  const handleSaveListing = async (payload: ListingPayload, existingId?: string) => {
    if (existingId) {
      await updateDoc(doc(db, 'marketListings', existingId), payload);
      setSelectedRow({ id: existingId, data: payload });
      setDbMessage({ type: 'ok', text: 'Listing updated.' });
    } else {
      await addDoc(collection(db, 'marketListings'), payload);
      setSelectedTable('marketListings');
      setActiveSection('database');
      setDbMessage({ type: 'ok', text: 'Listing posted for everyone to view.' });
    }
    setEditingListing(null);
    setListingModalOpen(false);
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
      setCreateOpen(false);
      setDbMessage({ type: 'ok', text: `Inserted row ${created.id}.` });
    } catch (err: any) {
      setDbMessage({ type: 'err', text: err?.message || 'Failed to insert row.' });
    } finally {
      setSavingRow(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!selectedRow) return;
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
      await updateDoc(doc(db, selectedTable, selectedRow.id), parsed);
      setSelectedRow({ id: selectedRow.id, data: { ...selectedRow.data, ...parsed } });
      setEditingRow(false);
      setDbMessage({ type: 'ok', text: `Updated row ${selectedRow.id}.` });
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
      setSelectedRow(null);
      setEditingRow(false);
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

  const activeTableMeta = SUPABASE_TABLES.find((t) => t.key === selectedTable) || SUPABASE_TABLES[0];
  const ActiveTableIcon = activeTableMeta.icon;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleRows = normalizedQuery
    ? rows.filter(
        (row) =>
          row.id.toLowerCase().includes(normalizedQuery) ||
          JSON.stringify(row.data).toLowerCase().includes(normalizedQuery)
      )
    : rows;

  if (!user && !skippedAuth) {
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
        onSkip={() => {
          setSkippedAuth(true);
          setActiveSection('database');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#f0f2f5] text-[#1c1e21]">
      {/* Sticky top bar: NewGiGs app name stacked directly on top of the search bar */}
      <header className="sticky top-0 z-30 flex flex-col items-center justify-center gap-2 border-b border-[#ced0d4] bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <span className="text-xl font-extrabold leading-none tracking-tight text-[#3f0b0e]">
          NewGiGs
        </span>
        <label className="relative w-full max-w-xl">
          <Search className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#65676b]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              const next = e.target.value;
              setSearchQuery(next);
              if (next.trim() && activeSection !== 'database') {
                setActiveSection('database');
              }
            }}
            placeholder={`Search ${activeTableMeta.title}...`}
            aria-label="Search Marketplace"
            className="h-10 w-full rounded-full bg-[#f0f2f5] pr-10 pl-11 text-[15px] text-[#1c1e21] placeholder-[#65676b] outline-none transition focus:bg-[#e9ebef] focus:ring-2 focus:ring-[#1877f2]/25"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[#d8dadf] text-[#1c1e21] transition hover:bg-[#c9ccd1]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
      </header>

      <div className="mx-auto flex w-full max-w-[1600px]">
        {/* Persistent Facebook Marketplace-style Left Rail (Desktop) */}
        <aside className="sticky top-[89px] hidden h-[calc(100vh-89px)] w-[300px] shrink-0 flex-col border-r border-[#ced0d4] bg-white lg:flex">
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <h1 className="px-2 text-2xl font-bold tracking-tight text-[#1c1e21]">Marketplace</h1>

            <div className="mt-4">
              <button
                type="button"
                onClick={handleOpenCreate}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#1877f2] px-3 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {selectedTable === 'marketListings' || activeSection !== 'database'
                    ? 'Create listing'
                    : 'Create new row'}
                </span>
              </button>
            </div>

            <div className="my-4 border-t border-[#e4e6eb]" />

            <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wide text-[#65676b]">
              Categories
            </p>
            <nav className="space-y-0.5" aria-label="Marketplace tables">
              {SUPABASE_TABLES.map((tbl) => {
                const Icon = tbl.icon;
                const active = activeSection === 'database' && selectedTable === tbl.key;
                return (
                  <button
                    key={tbl.key}
                    type="button"
                    onClick={() => {
                      setSelectedTable(tbl.key);
                      setActiveSection('database');
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-[15px] font-medium transition ${
                      active
                        ? 'bg-[#e7f3ff] text-[#1877f2]'
                        : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        active ? 'bg-[#1877f2] text-white' : 'bg-[#e4e6eb] text-[#1c1e21]'
                      }`}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{tbl.title}</span>
                  </button>
                );
              })}
            </nav>

            <div className="my-4 border-t border-[#e4e6eb]" />

            <p className="mb-1.5 px-2 text-xs font-semibold uppercase tracking-wide text-[#65676b]">
              Supabase
            </p>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => setActiveSection('storage')}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-[15px] font-medium transition ${
                  activeSection === 'storage'
                    ? 'bg-[#e7f3ff] text-[#1877f2]'
                    : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    activeSection === 'storage'
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-[#e4e6eb] text-[#1c1e21]'
                  }`}
                >
                  <HardDriveUpload className="h-[18px] w-[18px]" />
                </span>
                <span>Storage</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('auth')}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-[15px] font-medium transition ${
                  activeSection === 'auth'
                    ? 'bg-[#e7f3ff] text-[#1877f2]'
                    : 'text-[#1c1e21] hover:bg-[#f0f2f5]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    activeSection === 'auth'
                      ? 'bg-[#1877f2] text-white'
                      : 'bg-[#e4e6eb] text-[#1c1e21]'
                  }`}
                >
                  <ShieldCheck className="h-[18px] w-[18px]" />
                </span>
                <span className="truncate">{user ? user.email || 'Account' : 'Sign in'}</span>
              </button>

              {user && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-[15px] font-medium text-[#1c1e21] transition hover:bg-[#f0f2f5] disabled:opacity-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21]">
                    <LogOut className="h-[18px] w-[18px]" />
                  </span>
                  <span>Sign out</span>
                </button>
              )}
            </div>
          </div>

          {/* Subtle connection footer in sidebar */}
          <div className="flex items-center justify-between gap-2 border-t border-[#e4e6eb] px-4 py-3 text-xs text-[#65676b]">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
              {connStatus === 'connected' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : connStatus === 'error' ? (
                <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              )}
              <span className="truncate font-mono">
                {activeHost || (connStatus === 'connected' ? 'Connected' : 'Supabase')}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void verifyConnection()}
              aria-label="Recheck Supabase connection"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#65676b] hover:bg-[#f0f2f5]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${connStatus === 'checking' ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </aside>

        {/* Main Marketplace Content */}
        <main className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-6">
          {/* Mobile horizontal navigation pills */}
          <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#1877f2] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {selectedTable === 'marketListings' || activeSection !== 'database'
                ? 'Post listing'
                : 'Create'}
            </button>
            {SUPABASE_TABLES.map((tbl) => {
              const active = activeSection === 'database' && selectedTable === tbl.key;
              return (
                <button
                  key={tbl.key}
                  type="button"
                  onClick={() => {
                    setSelectedTable(tbl.key);
                    setActiveSection('database');
                  }}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-[#e7f3ff] text-[#1877f2]'
                      : 'bg-white text-[#1c1e21] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                  }`}
                >
                  {tbl.title}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setActiveSection('storage')}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeSection === 'storage'
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'bg-white text-[#1c1e21] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
              }`}
            >
              Storage
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('auth')}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                activeSection === 'auth'
                  ? 'bg-[#e7f3ff] text-[#1877f2]'
                  : 'bg-white text-[#1c1e21] shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
              }`}
            >
              {user ? 'Account' : 'Sign in'}
            </button>
          </div>

          {connStatus === 'error' && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              <span>
                {connError}
                {missingEnvVars.length > 0 && (
                  <span className="ml-1 font-mono">({missingEnvVars.join(', ')})</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => void verifyConnection()}
                className="font-semibold underline hover:text-red-900"
              >
                Retry
              </button>
            </div>
          )}

          {/* DATABASE — Facebook Marketplace Thumbnail Grid */}
          {activeSection === 'database' && (
            <section>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-[#1c1e21]">
                    {normalizedQuery ? `Results for "${searchQuery.trim()}"` : activeTableMeta.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#65676b]">
                    <span className="font-mono">{activeTableMeta.label}</span>
                    {' · '}
                    <span className="tabular-nums">
                      {normalizedQuery
                        ? `${visibleRows.length} of ${rows.length} rows`
                        : `${rows.length} ${rows.length === 1 ? 'item' : 'items'}`}
                    </span>
                  </p>
                </div>
                {loadingRows && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#65676b]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Syncing
                  </span>
                )}
              </div>

              {dbMessage && (
                <div
                  className={`mb-4 flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-medium ${
                    dbMessage.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  <span>{dbMessage.text}</span>
                  <button
                    type="button"
                    onClick={() => setDbMessage(null)}
                    aria-label="Dismiss message"
                    className="ml-3 rounded-full p-0.5 hover:bg-black/5"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {visibleRows.length === 0 && !loadingRows ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-[#e4e6eb] bg-white px-6 py-16 text-center">
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#f0f2f5] text-[#65676b]">
                    <ActiveTableIcon className="h-7 w-7 stroke-[1.5]" />
                  </div>
                  <p className="text-base font-semibold text-[#1c1e21]">
                    {normalizedQuery ? 'No matching items' : `No items in ${activeTableMeta.title}`}
                  </p>
                  <p className="mt-1 max-w-sm text-sm text-[#65676b]">
                    {normalizedQuery
                      ? 'Try a different search term or clear the search bar.'
                      : 'Create a new row to store it in Supabase.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (normalizedQuery) {
                        setSearchQuery('');
                      } else {
                        handleOpenCreate();
                      }
                    }}
                    className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-[#1877f2] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                  >
                    {normalizedQuery ? (
                      'Clear search'
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        {selectedTable === 'marketListings' ? 'Create listing' : 'Create new row'}
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4 2xl:grid-cols-5">
                  {visibleRows.map((row) => {
                    const img = getRecordImage(row.data);
                    const title = getRecordTitle(row.data, row.id);
                    const price = getRecordPrice(row.data);
                    const meta = getRecordMeta(row.data);

                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => {
                          setSelectedRow(row);
                          setActivePhotoIdx(0);
                          setEditingRow(false);
                          setEditJson(JSON.stringify(row.data, null, 2));
                          setConfirmDeleteId(null);
                        }}
                        className="group flex flex-col overflow-hidden rounded-lg bg-white text-left shadow-[0_1px_2px_rgba(0,0,0,0.08)] transition hover:shadow-[0_4px_12px_rgba(0,0,0,0.12)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1877f2]"
                      >
                        <div className="aspect-square w-full overflow-hidden bg-[#e4e6eb]">
                          <RecordThumbnail src={img} alt={title} Icon={ActiveTableIcon} />
                        </div>
                        <div className="flex flex-1 flex-col p-2.5 sm:p-3">
                          {price && (
                            <p className="truncate text-[16px] font-bold leading-snug text-[#1c1e21]">
                              {price}
                            </p>
                          )}
                          <p
                            className={`line-clamp-2 text-[14px] leading-snug text-[#1c1e21] ${
                              price ? 'mt-0.5 font-normal' : 'font-semibold'
                            }`}
                          >
                            {title}
                          </p>
                          <p className="mt-1 truncate text-[12px] text-[#65676b]">
                            {meta || row.id}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* STORAGE */}
          {activeSection === 'storage' && (
            <section className="space-y-4">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-[#1c1e21]">Storage</h2>
                <p className="mt-0.5 text-xs text-[#65676b]">
                  Upload images and documents to Supabase Storage buckets.
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-4 rounded-xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
                  <div>
                    <h3 className="text-base font-bold text-[#1c1e21]">Profile pictures</h3>
                    <p className="mt-0.5 font-mono text-xs text-[#65676b]">profile-pictures</p>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]">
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
                    <div className="space-y-2 rounded-lg bg-[#f0f2f5] p-3">
                      <img
                        src={uploadedProfileUrl}
                        alt="Uploaded profile"
                        className="h-32 w-32 rounded-lg border border-[#e4e6eb] object-cover"
                      />
                      <p className="break-all font-mono text-[11px] text-[#65676b]">
                        {uploadedProfileUrl.startsWith('data:')
                          ? 'Returned local data URL'
                          : uploadedProfileUrl}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-4 rounded-xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
                  <div>
                    <h3 className="text-base font-bold text-[#1c1e21]">Documents</h3>
                    <p className="mt-0.5 font-mono text-xs text-[#65676b]">
                      documents/{docFolder}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(['market-images', 'id-documents', 'payment-proofs'] as const).map((folder) => (
                      <button
                        key={folder}
                        type="button"
                        onClick={() => setDocFolder(folder)}
                        className={`rounded-full px-3.5 py-1.5 font-mono text-xs font-semibold transition ${
                          docFolder === folder
                            ? 'bg-[#e7f3ff] text-[#1877f2]'
                            : 'bg-[#e4e6eb] text-[#1c1e21] hover:bg-[#d8dadf]'
                        }`}
                      >
                        {folder}
                      </button>
                    ))}
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]">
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
                    <div className="space-y-2 rounded-lg bg-[#f0f2f5] p-3">
                      <p className="break-all font-mono text-[11px] text-[#65676b]">
                        {uploadedDocUrl.startsWith('data:')
                          ? 'Returned local data URL'
                          : uploadedDocUrl}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {storageMessage && (
                <p
                  className={`text-xs font-medium ${
                    storageMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {storageMessage.text}
                </p>
              )}
            </section>
          )}

          {/* ACCOUNT / AUTH */}
          {activeSection === 'auth' && (
            <section className="max-w-md space-y-4 rounded-xl bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
              <h2 className="text-xl font-bold tracking-tight text-[#1c1e21]">Account</h2>
              {user ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 rounded-lg bg-[#f0f2f5] p-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1877f2] text-base font-bold text-white">
                      {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1c1e21]">
                        {user.displayName || user.email}
                      </p>
                      <p className="truncate text-xs text-[#65676b]">{user.email}</p>
                      <p className="mt-1 truncate font-mono text-[11px] text-[#65676b]">
                        {user.uid}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleSignOut()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#e4e6eb] px-4 py-2.5 text-sm font-semibold text-[#1c1e21] transition hover:bg-[#d8dadf] disabled:opacity-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-sm text-[#65676b]">
                    You are currently browsing without an account. Sign in or create an account to
                    save items and upload files to Supabase Storage.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSkippedAuth(false);
                      setAuthMode('signup');
                    }}
                    className="inline-flex w-full items-center justify-center rounded-lg bg-[#1877f2] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#166fe5]"
                  >
                    Open sign-up screen
                  </button>
                </div>
              )}
              {authMessage && (
                <p
                  className={`text-xs font-medium ${
                    authMessage.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {authMessage.text}
                </p>
              )}
            </section>
          )}
        </main>
      </div>

      {/* CREATE ROW MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleAddRow}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl bg-white p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#e4e6eb] pb-3">
              <div>
                <h2 className="text-lg font-bold text-[#1c1e21]">Create new row</h2>
                <p className="font-mono text-xs text-[#65676b]">{activeTableMeta.label}</p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] hover:bg-[#d8dadf]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="mb-1.5 block text-xs font-semibold text-[#65676b]">
              JSON payload
            </label>
            <textarea
              value={newJson}
              onChange={(e) => setNewJson(e.target.value)}
              rows={8}
              spellCheck={false}
              className="w-full rounded-lg border border-[#ced0d4] bg-[#f0f2f5] p-3 font-mono text-xs text-[#1c1e21] outline-none focus:border-[#1877f2] focus:bg-white"
            />

            {dbMessage && dbMessage.type === 'err' && (
              <p className="mt-2 text-xs font-medium text-red-600">{dbMessage.text}</p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg bg-[#e4e6eb] px-4 py-2 text-sm font-semibold text-[#1c1e21] hover:bg-[#d8dadf]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRow}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166fe5] disabled:opacity-50"
              >
                {savingRow && <Loader2 className="h-4 w-4 animate-spin" />}
                Save to Supabase
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE / EDIT MARKETPLACE LISTING MODAL */}
      {listingModalOpen && user && (
        <CreateListingModal
          userId={user.uid}
          defaultSellerName={user.displayName || user.email?.split('@')[0] || 'Seller'}
          defaultContact={user.email || ''}
          initialListing={editingListing}
          onSave={handleSaveListing}
          onClose={() => {
            setListingModalOpen(false);
            setEditingListing(null);
          }}
        />
      )}

      {/* RECORD DETAIL MODAL (Facebook Marketplace split layout with photo gallery) */}
      {selectedRow && (() => {
        const photos = getRecordImages(selectedRow.data);
        const safeIdx = photos.length > 0 ? Math.min(activePhotoIdx, photos.length - 1) : 0;
        const isMarketplaceListing = selectedTable === 'marketListings';
        const isOwner = Boolean(
          user && (!selectedRow.data.userId || selectedRow.data.userId === user.uid)
        );
        const canModify = isMarketplaceListing ? isOwner : true;

        return (
          <div
            className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4"
            onClick={() => {
              setSelectedRow(null);
              setEditingRow(false);
              setConfirmDeleteId(null);
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="grid max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-xl bg-white shadow-2xl md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"
            >
              <div className="relative flex aspect-square max-h-[420px] flex-col items-center justify-center bg-[#1c1e21]/5 md:aspect-auto md:max-h-[90vh]">
                <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#e4e6eb]">
                  <RecordThumbnail
                    src={photos[safeIdx] || ''}
                    alt={getRecordTitle(selectedRow.data, selectedRow.id)}
                    Icon={ActiveTableIcon}
                  />
                  {photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActivePhotoIdx((safeIdx - 1 + photos.length) % photos.length)}
                        aria-label="Previous photo"
                        className="absolute left-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1c1e21] shadow-md transition hover:bg-white"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePhotoIdx((safeIdx + 1) % photos.length)}
                        aria-label="Next photo"
                        className="absolute right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#1c1e21] shadow-md transition hover:bg-white"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                      <div className="absolute bottom-3 flex gap-1.5 rounded-full bg-black/50 px-2.5 py-1.5">
                        {photos.map((photo, idx) => (
                          <button
                            key={`${idx}-${photo.slice(0, 16)}`}
                            type="button"
                            onClick={() => setActivePhotoIdx(idx)}
                            aria-label={`View photo ${idx + 1}`}
                            className={`h-2 w-2 rounded-full transition ${
                              idx === safeIdx ? 'bg-white' : 'bg-white/45 hover:bg-white/75'
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="flex max-h-[55vh] flex-col overflow-y-auto p-5 md:max-h-[90vh]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold leading-snug text-[#1c1e21]">
                      {getRecordTitle(selectedRow.data, selectedRow.id)}
                    </h2>
                    {getRecordPrice(selectedRow.data) && (
                      <p className="mt-1 text-lg font-bold text-[#1877f2]">
                        {getRecordPrice(selectedRow.data)}
                      </p>
                    )}
                    {getRecordMeta(selectedRow.data) && (
                      <p className="mt-1 text-xs text-[#65676b]">{getRecordMeta(selectedRow.data)}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRow(null);
                      setEditingRow(false);
                      setConfirmDeleteId(null);
                    }}
                    aria-label="Close details"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e4e6eb] text-[#1c1e21] hover:bg-[#d8dadf]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {canModify && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-[#e4e6eb] py-3">
                    {confirmDeleteId === selectedRow.id ? (
                      <>
                        <span className="text-xs font-semibold text-red-700">
                          Delete this {isMarketplaceListing ? 'listing' : 'row'}?
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRow(selectedRow.id)}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg bg-[#e4e6eb] px-3 py-1.5 text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : editingRow && !isMarketplaceListing ? (
                      <>
                        <button
                          type="button"
                          disabled={savingRow}
                          onClick={() => void handleSaveEdit()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1877f2] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166fe5] disabled:opacity-50"
                        >
                          {savingRow && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Save changes
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRow(false);
                            setEditJson(JSON.stringify(selectedRow.data, null, 2));
                          }}
                          className="rounded-lg bg-[#e4e6eb] px-3.5 py-2 text-xs font-semibold text-[#1c1e21] hover:bg-[#d8dadf]"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            if (isMarketplaceListing) {
                              setEditingListing(selectedRow);
                              setListingModalOpen(true);
                            } else {
                              setEditingRow(true);
                              setEditJson(JSON.stringify(selectedRow.data, null, 2));
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#e7f3ff] px-3.5 py-2 text-xs font-semibold text-[#1877f2] hover:bg-[#dbeafe]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(selectedRow.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                )}

                {isMarketplaceListing ? (
                  <div className="mt-4 flex-1 space-y-4">
                    <div className="space-y-2 text-sm text-[#1c1e21]">
                      {selectedRow.data.category && (
                        <div className="flex items-center gap-2 text-[#65676b]">
                          <Tag className="h-4 w-4 shrink-0" />
                          <span>
                            {selectedRow.data.category}
                            {selectedRow.data.condition ? ` · ${selectedRow.data.condition}` : ''}
                          </span>
                        </div>
                      )}
                      {selectedRow.data.location && (
                        <div className="flex items-center gap-2 text-[#65676b]">
                          <MapPin className="h-4 w-4 shrink-0" />
                          <span>{selectedRow.data.location}</span>
                        </div>
                      )}
                      {selectedRow.data.providerName && (
                        <div className="flex items-center gap-2 text-[#65676b]">
                          <User className="h-4 w-4 shrink-0" />
                          <span className="font-medium text-[#1c1e21]">
                            {selectedRow.data.providerName}
                          </span>
                        </div>
                      )}
                      {selectedRow.data.contact && (
                        <div className="flex items-center gap-2 text-[#65676b]">
                          <Phone className="h-4 w-4 shrink-0" />
                          <span className="break-all text-[#1877f2] font-medium">
                            {selectedRow.data.contact}
                          </span>
                        </div>
                      )}
                    </div>

                    {selectedRow.data.description && (
                      <div className="border-t border-[#e4e6eb] pt-3.5">
                        <h3 className="mb-1.5 text-sm font-bold text-[#1c1e21]">Description</h3>
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#4b4f56]">
                          {selectedRow.data.description}
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 flex-1">
                    <p className="mb-1.5 font-mono text-[11px] font-semibold text-[#65676b]">
                      ID: {selectedRow.id}
                    </p>
                    {editingRow ? (
                      <textarea
                        value={editJson}
                        onChange={(e) => setEditJson(e.target.value)}
                        rows={12}
                        spellCheck={false}
                        className="w-full rounded-lg border border-[#ced0d4] bg-[#f0f2f5] p-3 font-mono text-xs text-[#1c1e21] outline-none focus:border-[#1877f2] focus:bg-white"
                      />
                    ) : (
                      <pre className="max-h-72 overflow-auto rounded-lg bg-[#f0f2f5] p-3 font-mono text-[11px] leading-relaxed text-[#1c1e21]">
                        {JSON.stringify(selectedRow.data, null, 2)}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
