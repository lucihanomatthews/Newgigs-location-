import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Briefcase, Check, Eye, EyeOff, Loader2, LogOut, MapPin, Maximize2, Plus, ShieldCheck, X, Zap } from 'lucide-react';
import {
  addDoc,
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
import {
  GigTradeLocationPopup,
  type SelectedLocation,
} from './components/GigTradeLocationPopup';
import { UserAvatarOsmMap, type NavigationTarget } from './components/UserAvatarOsmMap';
import { NearbyGigsSheet, type NearbyGigItem } from './components/NearbyGigsSheet';
import { CreateGigModal, type NewGigPayload } from './components/CreateGigModal';
import { WaitingForOwnerOverlay } from './components/WaitingForOwnerOverlay';
import { AvatarPickerModal } from './components/AvatarPickerModal';
import { ToolsWallpaper } from './components/ToolsWallpaper';
import {
  currencyFromCountryCode,
  detectUserCurrency,
  type UserCurrencyInfo,
} from './lib/currency';

const LOCKED_LOCATION_KEY = 'newgigs_locked_location';

function loadLockedLocation(): SelectedLocation | null {
  try {
    const raw = localStorage.getItem(LOCKED_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Number.isFinite(Number(parsed.lat)) &&
      Number.isFinite(Number(parsed.lng)) &&
      typeof parsed.label === 'string' &&
      parsed.label.trim()
    ) {
      return {
        lat: Number(parsed.lat),
        lng: Number(parsed.lng),
        label: parsed.label,
        countryCode: typeof parsed.countryCode === 'string' ? parsed.countryCode : undefined,
      };
    }
  } catch {}
  return null;
}

function saveLockedLocation(loc: SelectedLocation) {
  try {
    localStorage.setItem(LOCKED_LOCATION_KEY, JSON.stringify(loc));
  } catch {}
}

function clearLockedLocation() {
  try {
    localStorage.removeItem(LOCKED_LOCATION_KEY);
  } catch {}
}

interface PendingApplication {
  requestId: string;
  gigId: string;
  gigTitle: string;
  ownerName: string;
  ownerPhotoURL?: string;
  destLat?: number;
  destLng?: number;
  destLabel: string;
}

interface GigOwnerAvatar {
  id: string;
  name: string;
  photoURL?: string;
}

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || 'G').slice(0, 2).toUpperCase();
}

const AVATAR_TONES = [
  'bg-slate-900 text-white',
  'bg-emerald-700 text-white',
  'bg-teal-700 text-white',
  'bg-sky-700 text-white',
  'bg-amber-700 text-white',
  'bg-rose-700 text-white',
];

function getTone(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function OwnerAvatar({ owner }: { owner: GigOwnerAvatar }) {
  const [imgFailed, setImgFailed] = useState(false);
  if (owner.photoURL && !imgFailed) {
    return (
      <img
        src={owner.photoURL}
        alt={owner.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-full w-full rounded-full object-cover"
      />
    );
  }
  return (
    <span
      className={`flex h-full w-full items-center justify-center rounded-full text-xs font-bold ${getTone(
        owner.id || owner.name
      )}`}
    >
      {getInitials(owner.name)}
    </span>
  );
}

export default function App() {
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminBypass, setAdminBypass] = useState(false);
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Real Supabase gig owners for the GiGs circle loader
  const [serviceRows, setServiceRows] = useState<Array<{ id: string; data: Record<string, any> }>>([]);
  const [userRows, setUserRows] = useState<Array<{ id: string; data: Record<string, any> }>>([]);
  const [loadingOwners, setLoadingOwners] = useState(true);

  // Gig trade + location popup, OpenStreetMap view & nearby gigs sheet
  const [popupOpen, setPopupOpen] = useState(false);
  const [selectedTrade, setSelectedTrade] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation | null>(() =>
    loadLockedLocation()
  );
  const [mapOpen, setMapOpen] = useState(false);
  const [mapMinimized, setMapMinimized] = useState(false);
  const [gigsOpen, setGigsOpen] = useState(false);
  const [gigsMinimized, setGigsMinimized] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    label: string;
    nonce: number;
  } | null>(null);
  const [applicationRows, setApplicationRows] = useState<
    Array<{ id: string; data: Record<string, any> }>
  >([]);
  const [createGigOpen, setCreateGigOpen] = useState(false);
  const [gigNotice, setGigNotice] = useState<string | null>(null);
  const [userCurrency, setUserCurrency] = useState<UserCurrencyInfo>(() => detectUserCurrency());
  const [waitingApp, setWaitingApp] = useState<PendingApplication | null>(null);
  const [waitingMinimized, setWaitingMinimized] = useState(false);
  const [cancelingRequest, setCancelingRequest] = useState(false);
  const [navigationTarget, setNavigationTarget] = useState<NavigationTarget | null>(null);
  const [incomingOpen, setIncomingOpen] = useState(false);
  const [updatingRequestId, setUpdatingRequestId] = useState<string | null>(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(null, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const isEntered = Boolean(user || adminBypass);

  useEffect(() => {
    if (!isEntered) return;
    setLoadingOwners(true);
    let servicesLoaded = false;
    let usersLoaded = false;

    const finishIfReady = () => {
      if (servicesLoaded && usersLoaded) setLoadingOwners(false);
    };

    const unsubServices = onSnapshot(
      collection(db, 'services'),
      (snap) => {
        setServiceRows(snap.docs.map((d) => ({ id: d.id, data: d.data() || {} })));
        servicesLoaded = true;
        finishIfReady();
      },
      () => {
        servicesLoaded = true;
        finishIfReady();
      }
    );

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        setUserRows(snap.docs.map((d) => ({ id: d.id, data: d.data() || {} })));
        usersLoaded = true;
        finishIfReady();
      },
      () => {
        usersLoaded = true;
        finishIfReady();
      }
    );

    const unsubHireRequests = onSnapshot(
      collection(db, 'hireRequests'),
      (snap) => {
        setApplicationRows(snap.docs.map((d) => ({ id: d.id, data: d.data() || {} })));
      },
      () => {}
    );

    return () => {
      unsubServices();
      unsubUsers();
      unsubHireRequests();
    };
  }, [isEntered]);

  // Deduplicate real gig owners from Supabase `services` and enrich with `users` profile photos
  const gigOwners = useMemo<GigOwnerAvatar[]>(() => {
    const profiles = new Map<string, { name: string; photoURL?: string }>();
    for (const row of userRows) {
      const d = row.data;
      const name =
        (typeof d.displayName === 'string' && d.displayName.trim()) ||
        (typeof d.email === 'string' && d.email.split('@')[0]) ||
        'Gig owner';
      const photoURL = typeof d.photoURL === 'string' && d.photoURL.trim() ? d.photoURL.trim() : undefined;
      profiles.set(row.id, { name, photoURL });
    }

    const byOwner = new Map<string, GigOwnerAvatar>();
    for (const row of serviceRows) {
      const d = row.data;
      const rt = String(d.recordType || '').toLowerCase();
      if (rt === 'vacancy' || rt === 'chat_message') continue;
      const ownerId = typeof d.userId === 'string' ? d.userId.trim() : '';
      if (!ownerId || byOwner.has(ownerId)) continue;

      const profile = profiles.get(ownerId);
      const name =
        profile?.name ||
        (typeof d.posterName === 'string' && d.posterName.trim()) ||
        'Gig owner';
      const photoURL =
        profile?.photoURL ||
        (typeof d.posterPhotoURL === 'string' && d.posterPhotoURL.trim()
          ? d.posterPhotoURL.trim()
          : undefined);

      byOwner.set(ownerId, { id: ownerId, name, photoURL });
    }

    // Fallback: if no services have been posted yet, include real user profiles that have photos
    if (byOwner.size === 0) {
      profiles.forEach((profile, id) => {
        if (profile.photoURL) {
          byOwner.set(id, { id, name: profile.name, photoURL: profile.photoURL });
        }
      });
    }

    return Array.from(byOwner.values());
  }, [serviceRows, userRows]);

  const currentUserProfile = useMemo(() => {
    const matched = user?.uid ? userRows.find((r) => r.id === user.uid)?.data : undefined;
    const name =
      (typeof matched?.displayName === 'string' && matched.displayName.trim()) ||
      (user?.displayName && user.displayName.trim()) ||
      (user?.email && user.email.split('@')[0]) ||
      'Admin';
    const photoURL =
      (typeof matched?.photoURL === 'string' && matched.photoURL.trim()) ||
      (user?.photoURL && user.photoURL.trim()) ||
      undefined;
    return { name, photoURL };
  }, [user, userRows]);

  const handleUpdateAvatar = async (newPhotoURL: string) => {
    const uid = user?.uid || 'guest_admin';
    const emailStr = user?.email || 'admin@newgigs.app';
    const nameStr = currentUserProfile.name;
    const existing = userRows.find((r) => r.id === uid)?.data || {};
    await addDoc(collection(db, 'users'), {
      ...existing,
      id: uid,
      email: emailStr,
      displayName: nameStr,
      photoURL: newPhotoURL,
      updatedAt: new Date().toISOString(),
    });
    setGigNotice('Profile picture logo updated successfully.');
    setTimeout(() => setGigNotice(null), 3000);
  };

  const currentApplicantId = user?.uid || 'guest_admin';

  const appliedServiceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of applicationRows) {
      const d = row.data || {};
      const cid = String(d.clientId || d.client_id || '').trim();
      const sid = String(d.serviceId || d.service_id || '').trim();
      if (sid && cid === currentApplicantId) {
        ids.add(sid);
      }
    }
    return ids;
  }, [applicationRows, currentApplicantId]);

  const availableGigCount = useMemo(() => {
    let count = 0;
    for (const row of serviceRows) {
      const rt = String(row.data?.recordType || '').toLowerCase();
      if (rt !== 'vacancy' && rt !== 'chat_message') count++;
    }
    return count;
  }, [serviceRows]);

  const incomingRequests = useMemo(() => {
    return applicationRows.filter((row) => {
      const d = row.data || {};
      const status = String(d.status || '').toLowerCase();
      if (status !== 'pending') return false;
      const providerId = String(d.serviceProviderId || d.service_provider_id || '').trim();
      if (adminBypass && !user) return true;
      return Boolean(providerId && providerId === currentApplicantId);
    });
  }, [applicationRows, adminBypass, user, currentApplicantId]);

  // Watch active waiting application — launch map navigation the instant the gig owner accepts
  useEffect(() => {
    if (!waitingApp) return;
    const row = applicationRows.find((r) => r.id === waitingApp.requestId);
    if (!row) return;
    const status = String(row.data?.status || '').toLowerCase();
    if (status === 'accepted') {
      const app = waitingApp;
      setWaitingApp(null);
      setWaitingMinimized(false);
      setGigsOpen(false);
      setGigsMinimized(false);

      const startNav = async () => {
        let destLat = app.destLat ?? Number(row.data?.destLat);
        let destLng = app.destLng ?? Number(row.data?.destLng);
        const destLabel =
          app.destLabel ||
          (typeof row.data?.destLabel === 'string' && row.data.destLabel.trim()) ||
          'Gig destination';

        if (
          (!Number.isFinite(destLat) || !Number.isFinite(destLng) || (destLat === 0 && destLng === 0)) &&
          destLabel
        ) {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(
                destLabel
              )}`,
              { headers: { Accept: 'application/json' } }
            );
            if (res.ok) {
              const items = await res.json();
              if (Array.isArray(items) && items[0]) {
                const gLat = Number(items[0].lat);
                const gLng = Number(items[0].lon);
                if (Number.isFinite(gLat) && Number.isFinite(gLng)) {
                  destLat = gLat;
                  destLng = gLng;
                }
              }
            }
          } catch {}
        }

        if (
          !Number.isFinite(destLat) ||
          !Number.isFinite(destLng) ||
          (destLat === 0 && destLng === 0)
        ) {
          // Fallback to user's area offset slightly if no destination coordinates exist at all
          if (selectedLocation) {
            destLat = selectedLocation.lat + 0.012;
            destLng = selectedLocation.lng + 0.012;
          } else {
            setGigNotice(`${app.ownerName} accepted your request!`);
            setTimeout(() => setGigNotice(null), 4000);
            return;
          }
        }

        setNavigationTarget({
          lat: destLat,
          lng: destLng,
          label: destLabel,
          ownerName: app.ownerName,
          ownerPhotoURL: app.ownerPhotoURL,
          gigTitle: app.gigTitle,
        });
        setMapOpen(true);
        setMapMinimized(false);
        setGigNotice(`${app.ownerName} accepted! Navigating to destination.`);
        setTimeout(() => setGigNotice(null), 4000);
      };

      void startNav();
    } else if (status === 'declined' || status === 'rejected') {
      const owner = waitingApp.ownerName;
      setWaitingApp(null);
      setWaitingMinimized(false);
      setGigNotice(`${owner} declined this request.`);
      setTimeout(() => setGigNotice(null), 4000);
    }
  }, [applicationRows, waitingApp, selectedLocation]);

  const handleApplyToGig = async (gig: NearbyGigItem, note: string) => {
    if (!selectedLocation) return;
    const hasCoords =
      typeof gig.lat === 'number' &&
      typeof gig.lng === 'number' &&
      Number.isFinite(gig.lat) &&
      Number.isFinite(gig.lng) &&
      (gig.lat !== 0 || gig.lng !== 0);
    const created = await addDoc(collection(db, 'hireRequests'), {
      serviceId: gig.id,
      serviceProviderId: gig.ownerId || null,
      serviceTitle: gig.title,
      providerName: gig.ownerName,
      providerPhotoURL: gig.ownerPhotoURL || null,
      destLat: hasCoords ? gig.lat : null,
      destLng: hasCoords ? gig.lng : null,
      destLabel: gig.locationLabel || gig.title,
      clientId: currentApplicantId,
      clientName: currentUserProfile.name,
      clientPhotoURL: currentUserProfile.photoURL || null,
      trade: selectedTrade || gig.category,
      locationLabel: selectedLocation.label,
      clientLat: selectedLocation.lat,
      clientLng: selectedLocation.lng,
      note,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    setGigsOpen(false);
    setGigsMinimized(false);
    setWaitingApp({
      requestId: created.id,
      gigId: gig.id,
      gigTitle: gig.title,
      ownerName: gig.ownerName,
      ownerPhotoURL: gig.ownerPhotoURL,
      destLat: hasCoords ? gig.lat : undefined,
      destLng: hasCoords ? gig.lng : undefined,
      destLabel: gig.locationLabel || gig.title,
    });
    setWaitingMinimized(false);
  };

  const handleCancelWaitingRequest = async () => {
    if (!waitingApp) return;
    setCancelingRequest(true);
    try {
      await deleteDoc(doc(db, 'hireRequests', waitingApp.requestId));
    } catch {}
    setWaitingApp(null);
    setWaitingMinimized(false);
    setCancelingRequest(false);
  };

  const handleRespondToIncoming = async (requestId: string, nextStatus: 'accepted' | 'declined') => {
    setUpdatingRequestId(requestId);
    try {
      await updateDoc(doc(db, 'hireRequests', requestId), {
        status: nextStatus,
        respondedAt: new Date().toISOString(),
      });
      if (incomingRequests.length <= 1) {
        setIncomingOpen(false);
      }
    } finally {
      setUpdatingRequestId(null);
    }
  };

  const handleCreateGig = async (payload: NewGigPayload) => {
    const ownerId = user?.uid || 'guest_admin';
    await addDoc(collection(db, 'services'), {
      userId: ownerId,
      ownerId,
      posterName: currentUserProfile.name,
      posterPhotoURL: currentUserProfile.photoURL || null,
      title: payload.title,
      category: payload.category,
      trade: payload.category,
      price: payload.price,
      currency: userCurrency.code,
      description: payload.description,
      locationLabel: payload.location?.label || '',
      lat: payload.location?.lat || 0,
      lng: payload.location?.lng || 0,
      recordType: 'gig',
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    if (payload.location?.countryCode) {
      setUserCurrency(currencyFromCountryCode(payload.location.countryCode, true));
    }
    setGigNotice('Gig post published! Others can now view and apply.');
    setTimeout(() => setGigNotice(null), 3500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === 'signup') {
        const res = await signUpWithEmailPassword(null, email, password);
        if (res.alreadyRegistered) {
          setNotice({ type: 'err', text: 'Email already registered. Sign in instead.' });
        } else if (res.needsEmailConfirmation) {
          setPassword('');
          setNotice({ type: 'ok', text: 'Check your email to confirm your account.' });
        } else {
          setPassword('');
        }
      } else {
        await signInWithEmailPassword(null, email, password);
        setPassword('');
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Authentication failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await signInWithGoogleOAuth();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Google sign-in failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      if (user) {
        await signOutUser(null);
      }
      setAdminBypass(false);
      setPopupOpen(false);
      setMapOpen(false);
      setMapMinimized(false);
      setGigsOpen(false);
      setGigsMinimized(false);
      setFocusTarget(null);
      setWaitingApp(null);
      setWaitingMinimized(false);
      setNavigationTarget(null);
      setIncomingOpen(false);
      setAvatarModalOpen(false);
      setCreateGigOpen(false);
      setGigNotice(null);
      setSelectedTrade('');
      setSelectedLocation(null);
      clearLockedLocation();
      setEmail('');
      setPassword('');
      setMode('signup');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center bg-slate-100 text-xs font-medium text-slate-600">
        <ToolsWallpaper />
        <Loader2 className="relative z-10 h-4 w-4 animate-spin" />
      </div>
    );
  }

  if (!isEntered) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center bg-slate-100 p-4">
        <ToolsWallpaper />
        <div className="relative z-10 w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-md backdrop-blur-[2px]">
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <h1 className="font-display text-center text-base font-bold tracking-tight text-slate-900">
              {mode === 'signup' ? 'Create account' : 'Sign in'}
            </h1>

            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
            />

            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pr-9 pl-3 text-xs text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>

            {notice && (
              <p
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                  notice.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800'
                    : 'bg-red-50 text-red-700'
                }`}
              >
                {notice.text}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {mode === 'signup' ? 'Sign up' : 'Sign in'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleGoogle()}
              className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
            >
              Continue with Google
            </button>

            <button
              type="button"
              onClick={() => {
                setAdminBypass(true);
                setNotice(null);
              }}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 text-[11px] font-semibold text-white transition hover:bg-black"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin bypass
            </button>

            <p className="pt-0.5 text-center text-[11px] text-slate-500">
              {mode === 'signup' ? 'Already have an account?' : "Don't have an account?"}{' '}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signup' ? 'signin' : 'signup');
                  setNotice(null);
                }}
                className="font-semibold text-emerald-700 hover:underline"
              >
                {mode === 'signup' ? 'Sign in' : 'Sign up'}
              </button>
            </p>
          </form>
        </div>
      </div>
    );
  }

  const ringRadius = 112;

  return (
    <div className="relative flex h-dvh flex-col bg-slate-100 text-slate-900">
      <ToolsWallpaper />
      {/* Discreet top bar: incoming requests bubble (left) + profile avatar & sign out/exit (right) */}
      <div className="relative z-10 flex shrink-0 items-center justify-between px-4 pt-3">
        <div>
          {incomingRequests.length > 0 && (
            <button
              type="button"
              onClick={() => setIncomingOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black px-3 text-[11px] font-semibold text-white shadow-sm transition hover:bg-slate-800"
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="tabular-nums">
                {incomingRequests.length}{' '}
                {incomingRequests.length === 1 ? 'request' : 'requests'}
              </span>
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAvatarModalOpen(true)}
            aria-label="Change profile picture"
            title="Change profile picture"
            className="flex h-9 w-9 overflow-hidden rounded-full border-2 border-white bg-slate-900 shadow-sm transition hover:scale-105"
          >
            {currentUserProfile.photoURL ? (
              <img
                src={currentUserProfile.photoURL}
                alt={currentUserProfile.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-xs font-bold text-white">
                {getInitials(currentUserProfile.name)}
              </span>
            )}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExit()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-2.5 text-[11px] font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5 text-black" />
            {user ? 'Sign out' : 'Exit admin'}
          </button>
        </div>
      </div>

      {/* GiGs Circle Loader with all real Gig Owners' profile picture logos */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-hidden p-6">
        <div className="relative flex h-[280px] w-[280px] items-center justify-center">
          {/* Outer subtle track ring */}
          <div className="pointer-events-none absolute inset-[28px] rounded-full border border-dashed border-slate-300" />

          {/* Smooth circular loading arc */}
          <div className="pointer-events-none absolute inset-[54px] rounded-full border-[3px] border-slate-200 border-t-black animate-spin" />

          {/* Orbiting ring of gig owners' profile picture logos */}
          {gigOwners.length > 0 && (
            <div className="orbit-ring absolute inset-0">
              {gigOwners.map((owner, idx) => {
                const angle = (idx / gigOwners.length) * 2 * Math.PI - Math.PI / 2;
                const x = Math.cos(angle) * ringRadius;
                const y = Math.sin(angle) * ringRadius;
                return (
                  <div
                    key={owner.id}
                    title={owner.name}
                    style={{
                      left: `calc(50% + ${x}px)`,
                      top: `calc(50% + ${y}px)`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                  >
                    <button
                      type="button"
                      onClick={() => setPopupOpen(true)}
                      aria-label={`Select gig trade near ${owner.name}`}
                      className="orbit-item block h-12 w-12 overflow-hidden rounded-full border-2 border-white bg-white shadow-md ring-1 ring-slate-200 transition hover:scale-110 hover:ring-2 hover:ring-black focus:outline-none focus:ring-2 focus:ring-black"
                    >
                      <OwnerAvatar owner={owner} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Clickable Center GiGs bubble */}
          <button
            type="button"
            onClick={() => setPopupOpen(true)}
            aria-label="Choose gig trade and location"
            className="relative z-10 flex h-24 w-24 cursor-pointer flex-col items-center justify-center rounded-full bg-white shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-105 hover:shadow-lg hover:ring-2 hover:ring-black active:scale-95 focus:outline-none focus:ring-2 focus:ring-black"
          >
            <Zap className="h-7 w-7 fill-black text-black" />
            <span className="mt-1 font-display text-xs font-bold tracking-tight text-black">
              GiGs
            </span>
          </button>
        </div>

        <p className="mt-5 text-xs font-medium text-slate-600 tabular-nums">
          {loadingOwners
            ? 'Loading gig owners...'
            : gigOwners.length > 0
              ? `${gigOwners.length} ${gigOwners.length === 1 ? 'gig owner' : 'gig owners'}`
              : 'Waiting for gig owners'}
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          Tap the bubble to pick a gig trade &amp; location
        </p>
      </main>

      {/* Subtle toast after posting a gig */}
      {gigNotice && (
        <div className="pointer-events-none fixed top-14 right-4 left-4 z-50 flex justify-center">
          <p className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white shadow-md">
            {gigNotice}
          </p>
        </div>
      )}

      {/* Centered Create Gig icon sitting right on top of the bottom menu bar */}
      <div className="pointer-events-none relative z-20 flex shrink-0 justify-center">
        <button
          type="button"
          onClick={() => setCreateGigOpen(true)}
          aria-label="Create a gig post"
          title="Create a gig post"
          className="pointer-events-auto -mb-3 flex h-12 w-12 items-center justify-center rounded-full border-4 border-slate-100 bg-black text-white shadow-lg transition hover:scale-105 hover:bg-slate-800 active:scale-95 focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-2"
        >
          <Plus className="h-5 w-5 stroke-[2.5]" />
        </button>
      </div>

      {/* Bottom Menu Bar — GiGs icon strictly centered, Supabase & Profile removed */}
      <nav
        aria-label="Bottom navigation"
        className="relative z-10 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="mx-auto flex h-16 max-w-md items-center justify-center px-4">
          <button
            type="button"
            aria-current="page"
            className="flex min-h-[48px] min-w-[76px] flex-col items-center justify-center gap-1 rounded-xl bg-slate-100 text-black"
          >
            <Zap className="h-5 w-5 stroke-[2.4] text-black" />
            <span className="text-[11px] font-bold leading-none text-black">GiGs</span>
          </button>
        </div>
      </nav>

      {popupOpen && (
        <GigTradeLocationPopup
          initialTrade={selectedTrade}
          initialLocation={selectedLocation}
          lockedLocation={selectedLocation}
          onComplete={(trade, location) => {
            setSelectedTrade(trade);
            const finalLoc = selectedLocation || location;
            if (!selectedLocation) {
              setSelectedLocation(finalLoc);
              saveLockedLocation(finalLoc);
            }
            if (finalLoc.countryCode) {
              setUserCurrency(currencyFromCountryCode(finalLoc.countryCode, true));
            }
            setPopupOpen(false);
            setMapOpen(true);
            setMapMinimized(false);
            setGigsOpen(true);
            setGigsMinimized(false);
          }}
          onClose={() => setPopupOpen(false)}
        />
      )}

      {mapOpen && selectedLocation && (
        <UserAvatarOsmMap
          trade={selectedTrade}
          initialLocation={selectedLocation}
          userName={currentUserProfile.name}
          userPhotoURL={currentUserProfile.photoURL}
          isMinimized={mapMinimized}
          hideBottomPill={gigsOpen || Boolean(navigationTarget)}
          focusTarget={focusTarget}
          navigationTarget={navigationTarget}
          onStopNavigation={() => setNavigationTarget(null)}
          onMinimize={() => setMapMinimized(true)}
          onChangeTrade={() => {
            setMapOpen(false);
            setMapMinimized(false);
            setGigsOpen(false);
            setGigsMinimized(false);
            setPopupOpen(true);
          }}
          onClose={() => {
            setMapOpen(false);
            setMapMinimized(false);
            setFocusTarget(null);
          }}
        />
      )}

      {gigsOpen && !gigsMinimized && selectedLocation && (
        <NearbyGigsSheet
          currency={userCurrency}
          trade={selectedTrade}
          userLocation={selectedLocation}
          serviceRows={serviceRows}
          userRows={userRows}
          appliedServiceIds={appliedServiceIds}
          onApply={handleApplyToGig}
          onMinimize={() => setGigsMinimized(true)}
          onClose={() => {
            setGigsOpen(false);
            setGigsMinimized(false);
          }}
          onFocusLocation={(loc) => {
            setMapOpen(true);
            setMapMinimized(false);
            setFocusTarget({ ...loc, nonce: Date.now() });
          }}
        />
      )}

      {/* Minimized dock pills for Map and/or Available Nearby Gigs */}
      {((mapOpen && mapMinimized) || (gigsOpen && gigsMinimized)) &&
        selectedLocation && (
          <div
            className={`pointer-events-none fixed right-3 left-3 z-50 flex flex-wrap items-center gap-2 pb-[env(safe-area-inset-bottom,0px)] ${
              mapOpen && mapMinimized && gigsOpen && !gigsMinimized
                ? 'top-3 justify-start pr-28'
                : mapOpen && !mapMinimized
                  ? 'bottom-4 justify-center'
                  : 'bottom-[116px] justify-center'
            }`}
          >
            {mapOpen && mapMinimized && (
              <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1.5 pr-1.5 pl-3 shadow-lg">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-black" />
                <button
                  type="button"
                  onClick={() => setMapMinimized(false)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-900"
                >
                  <span className="max-w-[120px] truncate">{selectedLocation.label}</span>
                  <Maximize2 className="h-3.5 w-3.5 text-black" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMapOpen(false);
                    setMapMinimized(false);
                    setFocusTarget(null);
                  }}
                  aria-label="Close map"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}

            {gigsOpen && gigsMinimized && (
              <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-1.5 pr-1.5 pl-3 shadow-lg">
                <Briefcase className="h-3.5 w-3.5 shrink-0 text-black" />
                <button
                  type="button"
                  onClick={() => setGigsMinimized(false)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-900"
                >
                  <span className="tabular-nums">Nearby gigs ({availableGigCount})</span>
                  <Maximize2 className="h-3.5 w-3.5 text-black" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGigsOpen(false);
                    setGigsMinimized(false);
                  }}
                  aria-label="Close nearby gigs"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        )}
      {createGigOpen && (
        <CreateGigModal
          currency={userCurrency}
          defaultTrade={selectedTrade}
          defaultLocation={selectedLocation}
          onCreate={handleCreateGig}
          onClose={() => setCreateGigOpen(false)}
        />
      )}

      {avatarModalOpen && (
        <AvatarPickerModal
          currentPhotoURL={currentUserProfile.photoURL}
          onSave={handleUpdateAvatar}
          onClose={() => setAvatarModalOpen(false)}
        />
      )}

      {waitingApp && !waitingMinimized && (
        <WaitingForOwnerOverlay
          ownerName={waitingApp.ownerName}
          ownerPhotoURL={waitingApp.ownerPhotoURL}
          gigTitle={waitingApp.gigTitle}
          canceling={cancelingRequest}
          onMinimize={() => setWaitingMinimized(true)}
          onCancel={() => void handleCancelWaitingRequest()}
        />
      )}

      {waitingApp && waitingMinimized && (
        <div className="pointer-events-none fixed top-14 right-3 left-3 z-[55] flex justify-center">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1.5 pr-1.5 pl-3 shadow-lg">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-black" />
            <button
              type="button"
              onClick={() => setWaitingMinimized(false)}
              className="text-xs font-semibold text-slate-900"
            >
              Waiting for {waitingApp.ownerName}
            </button>
            <button
              type="button"
              onClick={() => setWaitingMinimized(false)}
              aria-label="Open waiting screen"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {incomingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Incoming gig requests"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => setIncomingOpen(false)}
        >
          <div
            className="flex max-h-[80dvh] w-full max-w-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <div>
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Gig requests
                </h2>
                <p className="text-[11px] text-slate-500">
                  Accept a request to start applicant navigation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIncomingOpen(false)}
                aria-label="Close requests"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-black hover:bg-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {incomingRequests.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No pending requests right now.
                </p>
              ) : (
                incomingRequests.map((req) => {
                  const d = req.data || {};
                  const busyReq = updatingRequestId === req.id;
                  return (
                    <div
                      key={req.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <p className="truncate text-xs font-bold text-slate-900">
                        {d.clientName || 'Applicant'}
                      </p>
                      <p className="truncate text-[11px] text-slate-600">
                        {d.serviceTitle || 'Gig'}
                      </p>
                      {d.note && (
                        <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                          {d.note}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyReq}
                          onClick={() => void handleRespondToIncoming(req.id, 'accepted')}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {busyReq ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyReq}
                          onClick={() => void handleRespondToIncoming(req.id, 'declined')}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                        >
                          <X className="h-3.5 w-3.5" />
                          Decline
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
