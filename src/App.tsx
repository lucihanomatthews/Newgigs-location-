import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Gift,
  ListPlus,
  Loader2,
  LogOut,
  Mail,
  Maximize2,
  MessageSquare,
  Navigation,
  Pencil,
  PhoneIncoming,
  PhoneOff,
  Plus,
  Search,
  Settings,
  Share2,
  Sparkles,
  Trophy,
  User,
  Video,
  X,
  Zap,
} from 'lucide-react';
import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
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
import {
  UserAvatarOsmMap,
  type MapUserMarkerItem,
  type NavigationTarget,
} from './components/UserAvatarOsmMap';
import { NearbyGigsSheet, type NearbyGigItem } from './components/NearbyGigsSheet';
import { GigDetailFullScreen } from './components/GigDetailFullScreen';
import { CreateGigModal, type EditableGigData, type NewGigPayload } from './components/CreateGigModal';
import { WaitingForOwnerOverlay } from './components/WaitingForOwnerOverlay';
import { AvatarPickerModal } from './components/AvatarPickerModal';
import { VideoInterviewModal, type ActiveCallSignal } from './components/VideoInterviewModal';
import {
  RequestProfileDetailsModal,
  type RequestProfileDetails,
} from './components/RequestProfileDetailsModal';
import {
  CandidateListFullScreen,
  type CandidateChatMessage,
} from './components/CandidateListFullScreen';
import { HireScheduleModal, formatStartSchedule } from './components/HireScheduleModal';
import {
  SeekerProfileCard,
  type SeekerProfileData,
  createEmptyExperience,
  createEmptyReference,
  createEmptySocialLink,
} from './components/SeekerProfileCard';
import {
  BusinessProfileCard,
  type BusinessGigSummary,
  type BusinessProfileData,
} from './components/BusinessProfileCard';
import { BusinessProfileViewModal } from './components/BusinessProfileViewModal';
import { ToolsWallpaper } from './components/ToolsWallpaper';
import {
  currencyFromCountryCode,
  detectUserCurrency,
  formatGigPrice,
  type UserCurrencyInfo,
} from './lib/currency';
import { playNotificationSound, playTapSound, unlockAudio } from './lib/sound';

type ProfileType = 'seeker' | 'business';

const PROFILE_TYPE_KEY = 'casually_profile_type';
function loadProfileType(): ProfileType | null {
  try {
    const raw = localStorage.getItem(PROFILE_TYPE_KEY);
    if (raw === 'seeker' || raw === 'business') return raw;
  } catch {}
  return null;
}
function saveProfileType(val: ProfileType) {
  try {
    localStorage.setItem(PROFILE_TYPE_KEY, val);
  } catch {}
}
function clearProfileType() {
  try {
    localStorage.removeItem(PROFILE_TYPE_KEY);
  } catch {}
}

const SEEKER_PROFILE_PREFIX = 'casually_seeker_profile_';
function loadLocalSeekerProfile(uid: string): SeekerProfileData | null {
  try {
    const raw = localStorage.getItem(`${SEEKER_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as SeekerProfileData;
  } catch {}
  return null;
}
function saveLocalSeekerProfile(uid: string, profile: SeekerProfileData) {
  try {
    localStorage.setItem(`${SEEKER_PROFILE_PREFIX}${uid}`, JSON.stringify(profile));
  } catch {}
}

const BUSINESS_PROFILE_PREFIX = 'casually_business_profile_';
function loadLocalBusinessProfile(uid: string): BusinessProfileData | null {
  try {
    const raw = localStorage.getItem(`${BUSINESS_PROFILE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as BusinessProfileData;
  } catch {}
  return null;
}
function saveLocalBusinessProfile(uid: string, profile: BusinessProfileData) {
  try {
    localStorage.setItem(`${BUSINESS_PROFILE_PREFIX}${uid}`, JSON.stringify(profile));
  } catch {}
}

function extractGigCoords(d: Record<string, any>): { lat: number; lng: number } | null {
  const pairs: Array<[any, any]> = [
    [d.lat, d.lng],
    [d.latitude, d.longitude],
    [d.locationLat, d.locationLng],
    [d.coords?.lat, d.coords?.lng],
    [d.coordinates?.lat, d.coordinates?.lng],
    [d.location?.lat, d.location?.lng],
  ];
  for (const [rawLat, rawLng] of pairs) {
    const lat = Number(rawLat);
    const lng = Number(rawLng);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return { lat, lng };
    }
  }
  return null;
}

const SOUND_ENABLED_KEY = 'casually_sound_enabled';
function loadSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_KEY);
    if (raw !== null) return JSON.parse(raw);
  } catch {}
  return true;
}
function saveSoundEnabled(val: boolean) {
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, JSON.stringify(val));
  } catch {}
}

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

const MAX_RADIUS_MILES_KEY = 'casually_max_radius_miles';
function loadMaxRadiusMiles(): number {
  try {
    const raw = localStorage.getItem(MAX_RADIUS_MILES_KEY);
    const num = raw !== null ? parseFloat(raw) : NaN;
    if (Number.isFinite(num) && num >= 0.5 && num <= 500) {
      return Math.round(num * 10) / 10;
    }
  } catch {}
  return 10;
}
function saveMaxRadiusMiles(miles: number) {
  try {
    localStorage.setItem(MAX_RADIUS_MILES_KEY, String(miles));
  } catch {}
}

function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R_MILES = 3958.7613;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R_MILES * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface NotificationTarget {
  kind: 'candidate_list' | 'chat' | 'gig' | 'profile' | 'navigate';
  requestId?: string;
  gigId?: string;
  contactId?: string;
  contactName?: string;
  contactPhotoURL?: string;
}

interface AppNotificationMessage {
  id: string;
  text: string;
  time: string;
  tone: 'ok' | 'info' | 'warn';
  target?: NotificationTarget;
}

const NOTIFICATIONS_PREFIX = 'casually_notifications_';
function loadLocalNotifications(uid: string): AppNotificationMessage[] {
  try {
    const raw = localStorage.getItem(`${NOTIFICATIONS_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is AppNotificationMessage =>
          Boolean(item && typeof item.id === 'string' && typeof item.text === 'string')
      );
    }
  } catch {}
  return [];
}
function saveLocalNotifications(uid: string, list: AppNotificationMessage[]) {
  try {
    localStorage.setItem(`${NOTIFICATIONS_PREFIX}${uid}`, JSON.stringify(list));
  } catch {}
}

const CLEARED_NOTIFICATIONS_PREFIX = 'casually_cleared_notifications_';
function loadClearedNotificationIds(uid: string): string[] {
  try {
    const raw = localStorage.getItem(`${CLEARED_NOTIFICATIONS_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((id): id is string => typeof id === 'string');
    }
  } catch {}
  return [];
}
function saveClearedNotificationIds(uid: string, ids: string[]) {
  try {
    localStorage.setItem(`${CLEARED_NOTIFICATIONS_PREFIX}${uid}`, JSON.stringify(ids));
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
  const [showSplash, setShowSplash] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminBypass, setAdminBypass] = useState(false);
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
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
  const [maxRadiusMiles, setMaxRadiusMiles] = useState<number>(() => loadMaxRadiusMiles());
  const handleChangeRadiusMiles = (miles: number) => {
    const clamped = Math.min(500, Math.max(0.5, Math.round(miles * 10) / 10));
    setMaxRadiusMiles(clamped);
    saveMaxRadiusMiles(clamped);
  };
  const [mapOpen, setMapOpen] = useState(false);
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
  const [referralRows, setReferralRows] = useState<
    Array<{ id: string; data: Record<string, any> }>
  >([]);
  const [createGigOpen, setCreateGigOpen] = useState(false);
  const [editingGig, setEditingGig] = useState<EditableGigData | null>(null);
  const [fullScreenGig, setFullScreenGig] = useState<NearbyGigItem | null>(null);
  const [appNotifications, setAppNotifications] = useState<AppNotificationMessage[]>(() =>
    loadLocalNotifications('guest_admin')
  );
  const [userCurrency, setUserCurrency] = useState<UserCurrencyInfo>(() => detectUserCurrency());
  const [waitingApp, setWaitingApp] = useState<PendingApplication | null>(null);
  const [waitingMinimized, setWaitingMinimized] = useState(false);
  const [cancelingRequest, setCancelingRequest] = useState(false);
  const [navigationTarget, setNavigationTarget] = useState<NavigationTarget | null>(null);
  const [incomingOpen, setIncomingOpen] = useState(false);
  const [selectedCandidateIdForOpen, setSelectedCandidateIdForOpen] = useState<string | null>(null);
  const [candidateListTab, setCandidateListTab] = useState<'all' | 'pending' | 'shortlist' | 'hired'>('all');
  const [updatingRequestId, setUpdatingRequestId] = useState<string | null>(null);
  const [hireScheduleModalReqId, setHireScheduleModalReqId] = useState<string | null>(null);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [seekerAvatarActive, setSeekerAvatarActive] = useState(false);
  const [viewingRequestProfile, setViewingRequestProfile] = useState<RequestProfileDetails | null>(null);
  const [viewingBusinessProfile, setViewingBusinessProfile] = useState<{
    ownerId: string;
    ownerName: string;
    ownerPhotoURL?: string;
    fallbackEmail?: string;
    businessProfile?: Partial<BusinessProfileData> | null;
  } | null>(null);
  const [activeCallSession, setActiveCallSession] = useState<{
    requestId: string;
    callId: string;
    role: 'caller' | 'callee';
    remoteUser: { id: string; name: string; photoURL?: string; trade?: string };
    gigTitle?: string;
    initialActiveCall?: ActiveCallSignal | null;
  } | null>(null);
  const [dismissedCallIds, setDismissedCallIds] = useState<string[]>([]);
  const [dismissedPopupRequestIds, setDismissedPopupRequestIds] = useState<string[]>([]);
  const seenMyRequestStatusesRef = useRef<Map<string, string> | null>(null);
  const seenIncomingPopupIdsRef = useRef<Set<string> | null>(null);
  const isAvatarInteracting = Boolean(avatarModalOpen || seekerAvatarActive);
  const [activeTab, setActiveTab] = useState<'chat' | 'notifications' | 'gigs' | 'settings' | 'profile' | null>('gigs');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    const handleUnlock = () => unlockAudio();
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);
  const [profileType, setProfileType] = useState<ProfileType | null>(() => loadProfileType());
  const [profileTypePromptOpen, setProfileTypePromptOpen] = useState<boolean>(() => !loadProfileType());
  const [geocodedGigCoords, setGeocodedGigCoords] = useState<Record<string, { lat: number; lng: number }>>({});
  const attemptedGeocodeRef = useRef<Set<string>>(new Set());
  const [activeChatContact, setActiveChatContact] = useState<GigOwnerAvatar | null>(null);
  const [chatMessages, setChatMessages] = useState<Array<{ id: string; contactId: string; text: string; sender: 'me' | 'them'; time: string }>>([
    { id: '1', contactId: 'sample', text: 'Hello! Welcome to Casually chat. How can I help you?', sender: 'them', time: '10:00 AM' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [clearedNotificationIds, setClearedNotificationIds] = useState<string[]>(() =>
    loadClearedNotificationIds('guest_admin')
  );
  const [referralAudience, setReferralAudience] = useState<'all' | 'user' | 'business'>('all');
  const [referralCopied, setReferralCopied] = useState(false);
  const [demoReferralCount, setDemoReferralCount] = useState<number>(() => {
    try {
      const raw = localStorage.getItem('casually_demo_ref_count');
      return raw ? Number(raw) || 0 : 0;
    } catch {
      return 0;
    }
  });
  const [savedSeekerProfile, setSavedSeekerProfile] = useState<SeekerProfileData | null>(() =>
    loadLocalSeekerProfile('guest_admin')
  );
  const [savedBusinessProfile, setSavedBusinessProfile] = useState<BusinessProfileData | null>(() =>
    loadLocalBusinessProfile('guest_admin')
  );

  // Capture incoming ?ref=...&invite=... parameters if someone joined via a referral link
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref')?.trim();
      const invite = params.get('invite')?.trim();
      if (ref) {
        localStorage.setItem('casually_referred_by', ref);
      }
      if (invite === 'seeker' || invite === 'business') {
        localStorage.setItem('casually_referred_invite_type', invite);
      }
    } catch {}
  }, []);

  const handleSelectProfileType = (chosen: ProfileType) => {
    playTapSound(soundEnabled);
    setProfileType(chosen);
    saveProfileType(chosen);
    if (chosen !== 'business') {
      setIncomingOpen(false);
    }
    setProfileTypePromptOpen(false);
    setActiveTab('profile');
    setMapOpen(false);
    setGigsOpen(false);
    setPopupOpen(false);
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    saveSoundEnabled(next);
    playTapSound(next);
  };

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

    const unsubReferrals = onSnapshot(
      collection(db, 'referrals'),
      (snap) => {
        setReferralRows(snap.docs.map((d) => ({ id: d.id, data: d.data() || {} })));
      },
      () => {}
    );

    return () => {
      unsubServices();
      unsubUsers();
      unsubHireRequests();
      unsubReferrals();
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

  // Geocode any gigs that have a locationLabel without numeric coordinates so they appear at exact map location
  useEffect(() => {
    let cancelled = false;
    const missing = serviceRows.filter((row) => {
      const d = row.data || {};
      const rt = String(d.recordType || '').toLowerCase();
      if (rt === 'vacancy' || rt === 'chat_message') return false;
      if (extractGigCoords(d)) return false;
      if (geocodedGigCoords[row.id] || attemptedGeocodeRef.current.has(row.id)) return false;
      const lbl =
        (typeof d.locationLabel === 'string' && d.locationLabel.trim()) ||
        (typeof d.locationName === 'string' && d.locationName.trim()) ||
        (typeof d.address === 'string' && d.address.trim()) ||
        (typeof d.city === 'string' && d.city.trim()) ||
        '';
      return lbl.length >= 2;
    });

    if (missing.length === 0) return;

    const run = async () => {
      for (const row of missing.slice(0, 6)) {
        if (cancelled) break;
        attemptedGeocodeRef.current.add(row.id);
        const d = row.data || {};
        const lbl =
          (typeof d.locationLabel === 'string' && d.locationLabel.trim()) ||
          (typeof d.locationName === 'string' && d.locationName.trim()) ||
          (typeof d.address === 'string' && d.address.trim()) ||
          (typeof d.city === 'string' && d.city.trim()) ||
          '';
        if (!lbl) continue;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(lbl)}`,
            { headers: { Accept: 'application/json' } }
          );
          if (!res.ok) continue;
          const items = await res.json();
          if (Array.isArray(items) && items[0]) {
            const lat = Number(items[0].lat);
            const lng = Number(items[0].lon);
            if (!cancelled && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
              setGeocodedGigCoords((prev) => ({ ...prev, [row.id]: { lat, lng } }));
            }
          }
        } catch {}
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [serviceRows]);

  const casualGigsList = useMemo(() => {
    const profileMap = new Map<string, { name: string; photoURL?: string }>();
    for (const row of userRows) {
      const d = row.data || {};
      const name =
        (typeof d.displayName === 'string' && d.displayName.trim()) ||
        (typeof d.email === 'string' && d.email.split('@')[0]) ||
        'Gig Provider';
      const photoURL =
        typeof d.photoURL === 'string' && d.photoURL.trim() ? d.photoURL.trim() : undefined;
      profileMap.set(row.id, { name, photoURL });
    }

    return serviceRows
      .map((row) => {
        const d = row.data || {};
        const rt = String(d.recordType || '').toLowerCase();
        if (rt === 'vacancy' || rt === 'chat_message') return null;
        const status = String(d.status || '').toLowerCase();
        if (
          status === 'closed' ||
          status === 'completed' ||
          status === 'unavailable' ||
          status === 'filled' ||
          d.available === false
        ) {
          return null;
        }
        const coords = extractGigCoords(d) || geocodedGigCoords[row.id];
        if (!coords) return null;
        if (selectedLocation) {
          const distMiles = haversineMiles(
            selectedLocation.lat,
            selectedLocation.lng,
            coords.lat,
            coords.lng
          );
          if (distMiles > maxRadiusMiles) return null;
        }
        const ownerId =
          (typeof d.userId === 'string' && d.userId.trim()) ||
          (typeof d.ownerId === 'string' && d.ownerId.trim()) ||
          '';
        const profile = ownerId ? profileMap.get(ownerId) : undefined;
        const rawPrice = d.price ?? d.rate ?? d.pay ?? d.amount ?? d.budget;
        const priceLabel = formatGigPrice(rawPrice, userCurrency);
        return {
          id: row.id,
          ownerId,
          title:
            (typeof d.title === 'string' && d.title.trim()) ||
            (typeof d.serviceName === 'string' && d.serviceName.trim()) ||
            (typeof d.name === 'string' && d.name.trim()) ||
            'Casual Gig',
          description:
            (typeof d.description === 'string' && d.description.trim()) ||
            (typeof d.details === 'string' && d.details.trim()) ||
            '',
          rawPrice: rawPrice !== undefined && rawPrice !== null ? String(rawPrice) : '',
          priceLabel,
          locationLabel:
            (typeof d.locationLabel === 'string' && d.locationLabel.trim()) ||
            (typeof d.locationName === 'string' && d.locationName.trim()) ||
            (typeof d.address === 'string' && d.address.trim()) ||
            (typeof d.city === 'string' && d.city.trim()) ||
            '',
          lat: coords.lat,
          lng: coords.lng,
          ownerName:
            profile?.name ||
            (typeof d.posterName === 'string' && d.posterName.trim()) ||
            'Gig Provider',
          ownerPhotoURL:
            profile?.photoURL ||
            (typeof d.posterPhotoURL === 'string' && d.posterPhotoURL.trim()
              ? d.posterPhotoURL.trim()
              : undefined),
          category:
            (typeof d.category === 'string' && d.category.trim()) ||
            (typeof d.trade === 'string' && d.trade.trim()) ||
            'General',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [serviceRows, userRows, userCurrency, geocodedGigCoords, selectedLocation, maxRadiusMiles]);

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
    playNotificationSound(soundEnabledRef.current, 'ok');
    setAppNotifications((prev) => {
      const next: AppNotificationMessage[] = [
        {
          id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          text: 'Profile picture logo updated successfully.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          tone: 'ok',
          target: { kind: 'profile' },
        },
        ...prev,
      ];
      return next;
    });
  };

  const currentApplicantId = user?.uid || 'guest_admin';

  useEffect(() => {
    setAppNotifications(loadLocalNotifications(currentApplicantId));
    setClearedNotificationIds(loadClearedNotificationIds(currentApplicantId));
  }, [currentApplicantId]);

  useEffect(() => {
    saveLocalNotifications(currentApplicantId, appNotifications);
  }, [currentApplicantId, appNotifications]);

  useEffect(() => {
    saveClearedNotificationIds(currentApplicantId, clearedNotificationIds);
  }, [currentApplicantId, clearedNotificationIds]);

  const lastNoticeRef = useRef<{ text: string; at: number } | null>(null);
  const pushNotice = (
    text: string,
    tone: 'ok' | 'info' | 'warn' = 'ok',
    target?: NotificationTarget
  ) => {
    const now = Date.now();
    const isRecentDup =
      lastNoticeRef.current?.text === text && now - lastNoticeRef.current.at < 800;
    if (!isRecentDup) {
      lastNoticeRef.current = { text, at: now };
      playNotificationSound(soundEnabledRef.current, tone);
    }
    setAppNotifications((prev) => {
      if (prev[0]?.text === text) return prev;
      return [
        {
          id: `notif_${now}_${Math.random().toString(36).slice(2, 7)}`,
          text,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          tone,
          target,
        },
        ...prev,
      ];
    });
  };

  const openGigById = (gigId?: string) => {
    if (!selectedLocation) {
      const defaultLoc = { lat: 51.5074, lng: -0.1278, label: 'Central London', countryCode: 'GB' };
      setSelectedLocation(defaultLoc);
      saveLockedLocation(defaultLoc);
    }
    setActiveTab('gigs');
    setMapOpen(true);
    setGigsOpen(true);
    if (!gigId) {
      setGigsMinimized(false);
      return;
    }
    const found = casualGigsList.find((g) => g.id === gigId);
    if (found) {
      const rawRow = serviceRows.find((r) => r.id === gigId);
      const rawData = rawRow?.data || {};
      setGigsMinimized(true);
      setFullScreenGig({
        id: found.id,
        ownerId: found.ownerId || '',
        ownerName: found.ownerName,
        ownerPhotoURL: found.ownerPhotoURL,
        title: found.title,
        description:
          found.description || (typeof rawData.description === 'string' ? rawData.description : '') || '',
        category: found.category,
        rawPrice: found.rawPrice,
        priceLabel: found.priceLabel || '',
        locationLabel: found.locationLabel || '',
        lat: found.lat,
        lng: found.lng,
        createdAt: typeof rawData.createdAt === 'string' ? rawData.createdAt : undefined,
      });
      return;
    }
    const rawRow = serviceRows.find((r) => r.id === gigId);
    if (rawRow) {
      const d = rawRow.data || {};
      const coords =
        extractGigCoords(d) ||
        geocodedGigCoords[rawRow.id] ||
        selectedLocation ||
        { lat: 51.5074, lng: -0.1278 };
      const rawPrice = d.price ?? d.rate ?? d.pay ?? d.amount ?? d.budget;
      setGigsMinimized(true);
      setFullScreenGig({
        id: rawRow.id,
        ownerId: String(d.userId || d.ownerId || ''),
        ownerName: String(d.posterName || 'Gig Provider'),
        ownerPhotoURL: typeof d.posterPhotoURL === 'string' ? d.posterPhotoURL : undefined,
        title: String(d.title || d.serviceName || 'Casual Gig'),
        description: String(d.description || d.details || ''),
        category: String(d.category || d.trade || 'General'),
        rawPrice: rawPrice !== undefined && rawPrice !== null ? String(rawPrice) : '',
        priceLabel: formatGigPrice(rawPrice, userCurrency),
        locationLabel: String(d.locationLabel || d.locationName || d.address || ''),
        lat: coords.lat,
        lng: coords.lng,
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : undefined,
      });
      return;
    }
    setGigsMinimized(false);
  };

  const resolveHireDestination = async (row: { id: string; data: Record<string, any> }) => {
    const d = row.data || {};
    const serviceId = String(d.serviceId || d.service_id || '').trim();
    const providerId = String(d.serviceProviderId || d.service_provider_id || '').trim();
    const gigRow = serviceId ? serviceRows.find((r) => r.id === serviceId) : undefined;
    const providerRow = providerId
      ? userRows.find((u) => u.id === providerId || u.data?.id === providerId)
      : undefined;
    const bp = (providerRow?.data?.businessProfile || undefined) as BusinessProfileData | undefined;

    let destLat = Number(d.destLat);
    let destLng = Number(d.destLng);
    if (!Number.isFinite(destLat) || !Number.isFinite(destLng) || (destLat === 0 && destLng === 0)) {
      const gigCoords = gigRow
        ? extractGigCoords(gigRow.data || {}) || geocodedGigCoords[gigRow.id]
        : null;
      if (gigCoords) {
        destLat = gigCoords.lat;
        destLng = gigCoords.lng;
      } else if (
        bp &&
        Number.isFinite(Number(bp.addressLat)) &&
        Number.isFinite(Number(bp.addressLng)) &&
        (Number(bp.addressLat) !== 0 || Number(bp.addressLng) !== 0)
      ) {
        destLat = Number(bp.addressLat);
        destLng = Number(bp.addressLng);
      } else if (providerRow) {
        const uCoords = extractGigCoords(providerRow.data || {});
        if (uCoords) {
          destLat = uCoords.lat;
          destLng = uCoords.lng;
        }
      }
    }

    const destLabel =
      (typeof d.destLabel === 'string' && d.destLabel.trim()) ||
      (bp?.address && bp.address.trim()) ||
      (typeof gigRow?.data?.locationLabel === 'string' && gigRow.data.locationLabel.trim()) ||
      (typeof gigRow?.data?.address === 'string' && gigRow.data.address.trim()) ||
      (typeof d.serviceTitle === 'string' && d.serviceTitle.trim()) ||
      'Business location';

    if (
      (!Number.isFinite(destLat) || !Number.isFinite(destLng) || (destLat === 0 && destLng === 0)) &&
      destLabel
    ) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(destLabel)}`,
          { headers: { Accept: 'application/json' } }
        );
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items) && items[0]) {
            const gLat = Number(items[0].lat);
            const gLng = Number(items[0].lon);
            if (Number.isFinite(gLat) && Number.isFinite(gLng) && (gLat !== 0 || gLng !== 0)) {
              destLat = gLat;
              destLng = gLng;
            }
          }
        }
      } catch {}
    }

    return { destLat, destLng, destLabel };
  };

  const startNavigationToHireRequest = async (row: { id: string; data: Record<string, any> }) => {
    const d = row.data || {};
    playTapSound(soundEnabled);

    // Refresh exact user GPS position right away so road directions start from exact location
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 5500,
          })
        );
        const exactLoc: SelectedLocation = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: selectedLocation?.label || 'Your exact location',
          countryCode: selectedLocation?.countryCode,
        };
        handleExactLocationDetected(exactLoc);
      } catch {}
    }

    let { destLat, destLng, destLabel } = await resolveHireDestination(row);
    if (!Number.isFinite(destLat) || !Number.isFinite(destLng) || (destLat === 0 && destLng === 0)) {
      if (selectedLocation) {
        destLat = selectedLocation.lat + 0.012;
        destLng = selectedLocation.lng + 0.012;
      } else {
        openGigById(String(d.serviceId || d.service_id || '').trim() || undefined);
        return;
      }
    }

    setWaitingApp(null);
    setWaitingMinimized(false);
    setGigsOpen(false);
    setGigsMinimized(false);
    setFullScreenGig(null);
    setNavigationTarget({
      lat: destLat,
      lng: destLng,
      label: destLabel,
      ownerName: d.providerName || 'Business Owner',
      ownerPhotoURL: d.providerPhotoURL || undefined,
      gigTitle: d.serviceTitle || 'Casual Gig',
      startDate: typeof d.startDate === 'string' ? d.startDate : undefined,
      startTime: typeof d.startTime === 'string' ? d.startTime : undefined,
    });
    setActiveTab('gigs');
    setMapOpen(true);
  };

  const handleOpenNotificationTarget = (notif: AppNotificationMessage) => {
    playTapSound(soundEnabled);
    const target = notif.target;
    if (target) {
      if (target.kind === 'navigate') {
        const reqRow = target.requestId
          ? applicationRows.find((r) => r.id === target.requestId)
          : undefined;
        if (reqRow) {
          void startNavigationToHireRequest(reqRow);
        } else {
          openGigById(target.gigId);
        }
        return;
      }
      if (target.kind === 'candidate_list') {
        if (profileType === 'business') {
          if (target.requestId) setSelectedCandidateIdForOpen(target.requestId);
          setIncomingOpen(true);
        } else {
          openGigById(target.gigId);
        }
        return;
      }
      if (target.kind === 'chat') {
        if (target.contactId) {
          setActiveChatContact({
            id: target.contactId,
            name: target.contactName || 'Contact',
            photoURL: target.contactPhotoURL,
          });
        }
        setActiveTab('chat');
        return;
      }
      if (target.kind === 'gig') {
        openGigById(target.gigId);
        return;
      }
      if (target.kind === 'profile') {
        setActiveTab('profile');
        return;
      }
    }
    // Smart fallback for older persisted notifications
    const txt = notif.text.toLowerCase();
    if (txt.includes('profile')) {
      setActiveTab('profile');
    } else if (profileType === 'business' && (txt.includes('application') || txt.includes('shortlist') || txt.includes('request'))) {
      setIncomingOpen(true);
    } else if (txt.includes('message')) {
      setActiveTab('chat');
    } else {
      openGigById();
    }
  };

  const clearNoticeById = (id: string) => {
    playTapSound(soundEnabled);
    setAppNotifications((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAllNotices = () => {
    playTapSound(soundEnabled);
    const allIds = [
      ...businessCandidateRequests.map((r) => r.id),
      ...myApplicationRows.map((r) => r.id),
      ...applicationRows.map((r) => r.id),
    ];
    if (allIds.length > 0) {
      setClearedNotificationIds((prev) => {
        const next = Array.from(new Set([...prev, ...allIds]));
        saveClearedNotificationIds(currentApplicantId, next);
        return next;
      });
      setDismissedPopupRequestIds((prev) => Array.from(new Set([...prev, ...allIds])));
    }
    setAppNotifications([]);
    saveLocalNotifications(currentApplicantId, []);
    setWaitingApp(null);
    setWaitingMinimized(false);
  };

  useEffect(() => {
    if (!isEntered || !user?.uid) return;
    try {
      const referrerId = localStorage.getItem('casually_referred_by')?.trim();
      const recordedFor = localStorage.getItem('casually_pending_ref_recorded')?.trim();
      if (!referrerId || referrerId === user.uid || recordedFor === user.uid) return;
      localStorage.setItem('casually_pending_ref_recorded', user.uid);
      const inviteType = localStorage.getItem('casually_referred_invite_type') || 'all';
      void addDoc(collection(db, 'referrals'), {
        referrerId,
        referredUserId: user.uid,
        inviteType,
        status: 'joined',
        createdAt: new Date().toISOString(),
      });
    } catch {}
  }, [isEntered, user?.uid]);

  const otherUsersOnMap = useMemo<MapUserMarkerItem[]>(() => {
    return userRows
      .map((row) => {
        if (row.id === currentApplicantId) return null;
        const d = row.data || {};
        const coords = extractGigCoords(d);
        if (!coords) return null;
        const name =
          (typeof d.displayName === 'string' && d.displayName.trim()) ||
          (typeof d.email === 'string' && d.email.split('@')[0]) ||
          'User';
        const photoURL =
          typeof d.photoURL === 'string' && d.photoURL.trim() ? d.photoURL.trim() : undefined;
        const locationLabel =
          (typeof d.locationLabel === 'string' && d.locationLabel.trim()) ||
          (typeof d.seekerProfile?.city === 'string' && d.seekerProfile.city.trim()) ||
          (typeof d.businessProfile?.address === 'string' && d.businessProfile.address.trim()) ||
          '';
        return {
          id: row.id,
          name,
          photoURL,
          lat: coords.lat,
          lng: coords.lng,
          locationLabel,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [userRows, currentApplicantId]);

  const lastSyncedLocationRef = useRef<{ lat: number; lng: number; label: string } | null>(null);
  const lastCountryCodeRef = useRef<string | undefined>(selectedLocation?.countryCode);
  const handleExactLocationDetected = (loc: SelectedLocation) => {
    setSelectedLocation((prev) => {
      if (
        prev &&
        Math.abs(prev.lat - loc.lat) < 1e-5 &&
        Math.abs(prev.lng - loc.lng) < 1e-5 &&
        prev.label === loc.label &&
        prev.countryCode === loc.countryCode
      ) {
        return prev;
      }
      saveLockedLocation(loc);
      return loc;
    });
    if (loc.countryCode && loc.countryCode !== lastCountryCodeRef.current) {
      lastCountryCodeRef.current = loc.countryCode;
      setUserCurrency(currencyFromCountryCode(loc.countryCode, true));
    }

    const prev = lastSyncedLocationRef.current;
    const moved =
      !prev ||
      Math.abs(prev.lat - loc.lat) > 0.00015 ||
      Math.abs(prev.lng - loc.lng) > 0.00015 ||
      prev.label !== loc.label;
    if (!moved || !isEntered) return;

    lastSyncedLocationRef.current = { lat: loc.lat, lng: loc.lng, label: loc.label };
    const uid = currentApplicantId;
    void updateDoc(doc(db, 'users', uid), {
      id: uid,
      email: user?.email || 'admin@newgigs.app',
      displayName: currentUserProfile.name,
      photoURL: currentUserProfile.photoURL || null,
      lat: loc.lat,
      lng: loc.lng,
      locationLabel: loc.label,
      locationUpdatedAt: new Date().toISOString(),
    });
  };

  useEffect(() => {
    const localSeeker = loadLocalSeekerProfile(currentApplicantId);
    if (localSeeker) {
      setSavedSeekerProfile(localSeeker);
    } else {
      const remoteSeeker = userRows.find((r) => r.id === currentApplicantId)?.data?.seekerProfile;
      if (remoteSeeker && typeof remoteSeeker === 'object') {
        setSavedSeekerProfile(remoteSeeker as SeekerProfileData);
      } else {
        setSavedSeekerProfile(null);
      }
    }

    const localBusiness = loadLocalBusinessProfile(currentApplicantId);
    if (localBusiness) {
      setSavedBusinessProfile(localBusiness);
    } else {
      const remoteBusiness = userRows.find((r) => r.id === currentApplicantId)?.data?.businessProfile;
      if (remoteBusiness && typeof remoteBusiness === 'object') {
        setSavedBusinessProfile(remoteBusiness as BusinessProfileData);
      } else {
        setSavedBusinessProfile(null);
      }
    }
  }, [currentApplicantId, userRows]);

  const resolvedSeekerProfile = useMemo<SeekerProfileData>(() => {
    if (savedSeekerProfile) {
      return {
        fullName: savedSeekerProfile.fullName || currentUserProfile.name,
        photoURL: savedSeekerProfile.photoURL || currentUserProfile.photoURL || '',
        phone: savedSeekerProfile.phone || '',
        email: savedSeekerProfile.email || user?.email || '',
        city: savedSeekerProfile.city || '',
        socialLinks: Array.isArray(savedSeekerProfile.socialLinks)
          ? savedSeekerProfile.socialLinks
          : [createEmptySocialLink()],
        workTrade: savedSeekerProfile.workTrade || selectedTrade || '',
        experiences:
          Array.isArray(savedSeekerProfile.experiences) && savedSeekerProfile.experiences.length > 0
            ? savedSeekerProfile.experiences
            : [createEmptyExperience()],
        references:
          Array.isArray(savedSeekerProfile.references) && savedSeekerProfile.references.length > 0
            ? savedSeekerProfile.references
            : [createEmptyReference()],
        isLocked: Boolean(savedSeekerProfile.isLocked),
        updatedAt: savedSeekerProfile.updatedAt,
      };
    }
    return {
      fullName: currentUserProfile.name === 'Admin' ? '' : currentUserProfile.name,
      photoURL: currentUserProfile.photoURL || '',
      phone: '',
      email: user?.email || '',
      city: selectedLocation?.label || '',
      socialLinks: [createEmptySocialLink()],
      workTrade: selectedTrade || '',
      experiences: [createEmptyExperience()],
      references: [createEmptyReference()],
      isLocked: false,
    };
  }, [savedSeekerProfile, currentUserProfile.name, currentUserProfile.photoURL, user?.email, selectedTrade, selectedLocation?.label]);

  const resolvedBusinessProfile = useMemo<BusinessProfileData>(() => {
    if (savedBusinessProfile) {
      return {
        businessName: savedBusinessProfile.businessName || currentUserProfile.name,
        logoURL: savedBusinessProfile.logoURL || currentUserProfile.photoURL || '',
        backcoverURL: savedBusinessProfile.backcoverURL || '',
        phone: savedBusinessProfile.phone || '',
        email: savedBusinessProfile.email || user?.email || '',
        website: savedBusinessProfile.website || '',
        address: savedBusinessProfile.address || '',
        addressLat: savedBusinessProfile.addressLat,
        addressLng: savedBusinessProfile.addressLng,
        socialLinks: Array.isArray(savedBusinessProfile.socialLinks)
          ? savedBusinessProfile.socialLinks
          : [createEmptySocialLink()],
        workTrade: savedBusinessProfile.workTrade || selectedTrade || '',
        isLocked: Boolean(savedBusinessProfile.isLocked),
        updatedAt: savedBusinessProfile.updatedAt,
      };
    }
    return {
      businessName: currentUserProfile.name === 'Admin' ? '' : currentUserProfile.name,
      logoURL: currentUserProfile.photoURL || '',
      backcoverURL: '',
      phone: '',
      email: user?.email || '',
      website: '',
      address: selectedLocation?.label || '',
      addressLat: selectedLocation?.lat,
      addressLng: selectedLocation?.lng,
      socialLinks: [createEmptySocialLink()],
      workTrade: selectedTrade || '',
      isLocked: false,
    };
  }, [savedBusinessProfile, currentUserProfile.name, currentUserProfile.photoURL, user?.email, selectedTrade, selectedLocation?.label]);

  const handleSaveSeekerProfile = async (profile: SeekerProfileData) => {
    const uid = currentApplicantId;
    saveLocalSeekerProfile(uid, profile);
    setSavedSeekerProfile(profile);
    const existing = userRows.find((r) => r.id === uid)?.data || {};
    await addDoc(collection(db, 'users'), {
      ...existing,
      id: uid,
      email: profile.email || user?.email || 'admin@newgigs.app',
      displayName: profile.fullName || currentUserProfile.name,
      photoURL: profile.photoURL || existing.photoURL || null,
      seekerProfile: profile,
      updatedAt: new Date().toISOString(),
    });
    pushNotice('Seeker profile saved & locked.', 'ok', { kind: 'profile' });
  };

  const handleSaveBusinessProfile = async (profile: BusinessProfileData) => {
    const uid = currentApplicantId;
    saveLocalBusinessProfile(uid, profile);
    setSavedBusinessProfile(profile);
    const existing = userRows.find((r) => r.id === uid)?.data || {};
    await updateDoc(doc(db, 'users', uid), {
      ...existing,
      id: uid,
      email: profile.email || user?.email || 'admin@newgigs.app',
      displayName: profile.businessName || currentUserProfile.name,
      photoURL: profile.logoURL || existing.photoURL || null,
      businessProfile: profile,
      updatedAt: new Date().toISOString(),
    });
    pushNotice('Business profile updated.', 'ok', { kind: 'profile' });
  };

  const appliedServiceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of applicationRows) {
      const d = row.data || {};
      const cid = String(d.clientId || d.client_id || '').trim();
      const sid = String(d.serviceId || d.service_id || '').trim();
      const status = String(d.status || 'pending').toLowerCase();
      if (sid && cid === currentApplicantId && status !== 'declined' && status !== 'rejected' && status !== 'withdrawn') {
        ids.add(sid);
      }
    }
    return ids;
  }, [applicationRows, currentApplicantId]);

  const rejectedServiceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of applicationRows) {
      const d = row.data || {};
      const cid = String(d.clientId || d.client_id || '').trim();
      const sid = String(d.serviceId || d.service_id || '').trim();
      const status = String(d.status || '').toLowerCase();
      if (
        sid &&
        cid === currentApplicantId &&
        (status === 'declined' || status === 'rejected') &&
        !appliedServiceIds.has(sid)
      ) {
        ids.add(sid);
      }
    }
    return ids;
  }, [applicationRows, currentApplicantId, appliedServiceIds]);

  const businessCandidateRequests = useMemo(() => {
    return applicationRows.filter((row) => {
      const d = row.data || {};
      const status = String(d.status || 'pending').toLowerCase();
      if (status === 'declined' || status === 'rejected' || status === 'withdrawn') return false;
      const providerId = String(d.serviceProviderId || d.service_provider_id || '').trim();
      if (adminBypass && !user) return true;
      return Boolean(providerId && providerId === currentApplicantId);
    });
  }, [applicationRows, adminBypass, user, currentApplicantId]);

  const incomingRequests = useMemo(() => {
    return businessCandidateRequests.filter((row) => {
      const status = String(row.data?.status || 'pending').toLowerCase();
      return status === 'pending';
    });
  }, [businessCandidateRequests]);

  const pendingPopupRequests = useMemo(() => {
    if (profileType === 'seeker') return [];
    return incomingRequests.filter(
      (row) => !dismissedPopupRequestIds.includes(row.id) && !clearedNotificationIds.includes(row.id)
    );
  }, [incomingRequests, dismissedPopupRequestIds, clearedNotificationIds, profileType]);

  const myApplicationRows = useMemo(() => {
    return applicationRows.filter((row) => {
      const d = row.data || {};
      const cid = String(d.clientId || d.client_id || '').trim();
      return Boolean(cid && cid === currentApplicantId);
    });
  }, [applicationRows, currentApplicantId]);

  const incomingVideoCall = useMemo(() => {
    for (const row of applicationRows) {
      const d = row.data || {};
      const ac = d.activeCall as ActiveCallSignal | undefined;
      if (!ac || !ac.callId || ac.status !== 'ringing') continue;
      if (dismissedCallIds.includes(ac.callId)) continue;
      if (activeCallSession && activeCallSession.callId === ac.callId) continue;
      const cid = String(d.clientId || d.client_id || '').trim();
      const calleeId = String(ac.calleeId || '').trim();
      const callerId = String(ac.callerId || '').trim();
      if (callerId && callerId === currentApplicantId) continue;
      if (cid === currentApplicantId || calleeId === currentApplicantId) {
        return {
          requestId: row.id,
          callId: ac.callId,
          callerName: ac.callerName || d.providerName || 'Business Owner',
          callerPhotoURL: ac.callerPhotoURL || d.providerPhotoURL || undefined,
          callerId: callerId || String(d.serviceProviderId || d.service_provider_id || ''),
          gigTitle: ac.serviceTitle || d.serviceTitle || 'Casual Gig',
          activeCall: ac,
        };
      }
    }
    return null;
  }, [applicationRows, dismissedCallIds, activeCallSession, currentApplicantId]);

  const getRequestProfileDetails = (req: { id: string; data: Record<string, any> }): RequestProfileDetails => {
    const d = req.data || {};
    const clientId = String(d.clientId || d.client_id || '').trim();
    const userDoc = userRows.find((u) => u.id === clientId || u.data?.id === clientId)?.data || {};
    const seeker =
      (userDoc.seekerProfile as SeekerProfileData | undefined) ||
      (clientId === currentApplicantId ? savedSeekerProfile : null);
    const business =
      (userDoc.businessProfile as BusinessProfileData | undefined) ||
      (clientId === currentApplicantId ? savedBusinessProfile : null);

    const clientName =
      d.clientName ||
      seeker?.fullName ||
      business?.businessName ||
      userDoc.displayName ||
      'Applicant';

    const clientPhotoURL =
      d.clientPhotoURL ||
      seeker?.photoURL ||
      business?.logoURL ||
      userDoc.photoURL ||
      undefined;

    const email = seeker?.email || business?.email || userDoc.email || undefined;
    const phone = seeker?.phone || business?.phone || userDoc.phone || undefined;
    const city = seeker?.city || business?.address || d.locationLabel || undefined;
    const trade = d.trade || seeker?.workTrade || business?.workTrade || undefined;
    const serviceTitle = d.serviceTitle || 'Casual Gig';
    const note = d.note || undefined;

    return {
      requestId: req.id,
      clientId,
      clientName,
      clientPhotoURL,
      email,
      phone,
      city,
      trade,
      serviceTitle,
      note,
      experiences: seeker?.experiences || [],
      references: seeker?.references || [],
      socialLinks: seeker?.socialLinks || business?.socialLinks || [],
      status: d.status || 'pending',
    };
  };

  // Keep hireRequests synced via lightweight background check so incoming video calls & status updates arrive promptly
  useEffect(() => {
    if (!isEntered || activeCallSession) return;
    const syncTimer = setInterval(async () => {
      try {
        const snap = await getDocs(collection(db, 'hireRequests'));
        const nextRows = snap.docs.map((d) => ({ id: d.id, data: d.data() || {} }));
        setApplicationRows((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(nextRows)) return prev;
          return nextRows;
        });
      } catch {}
    }, 3000);
    return () => clearInterval(syncTimer);
  }, [isEntered, activeCallSession]);

  // Play notification sound when an incoming video call starts ringing
  const lastRungCallIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (incomingVideoCall && lastRungCallIdRef.current !== incomingVideoCall.callId) {
      lastRungCallIdRef.current = incomingVideoCall.callId;
      playNotificationSound(soundEnabledRef.current, 'ok');
    }
  }, [incomingVideoCall, soundEnabled]);

  // Detect brand-new incoming gig applications for business & log into notification bell
  useEffect(() => {
    if (!isEntered || profileType === 'seeker') return;
    if (seenIncomingPopupIdsRef.current === null) {
      seenIncomingPopupIdsRef.current = new Set(incomingRequests.map((r) => r.id));
      return;
    }
    const seen = seenIncomingPopupIdsRef.current;
    for (const req of incomingRequests) {
      if (!seen.has(req.id)) {
        seen.add(req.id);
        const applicantName = req.data?.clientName || 'An applicant';
        const gigTitle = req.data?.serviceTitle || 'your gig';
        pushNotice(`New application from ${applicantName} for ${gigTitle}.`, 'info', {
          kind: 'candidate_list',
          requestId: req.id,
          gigId: String(req.data?.serviceId || req.data?.service_id || '') || undefined,
        });
      }
    }
  }, [isEntered, profileType, incomingRequests, soundEnabled]);

  // Detect seeker application status & start schedule transitions globally so notification bell & alerts stay updated
  useEffect(() => {
    if (!isEntered) return;
    if (seenMyRequestStatusesRef.current === null) {
      const initial = new Map<string, string>();
      for (const row of myApplicationRows) {
        const st = String(row.data?.status || 'pending').toLowerCase();
        const sd = String(row.data?.startDate || '');
        const stTime = String(row.data?.startTime || '');
        initial.set(row.id, `${st}|${sd}|${stTime}`);
      }
      seenMyRequestStatusesRef.current = initial;
      return;
    }

    const prevMap = seenMyRequestStatusesRef.current;
    const nextMap = new Map<string, string>();
    for (const row of myApplicationRows) {
      const status = String(row.data?.status || 'pending').toLowerCase();
      const startDate = typeof row.data?.startDate === 'string' ? row.data.startDate : '';
      const startTime = typeof row.data?.startTime === 'string' ? row.data.startTime : '';
      const combined = `${status}|${startDate}|${startTime}`;
      nextMap.set(row.id, combined);

      const prevCombined = prevMap.get(row.id);
      if (prevCombined === undefined) continue;
      const [prevStatus, prevStartDate = '', prevStartTime = ''] = prevCombined.split('|');

      const owner = row.data?.providerName || 'Business';
      const title = row.data?.serviceTitle || 'Casual Gig';
      const gigId = String(row.data?.serviceId || row.data?.service_id || '').trim() || undefined;
      const scheduleText = formatStartSchedule(startDate, startTime);

      if (prevStatus !== status) {
        if (waitingApp?.requestId === row.id) continue;
        if (status === 'shortlisted') {
          pushNotice(`${owner} added you to their shortlist for ${title} before hiring!`, 'info', {
            kind: 'gig',
            gigId,
            requestId: row.id,
          });
        } else if (status === 'accepted') {
          pushNotice(`${owner} accepted your request for ${title}! Expect a video call anytime.`, 'ok', {
            kind: 'gig',
            gigId,
            requestId: row.id,
          });
        } else if (status === 'hired') {
          pushNotice(
            `Congratulations! ${owner} hired you for ${title}${scheduleText ? ` · Starts ${scheduleText}` : ''}. Tap to start road navigation.`,
            'ok',
            {
              kind: 'navigate',
              gigId,
              requestId: row.id,
            }
          );
        } else if (status === 'declined' || status === 'rejected') {
          pushNotice(`${owner} rejected your request for ${title}. You can apply again anytime.`, 'warn', {
            kind: 'gig',
            gigId,
            requestId: row.id,
          });
        }
      } else if (
        status === 'hired' &&
        (prevStartDate !== startDate || prevStartTime !== startTime) &&
        scheduleText
      ) {
        pushNotice(
          `${owner} scheduled your start time for ${title}: ${scheduleText}. Tap for road navigation.`,
          'ok',
          {
            kind: 'navigate',
            gigId,
            requestId: row.id,
          }
        );
      }
    }
    seenMyRequestStatusesRef.current = nextMap;
  }, [isEntered, myApplicationRows, waitingApp]);

  // Close full-screen candidate list if user is not a business
  useEffect(() => {
    if (profileType !== 'business' && incomingOpen) {
      setIncomingOpen(false);
    }
  }, [profileType, incomingOpen]);

  // Detect new incoming chat messages on hireRequests & trigger notification bell + sound
  const seenChatMessageIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!isEntered) return;
    const relevantRows =
      profileType === 'business' ? businessCandidateRequests : myApplicationRows;
    if (seenChatMessageIdsRef.current === null) {
      const initial = new Set<string>();
      for (const row of relevantRows) {
        const msgs = Array.isArray(row.data?.chatMessages) ? row.data.chatMessages : [];
        for (const m of msgs) {
          if (m?.id) initial.add(String(m.id));
        }
      }
      seenChatMessageIdsRef.current = initial;
      return;
    }
    const seen = seenChatMessageIdsRef.current;
    for (const row of relevantRows) {
      const msgs = Array.isArray(row.data?.chatMessages)
        ? (row.data.chatMessages as CandidateChatMessage[])
        : [];
      for (const m of msgs) {
        if (m?.id && !seen.has(m.id)) {
          seen.add(m.id);
          if (m.senderId && m.senderId !== currentApplicantId) {
            const target: NotificationTarget =
              profileType === 'business'
                ? { kind: 'candidate_list', requestId: row.id }
                : {
                    kind: 'chat',
                    contactId: String(row.data?.serviceProviderId || row.data?.service_provider_id || m.senderId),
                    contactName: row.data?.providerName || m.senderName || 'Business Owner',
                    contactPhotoURL: row.data?.providerPhotoURL || undefined,
                  };
            pushNotice(
              `New message from ${m.senderName || 'Contact'}: "${m.text}"`,
              'info',
              target
            );
          }
        }
      }
    }
  }, [isEntered, profileType, businessCandidateRequests, myApplicationRows, currentApplicantId]);

  // Watch active waiting application — launch map navigation when accepted/hired, or clear on shortlist/reject
  useEffect(() => {
    if (!waitingApp) return;
    const row = applicationRows.find((r) => r.id === waitingApp.requestId);
    if (!row) return;
    const status = String(row.data?.status || '').toLowerCase();
      if (status === 'shortlisted') {
      const owner = waitingApp.ownerName;
      const gigId = waitingApp.gigId;
      setWaitingApp(null);
      setWaitingMinimized(false);
      pushNotice(`${owner} added you to their shortlist before hiring! Stay ready for a video call.`, 'info', {
        kind: 'gig',
        gigId,
      });
    } else if (status === 'accepted' || status === 'hired') {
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
          if (selectedLocation) {
            destLat = selectedLocation.lat + 0.012;
            destLng = selectedLocation.lng + 0.012;
          } else {
            pushNotice(
              status === 'hired'
                ? `Congratulations! ${app.ownerName} hired you!`
                : `${app.ownerName} accepted your request!`,
              'ok',
              { kind: 'gig', gigId: app.gigId }
            );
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
          startDate: typeof row.data?.startDate === 'string' ? row.data.startDate : undefined,
          startTime: typeof row.data?.startTime === 'string' ? row.data.startTime : undefined,
        });
        setMapOpen(true);
        const startSchedule = formatStartSchedule(row.data?.startDate, row.data?.startTime);
        pushNotice(
          status === 'hired'
            ? `${app.ownerName} hired you${startSchedule ? ` (Starts ${startSchedule})` : ''}! Navigating to destination.`
            : `${app.ownerName} accepted! Navigating to destination.`,
          'ok',
          { kind: 'navigate', requestId: app.requestId, gigId: app.gigId }
        );
      };

      void startNav();
    } else if (status === 'declined' || status === 'rejected') {
      const owner = waitingApp.ownerName;
      const gigId = waitingApp.gigId;
      setWaitingApp(null);
      setWaitingMinimized(false);
      pushNotice(`${owner} rejected this request. You can apply again anytime.`, 'warn', {
        kind: 'gig',
        gigId,
      });
    }
  }, [applicationRows, waitingApp, selectedLocation]);

  const handleApplyToGig = async (gig: NearbyGigItem, note: string) => {
    if (!selectedLocation) return;
    // Remove any previously rejected/declined applications for this gig so user starts fresh
    const oldRejected = applicationRows.filter((row) => {
      const d = row.data || {};
      const cid = String(d.clientId || d.client_id || '').trim();
      const sid = String(d.serviceId || d.service_id || '').trim();
      const status = String(d.status || '').toLowerCase();
      return cid === currentApplicantId && sid === gig.id && (status === 'declined' || status === 'rejected');
    });
    for (const old of oldRejected) {
      try {
        await deleteDoc(doc(db, 'hireRequests', old.id));
      } catch {}
    }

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

  const handleUnapplyFromGig = async (gig: NearbyGigItem) => {
    const matches = applicationRows.filter((row) => {
      const d = row.data || {};
      const cid = String(d.clientId || d.client_id || '').trim();
      const sid = String(d.serviceId || d.service_id || '').trim();
      const status = String(d.status || 'pending').toLowerCase();
      return cid === currentApplicantId && sid === gig.id && status !== 'declined' && status !== 'rejected';
    });
    for (const row of matches) {
      await deleteDoc(doc(db, 'hireRequests', row.id));
    }
    if (waitingApp && waitingApp.gigId === gig.id) {
      setWaitingApp(null);
      setWaitingMinimized(false);
    }
    pushNotice('Unapplied from gig. You can apply again anytime.', 'info', {
      kind: 'gig',
      gigId: gig.id,
    });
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

  const handleConfirmHireWithSchedule = async (
    requestId: string,
    schedule: { startDate: string; startTime: string }
  ) => {
    if (profileType !== 'business') return;
    setUpdatingRequestId(requestId);
    try {
      const reqRow = applicationRows.find((r) => r.id === requestId);
      const d = reqRow?.data || {};
      const wasAlreadyHired = String(d.status || '').toLowerCase() === 'hired';
      const serviceId = String(d.serviceId || d.service_id || '').trim();
      const gigRow = serviceId ? serviceRows.find((r) => r.id === serviceId) : undefined;
      const gigCoords = gigRow
        ? extractGigCoords(gigRow.data || {}) || geocodedGigCoords[gigRow.id]
        : null;

      let destLat = Number(d.destLat);
      let destLng = Number(d.destLng);
      if (!Number.isFinite(destLat) || !Number.isFinite(destLng) || (destLat === 0 && destLng === 0)) {
        if (gigCoords) {
          destLat = gigCoords.lat;
          destLng = gigCoords.lng;
        } else if (
          Number.isFinite(Number(resolvedBusinessProfile.addressLat)) &&
          Number.isFinite(Number(resolvedBusinessProfile.addressLng)) &&
          (Number(resolvedBusinessProfile.addressLat) !== 0 ||
            Number(resolvedBusinessProfile.addressLng) !== 0)
        ) {
          destLat = Number(resolvedBusinessProfile.addressLat);
          destLng = Number(resolvedBusinessProfile.addressLng);
        } else if (selectedLocation) {
          destLat = selectedLocation.lat;
          destLng = selectedLocation.lng;
        }
      }

      const destLabel =
        (resolvedBusinessProfile.address && resolvedBusinessProfile.address.trim()) ||
        (typeof d.destLabel === 'string' && d.destLabel.trim()) ||
        (typeof gigRow?.data?.locationLabel === 'string' && gigRow.data.locationLabel.trim()) ||
        selectedLocation?.label ||
        d.serviceTitle ||
        'Business location';

      await updateDoc(doc(db, 'hireRequests', requestId), {
        status: 'hired',
        startDate: schedule.startDate,
        startTime: schedule.startTime,
        destLat: Number.isFinite(destLat) ? destLat : null,
        destLng: Number.isFinite(destLng) ? destLng : null,
        destLabel,
        respondedAt: new Date().toISOString(),
        scheduleUpdatedAt: new Date().toISOString(),
      });

      setHireScheduleModalReqId(null);
      setViewingRequestProfile(null);
      const scheduleLabel = formatStartSchedule(schedule.startDate, schedule.startTime);
      const candidateName = d.clientName || 'Candidate';
      pushNotice(
        wasAlreadyHired
          ? `Updated start time for ${candidateName}: ${scheduleLabel}.`
          : `Hired ${candidateName}! Start scheduled for ${scheduleLabel}.`,
        'ok',
        {
          kind: 'candidate_list',
          requestId,
        }
      );
    } finally {
      setUpdatingRequestId(null);
    }
  };

  const handleRespondToIncoming = async (
    requestId: string,
    nextStatus: 'shortlisted' | 'accepted' | 'hired' | 'declined'
  ) => {
    if (profileType !== 'business') return;
    if (nextStatus === 'hired') {
      setHireScheduleModalReqId(requestId);
      return;
    }
    setUpdatingRequestId(requestId);
    try {
      await updateDoc(doc(db, 'hireRequests', requestId), {
        status: nextStatus,
        respondedAt: new Date().toISOString(),
      });
      if (nextStatus === 'declined' && businessCandidateRequests.length <= 1) {
        setIncomingOpen(false);
      }
      if (nextStatus === 'shortlisted') {
        pushNotice('Added applicant to your shortlist before hiring.', 'info', {
          kind: 'candidate_list',
          requestId,
        });
      } else if (nextStatus === 'accepted') {
        pushNotice('Request accepted! You can still video call or hire anytime.', 'ok', {
          kind: 'candidate_list',
          requestId,
        });
      } else {
        pushNotice('Request rejected.', 'warn', { kind: 'candidate_list' });
      }
    } finally {
      setUpdatingRequestId(null);
    }
  };

  const handleSendCandidateChatMessage = async (requestId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reqRow = applicationRows.find((r) => r.id === requestId);
    const existingMsgs: CandidateChatMessage[] = Array.isArray(reqRow?.data?.chatMessages)
      ? reqRow.data.chatMessages
      : [];
    const nextMsg: CandidateChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderId: currentApplicantId,
      senderName: currentUserProfile.name,
      text: trimmed,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: Date.now(),
    };
    seenChatMessageIdsRef.current?.add(nextMsg.id);
    await updateDoc(doc(db, 'hireRequests', requestId), {
      chatMessages: [...existingMsgs, nextMsg],
      lastChatAt: new Date().toISOString(),
    });
  };

  const handleStartVideoCall = (details: RequestProfileDetails) => {
    playTapSound(soundEnabled);
    const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setActiveCallSession({
      requestId: details.requestId,
      callId,
      role: 'caller',
      remoteUser: {
        id: details.clientId,
        name: details.clientName,
        photoURL: details.clientPhotoURL,
        trade: details.trade,
      },
      gigTitle: details.serviceTitle,
    });
  };

  const handleAnswerIncomingCall = () => {
    if (!incomingVideoCall) return;
    playTapSound(soundEnabled);
    setActiveCallSession({
      requestId: incomingVideoCall.requestId,
      callId: incomingVideoCall.callId,
      role: 'callee',
      remoteUser: {
        id: incomingVideoCall.callerId,
        name: incomingVideoCall.callerName,
        photoURL: incomingVideoCall.callerPhotoURL,
      },
      gigTitle: incomingVideoCall.gigTitle,
      initialActiveCall: incomingVideoCall.activeCall,
    });
  };

  const handleDeclineIncomingCall = async () => {
    if (!incomingVideoCall) return;
    playTapSound(soundEnabled);
    const { requestId, callId } = incomingVideoCall;
    setDismissedCallIds((prev) => [...prev, callId]);
    try {
      await updateDoc(doc(db, 'hireRequests', requestId), {
        activeCall: {
          callId,
          status: 'rejected',
          updatedAt: new Date().toISOString(),
        },
      });
    } catch {}
  };

  const businessOwnedGigs = useMemo<BusinessGigSummary[]>(() => {
    return serviceRows
      .filter((row) => {
        const d = row.data || {};
        const rt = String(d.recordType || '').toLowerCase();
        if (rt === 'vacancy' || rt === 'chat_message') return false;
        const oid =
          (typeof d.userId === 'string' && d.userId.trim()) ||
          (typeof d.ownerId === 'string' && d.ownerId.trim()) ||
          '';
        return Boolean(oid && oid === currentApplicantId);
      })
      .map((row) => {
        const d = row.data || {};
        const rawPrice = d.price ?? d.rate ?? d.pay ?? d.amount ?? d.budget;
        return {
          id: row.id,
          title:
            (typeof d.title === 'string' && d.title.trim()) ||
            (typeof d.serviceName === 'string' && d.serviceName.trim()) ||
            'Casual Gig',
          category:
            (typeof d.category === 'string' && d.category.trim()) ||
            (typeof d.trade === 'string' && d.trade.trim()) ||
            'General',
          priceLabel: formatGigPrice(rawPrice, userCurrency),
          locationLabel:
            (typeof d.locationLabel === 'string' && d.locationLabel.trim()) ||
            (typeof d.locationName === 'string' && d.locationName.trim()) ||
            '',
        };
      });
  }, [serviceRows, currentApplicantId, userCurrency]);

  const handleOpenEditGigById = (gigId: string) => {
    const row = serviceRows.find((r) => r.id === gigId);
    if (!row) return;
    const d = row.data || {};
    const coords = extractGigCoords(d) || geocodedGigCoords[row.id];
    const locLabel =
      (typeof d.locationLabel === 'string' && d.locationLabel.trim()) ||
      (typeof d.locationName === 'string' && d.locationName.trim()) ||
      (typeof d.address === 'string' && d.address.trim()) ||
      '';
    const rawPrice = d.price ?? d.rate ?? d.pay ?? d.amount ?? d.budget;
    setEditingGig({
      id: row.id,
      title:
        (typeof d.title === 'string' && d.title.trim()) ||
        (typeof d.serviceName === 'string' && d.serviceName.trim()) ||
        '',
      category:
        (typeof d.category === 'string' && d.category.trim()) ||
        (typeof d.trade === 'string' && d.trade.trim()) ||
        selectedTrade ||
        'Moving & Lifting',
      price: rawPrice !== undefined && rawPrice !== null ? String(rawPrice) : '',
      description:
        (typeof d.description === 'string' && d.description.trim()) ||
        (typeof d.details === 'string' && d.details.trim()) ||
        '',
      location: coords
        ? { lat: coords.lat, lng: coords.lng, label: locLabel }
        : locLabel
          ? { lat: 0, lng: 0, label: locLabel }
          : selectedLocation,
    });
  };

  const handleCreateGig = async (payload: NewGigPayload) => {
    const ownerId = user?.uid || 'guest_admin';
    const createdGig = await addDoc(collection(db, 'services'), {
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
    pushNotice('Gig post published! Others can now view and apply.', 'ok', {
      kind: 'gig',
      gigId: createdGig.id,
    });
  };

  const handleUpdateGig = async (gigId: string, payload: NewGigPayload) => {
    attemptedGeocodeRef.current.delete(gigId);
    setGeocodedGigCoords((prev) => {
      if (!(gigId in prev)) return prev;
      const next = { ...prev };
      delete next[gigId];
      return next;
    });
    await updateDoc(doc(db, 'services', gigId), {
      title: payload.title,
      category: payload.category,
      trade: payload.category,
      price: payload.price,
      currency: userCurrency.code,
      description: payload.description,
      locationLabel: payload.location?.label || '',
      lat: payload.location?.lat || 0,
      lng: payload.location?.lng || 0,
      updatedAt: new Date().toISOString(),
    });
    if (payload.location?.countryCode) {
      setUserCurrency(currencyFromCountryCode(payload.location.countryCode, true));
    }
    pushNotice('Gig post updated.', 'ok', { kind: 'gig', gigId });
  };

  const handleDeleteGig = async (gigId: string) => {
    await deleteDoc(doc(db, 'services', gigId));
    pushNotice('Gig post deleted.', 'info', { kind: 'gig' });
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
      setGigsOpen(false);
      setGigsMinimized(false);
      setFocusTarget(null);
      setWaitingApp(null);
      setWaitingMinimized(false);
      setNavigationTarget(null);
      setIncomingOpen(false);
      setCandidateListTab('all');
      setActiveCallSession(null);
      setDismissedCallIds([]);
      setDismissedPopupRequestIds([]);
      seenMyRequestStatusesRef.current = null;
      seenIncomingPopupIdsRef.current = null;
      seenChatMessageIdsRef.current = null;
      setAvatarModalOpen(false);
      setCreateGigOpen(false);
      setEditingGig(null);
      setFullScreenGig(null);
      setActiveTab('gigs');
      setAppNotifications([]);
      setSelectedTrade('');
      setSelectedLocation(null);
      clearLockedLocation();
      setProfileType(null);
      clearProfileType();
      setProfileTypePromptOpen(true);
      setEmail('');
      setPassword('');
      setMode('signup');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Sign-out failed.' });
    } finally {
      setBusy(false);
    }
  };

  if (showSplash) {
    return (
      <div className="relative flex h-dvh flex-col items-center justify-center bg-slate-100">
        <ToolsWallpaper />
        <div className="relative z-10 flex flex-col items-center justify-center p-6 text-center">
          <h1 className="font-display text-5xl font-extrabold tracking-tight text-[#4a0404] drop-shadow-xs">
            Casually
          </h1>
          <p className="mt-2 text-xs font-medium text-slate-600">
            Local marketplace &amp; trade services
          </p>
        </div>
      </div>
    );
  }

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
      <div className="relative flex h-dvh flex-col bg-slate-100 text-slate-900">
        <ToolsWallpaper />
        <main className="relative z-10 flex flex-1 items-center justify-center p-4">
          <div className="w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-md backdrop-blur-[2px]">
            <form onSubmit={handleSubmit} className="space-y-2.5">
              <div className="text-center mb-1">
                <span className="font-display text-lg font-extrabold tracking-tight text-black">Casually</span>
              </div>
              <h1 className="font-display text-center text-sm font-bold tracking-tight text-slate-700">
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
                <div
                  className={`flex items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                    notice.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  <span>{notice.text}</span>
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    aria-label="Clear message"
                    className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}

              {mode === 'signup' && (
                <label className="flex items-start gap-2 pt-1 text-[11px] text-slate-600 select-none cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={agreedToTerms}
                    onChange={(e) => setAgreedToTerms(e.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>
                    I agree to the <span className="font-semibold text-emerald-700 underline">Terms and Conditions</span> and Privacy Policy
                  </span>
                </label>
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
        </main>
        {/* Bottom Menu Bar with nothing in */}
        <nav
          aria-label="Bottom navigation"
          className="relative z-10 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="mx-auto flex h-16 max-w-md items-center justify-center px-4" />
        </nav>

        {/* Startup pop-up after 5s name display: choose Seeker or Business profile */}
        {profileTypePromptOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Choose profile type"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-[340px] rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
              <div className="mb-4 text-center">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Welcome to Casually
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Choose the type of profile you want to create
                </p>
              </div>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectProfileType('seeker')}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-black hover:bg-white active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black text-white">
                    <Search className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900">Create seeker profile</p>
                    <p className="text-[11px] text-slate-500">Find and apply for casual gigs near you</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectProfileType('business')}
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-black hover:bg-white active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900">Create business profile</p>
                    <p className="text-[11px] text-slate-500">Post gigs &amp; customize your backcover</p>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const ringRadius = 112;

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-slate-100 text-slate-900">
      <ToolsWallpaper />

      {/* Main content based on activeTab */}
      {activeTab === 'chat' ? (() => {
        const contactMap = new Map<string, GigOwnerAvatar>();
        for (const owner of gigOwners) {
          if (owner.id && owner.id !== currentApplicantId) {
            contactMap.set(owner.id, owner);
          }
        }
        if (profileType === 'business') {
          for (const req of businessCandidateRequests) {
            const pd = getRequestProfileDetails(req);
            if (pd.clientId && pd.clientId !== currentApplicantId && !contactMap.has(pd.clientId)) {
              contactMap.set(pd.clientId, {
                id: pd.clientId,
                name: pd.clientName,
                photoURL: pd.clientPhotoURL,
              });
            }
          }
        } else {
          for (const req of myApplicationRows) {
            const d = req.data || {};
            const pid = String(d.serviceProviderId || d.service_provider_id || '').trim();
            if (pid && pid !== currentApplicantId && !contactMap.has(pid)) {
              contactMap.set(pid, {
                id: pid,
                name: d.providerName || 'Business Owner',
                photoURL: d.providerPhotoURL || undefined,
              });
            }
          }
        }
        const chatContacts = Array.from(contactMap.values());
        const activeChatRequest = activeChatContact
          ? (profileType === 'business'
              ? businessCandidateRequests.find(
                  (r) => String(r.data?.clientId || r.data?.client_id || '') === activeChatContact.id
                )
              : myApplicationRows.find(
                  (r) =>
                    String(r.data?.serviceProviderId || r.data?.service_provider_id || '') ===
                    activeChatContact.id
                )) || null
          : null;
        const activeRequestMessages: CandidateChatMessage[] =
          activeChatRequest && Array.isArray(activeChatRequest.data?.chatMessages)
            ? activeChatRequest.data.chatMessages
            : [];

        return (
          <main className="relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                {activeChatContact && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound(soundEnabled);
                      setActiveChatContact(null);
                    }}
                    className="mr-1 text-xs font-semibold text-slate-700 hover:text-black"
                  >
                    &larr; Back
                  </button>
                )}
                <MessageSquare className="h-5 w-5 text-black" />
                <h2 className="font-display text-sm font-bold text-slate-900">
                  {activeChatContact ? activeChatContact.name : 'Chat Contacts'}
                </h2>
              </div>
              {activeChatContact && profileType === 'business' && activeChatRequest ? (
                <button
                  type="button"
                  onClick={() => handleStartVideoCall(getRequestProfileDetails(activeChatRequest))}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs hover:bg-blue-700"
                >
                  <Video className="h-3.5 w-3.5" />
                  Video Call
                </button>
              ) : activeChatContact && profileType !== 'business' ? (
                <button
                  type="button"
                  onClick={() => {
                    playTapSound(soundEnabled);
                    const row = userRows.find((r) => r.id === activeChatContact.id);
                    const bp = (row?.data?.businessProfile || null) as Partial<BusinessProfileData> | null;
                    setViewingBusinessProfile({
                      ownerId: activeChatContact.id,
                      ownerName: activeChatContact.name,
                      ownerPhotoURL: activeChatContact.photoURL,
                      fallbackEmail: typeof row?.data?.email === 'string' ? row.data.email : undefined,
                      businessProfile: bp,
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
                >
                  <Building2 className="h-3.5 w-3.5" />
                  Business Profile
                </button>
              ) : null}
            </div>

            {!activeChatContact ? (
              <div className="flex-1 overflow-y-auto px-4 pt-2 pb-10">
                <div className="mx-auto w-full max-w-xl divide-y divide-slate-100">
                  {chatContacts.length === 0 ? (
                    <p className="py-12 text-center text-xs text-slate-500">
                      No contacts available yet. Post or apply to a gig to chat!
                    </p>
                  ) : (
                    chatContacts.map((owner) => (
                      <button
                        key={owner.id}
                        type="button"
                        onClick={() => {
                          playTapSound(soundEnabled);
                          setActiveChatContact(owner);
                        }}
                        className="flex w-full items-center gap-3 rounded-xl p-3 text-left transition hover:bg-slate-50"
                      >
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-slate-900">
                          <OwnerAvatar owner={owner} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-900">{owner.name}</p>
                          <p className="truncate text-[11px] text-slate-500">Tap to start conversation</p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col bg-slate-50/60">
                <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
                  <div className="mx-auto w-full max-w-xl space-y-2.5">
                    {activeChatRequest ? (
                      activeRequestMessages.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-500">
                          No messages yet. Say hello to {activeChatContact.name}!
                        </p>
                      ) : (
                        activeRequestMessages.map((msg) => {
                          const isMe = msg.senderId === currentApplicantId;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                                  isMe
                                    ? 'rounded-br-xs bg-black text-white'
                                    : 'rounded-bl-xs border border-slate-200 bg-white text-slate-900'
                                }`}
                              >
                                {msg.text}
                              </div>
                              <span className="mt-0.5 px-1 text-[9px] text-slate-400">
                                {isMe ? 'You' : msg.senderName} • {msg.time}
                              </span>
                            </div>
                          );
                        })
                      )
                    ) : (
                      chatMessages
                        .filter((m) => m.contactId === activeChatContact.id || m.contactId === 'sample')
                        .map((msg) => (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${msg.sender === 'me' ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                                msg.sender === 'me'
                                  ? 'rounded-br-xs bg-black text-white'
                                  : 'rounded-bl-xs border border-slate-200 bg-white text-slate-900'
                              }`}
                            >
                              {msg.text}
                            </div>
                            <span className="mt-0.5 px-1 text-[9px] text-slate-400">{msg.time}</span>
                          </div>
                        ))
                    )}
                  </div>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmed = chatInput.trim();
                    if (!trimmed) return;
                    playTapSound(soundEnabled);
                    setChatInput('');
                    if (activeChatRequest) {
                      await handleSendCandidateChatMessage(activeChatRequest.id, trimmed);
                    } else {
                      const newMsg = {
                        id: String(Date.now()),
                        contactId: activeChatContact.id,
                        text: trimmed,
                        sender: 'me' as const,
                        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                      };
                      setChatMessages((prev) => [...prev, newMsg]);
                    }
                  }}
                  className="shrink-0 border-t border-slate-100 bg-white px-4 pt-3 pb-6"
                >
                  <div className="mx-auto flex w-full max-w-xl items-center gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Type a message..."
                      className="h-10 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none focus:border-black focus:bg-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex h-10 items-center justify-center rounded-lg bg-black px-4 text-xs font-semibold text-white transition hover:bg-slate-800"
                    >
                      Send
                    </button>
                  </div>
                </form>
              </div>
            )}
          </main>
        );
      })() : activeTab === 'notifications' ? (() => {
        const visibleBusinessCandidates =
          profileType === 'business'
            ? businessCandidateRequests.filter((r) => !clearedNotificationIds.includes(r.id))
            : [];
        const visibleMyApps =
          profileType !== 'business'
            ? myApplicationRows.filter((r) => !clearedNotificationIds.includes(r.id))
            : [];
        const hasAnyAlerts =
          visibleBusinessCandidates.length > 0 ||
          visibleMyApps.length > 0 ||
          appNotifications.length > 0 ||
          Boolean(waitingApp);
        return (
          <main className="relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-black" />
                <h2 className="font-display text-sm font-bold text-slate-900">Notifications &amp; Alerts</h2>
              </div>
              <div className="flex items-center gap-2">
                {profileType === 'business' && (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound(soundEnabled);
                      setIncomingOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    Candidate List ({businessCandidateRequests.length})
                  </button>
                )}
                {hasAnyAlerts && (
                  <button
                    type="button"
                    onClick={clearAllNotices}
                    className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 transition hover:bg-red-100 hover:text-red-800"
                  >
                    Clear all notifications
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 pt-2 pb-10">
              <div className="mx-auto w-full max-w-xl divide-y divide-slate-100">
                {!hasAnyAlerts ? (
                  <p className="py-12 text-center text-xs text-slate-500">
                    No notification alerts right now.
                  </p>
                ) : (
                  <>
                    {appNotifications.map((notif) => (
                      <div
                        key={notif.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOpenNotificationTarget(notif)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleOpenNotificationTarget(notif);
                          }
                        }}
                        className="my-2.5 flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/90 p-3.5 transition hover:border-slate-400 hover:bg-slate-100/80"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                          <span
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              notif.tone === 'ok'
                                ? 'bg-emerald-100 text-emerald-700'
                                : notif.tone === 'warn'
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            <Bell className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-900">{notif.text}</p>
                            <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
                              {notif.time} · Tap to open
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            clearNoticeById(notif.id);
                          }}
                          aria-label="Clear notification"
                          className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <X className="h-3 w-3" />
                          Clear
                        </button>
                      </div>
                    ))}
                    {visibleBusinessCandidates.map((req) => {
                      const d = req.data || {};
                      const statusLower = String(d.status || 'pending').toLowerCase();
                      const busyReq = updatingRequestId === req.id;
                      const profileDetails = getRequestProfileDetails(req);
                      const statusBadge =
                        statusLower === 'shortlisted'
                          ? { label: 'On Shortlist', cls: 'bg-amber-100 text-amber-800 border-amber-200' }
                          : statusLower === 'accepted'
                            ? { label: 'Accepted', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
                            : statusLower === 'hired'
                              ? { label: 'Hired', cls: 'bg-blue-100 text-blue-800 border-blue-200' }
                              : { label: 'New Request', cls: 'bg-slate-200 text-slate-800 border-slate-300' };
                      return (
                        <div
                          key={req.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            playTapSound(soundEnabled);
                            if (profileType === 'business') {
                              setSelectedCandidateIdForOpen(req.id);
                              setIncomingOpen(true);
                            } else {
                              setViewingRequestProfile(profileDetails);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              playTapSound(soundEnabled);
                              if (profileType === 'business') {
                                setSelectedCandidateIdForOpen(req.id);
                                setIncomingOpen(true);
                              } else {
                                setViewingRequestProfile(profileDetails);
                              }
                            }
                          }}
                          className="my-2.5 cursor-pointer rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 transition hover:border-slate-400 hover:bg-slate-100/70"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              {profileDetails.clientPhotoURL ? (
                                <img
                                  src={profileDetails.clientPhotoURL}
                                  alt={profileDetails.clientName}
                                  className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover shadow-sm"
                                />
                              ) : (
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black text-xs font-bold text-white shadow-sm">
                                  {profileDetails.clientName.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="truncate text-xs font-bold text-slate-900">
                                    {profileDetails.clientName}
                                  </p>
                                  <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${statusBadge.cls}`}>
                                    {statusBadge.label}
                                  </span>
                                  {profileDetails.trade && (
                                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700 border border-slate-200">
                                      {profileDetails.trade}
                                    </span>
                                  )}
                                </div>
                                <p className="truncate text-[11px] text-slate-600">
                                  {profileDetails.serviceTitle}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                playTapSound(soundEnabled);
                                setViewingRequestProfile(profileDetails);
                              }}
                              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-sm hover:bg-slate-100"
                            >
                              <User className="h-3 w-3" />
                              Profile
                            </button>
                          </div>

                          {profileDetails.note && (
                            <p className="mt-2 rounded-lg bg-white p-2 text-[11px] text-slate-700 border border-slate-100 italic">
                              &ldquo;{profileDetails.note}&rdquo;
                            </p>
                          )}

                          {statusLower === 'hired' && (
                            <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px] font-medium text-emerald-900">
                              <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                              <span className="truncate">
                                {formatStartSchedule(d.startDate, d.startTime)
                                  ? `Starts ${formatStartSchedule(d.startDate, d.startTime)}`
                                  : 'Start date & time not set yet'}
                              </span>
                            </div>
                          )}

                          <div className="mt-3 flex items-center gap-1.5 flex-wrap" onClick={(e) => e.stopPropagation()}>
                            {profileType === 'business' && (
                              <button
                                type="button"
                                onClick={() => handleStartVideoCall(profileDetails)}
                                className="inline-flex h-8 flex-1 min-w-[96px] items-center justify-center gap-1 rounded-lg bg-blue-600 px-2.5 text-[11px] font-semibold text-white shadow-sm hover:bg-blue-700"
                              >
                                <Video className="h-3.5 w-3.5" />
                                Video Call
                              </button>
                            )}
                            {statusLower !== 'shortlisted' && statusLower !== 'hired' && (
                              <button
                                type="button"
                                disabled={busyReq}
                                onClick={() => void handleRespondToIncoming(req.id, 'shortlisted')}
                                className="inline-flex h-8 flex-1 min-w-[92px] items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                              >
                                <ListPlus className="h-3.5 w-3.5" />
                                Add to List
                              </button>
                            )}
                            {statusLower !== 'accepted' && statusLower !== 'hired' && (
                              <button
                                type="button"
                                disabled={busyReq}
                                onClick={() => void handleRespondToIncoming(req.id, 'accepted')}
                                className="inline-flex h-8 flex-1 min-w-[82px] items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
                              >
                                {busyReq ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                Accept
                              </button>
                            )}
                            {(statusLower === 'shortlisted' || statusLower === 'accepted') && (
                              <button
                                type="button"
                                disabled={busyReq}
                                onClick={() => void handleRespondToIncoming(req.id, 'hired')}
                                className="inline-flex h-8 flex-1 min-w-[82px] items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 text-[11px] font-semibold text-white shadow-sm hover:bg-black disabled:opacity-60"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Hire
                              </button>
                            )}
                            {statusLower === 'hired' && profileType === 'business' && (
                              <button
                                type="button"
                                disabled={busyReq}
                                onClick={() => setHireScheduleModalReqId(req.id)}
                                className="inline-flex h-8 flex-1 min-w-[116px] items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                {d.startDate || d.startTime ? 'Edit Start Time' : 'Set Start Time'}
                              </button>
                            )}
                            {statusLower !== 'hired' && (
                              <button
                                type="button"
                                disabled={busyReq}
                                onClick={() => void handleRespondToIncoming(req.id, 'declined')}
                                className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-800 hover:bg-red-50 hover:border-red-200 hover:text-red-700 disabled:opacity-60"
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                playTapSound(soundEnabled);
                                setClearedNotificationIds((prev) => [...prev, req.id]);
                              }}
                              className="inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100"
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {visibleMyApps.map((req) => {
                      const d = req.data || {};
                      const statusLower = String(d.status || 'pending').toLowerCase();
                      const ac = d.activeCall as ActiveCallSignal | undefined;
                      const isRingingForMe = Boolean(ac && ac.status === 'ringing' && !dismissedCallIds.includes(ac.callId));
                      const gigId = String(d.serviceId || d.service_id || '').trim() || undefined;
                      const badge =
                        statusLower === 'shortlisted'
                          ? { label: 'Shortlisted', cls: 'bg-amber-100 text-amber-800 border-amber-200' }
                          : statusLower === 'accepted'
                            ? { label: 'Accepted', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
                            : statusLower === 'hired'
                              ? { label: 'Hired', cls: 'bg-blue-100 text-blue-800 border-blue-200' }
                              : statusLower === 'declined' || statusLower === 'rejected'
                                ? { label: 'Rejected', cls: 'bg-red-100 text-red-700 border-red-200' }
                                : { label: 'Pending', cls: 'bg-slate-200 text-slate-700 border-slate-300' };
                      return (
                        <div
                          key={req.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            playTapSound(soundEnabled);
                            openGigById(gigId);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              playTapSound(soundEnabled);
                              openGigById(gigId);
                            }
                          }}
                          className="my-2.5 cursor-pointer rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 transition hover:border-slate-400 hover:bg-slate-100/70"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="truncate text-xs font-bold text-slate-900">
                                  {d.serviceTitle || 'Casual Gig'}
                                </p>
                                <span className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${badge.cls}`}>
                                  {badge.label}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[11px] text-slate-600">
                                Business: {d.providerName || 'Gig Provider'} · Tap to view gig
                              </p>
                              {statusLower === 'hired' && (
                                <div className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2.5 py-2 text-[11px] text-emerald-950">
                                  <div className="flex items-center gap-1.5 font-semibold">
                                    <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                    <span>
                                      {formatStartSchedule(d.startDate, d.startTime)
                                        ? `Start: ${formatStartSchedule(d.startDate, d.startTime)}`
                                        : 'You are hired — waiting for start time'}
                                    </span>
                                  </div>
                                  {d.destLabel && (
                                    <p className="mt-0.5 truncate text-[10px] text-emerald-800">
                                      Location: {d.destLabel}
                                    </p>
                                  )}
                                </div>
                              )}
                              {(statusLower === 'declined' || statusLower === 'rejected') && (
                                <p className="mt-1 text-[10px] font-medium text-amber-700">
                                  You can apply again on this gig anytime.
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                playTapSound(soundEnabled);
                                setClearedNotificationIds((prev) => [...prev, req.id]);
                              }}
                              className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <X className="h-3 w-3" />
                              Clear
                            </button>
                          </div>
                          <div className="mt-2.5 flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            {statusLower === 'hired' && (
                              <button
                                type="button"
                                onClick={() => void startNavigationToHireRequest(req)}
                                className="inline-flex h-8 flex-1 min-w-[140px] items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-700"
                              >
                                <Navigation className="h-3.5 w-3.5" />
                                Start Navigation
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                playTapSound(soundEnabled);
                                const pid = String(d.serviceProviderId || d.service_provider_id || '').trim();
                                if (pid) {
                                  setActiveChatContact({
                                    id: pid,
                                    name: d.providerName || 'Business Owner',
                                    photoURL: d.providerPhotoURL || undefined,
                                  });
                                  setActiveTab('chat');
                                }
                              }}
                              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Chat{Array.isArray(d.chatMessages) && d.chatMessages.length > 0 ? ` (${d.chatMessages.length})` : ''}
                            </button>
                            {(() => {
                              const pid = String(d.serviceProviderId || d.service_provider_id || '').trim();
                              if (!pid) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTapSound(soundEnabled);
                                    const row = userRows.find((r) => r.id === pid);
                                    const bp = (row?.data?.businessProfile || null) as Partial<BusinessProfileData> | null;
                                    setViewingBusinessProfile({
                                      ownerId: pid,
                                      ownerName: d.providerName || 'Business Owner',
                                      ownerPhotoURL: d.providerPhotoURL || undefined,
                                      fallbackEmail: typeof row?.data?.email === 'string' ? row.data.email : undefined,
                                      businessProfile: bp,
                                    });
                                  }}
                                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
                                >
                                  <Building2 className="h-3.5 w-3.5" />
                                  Business
                                </button>
                              );
                            })()}
                            {isRingingForMe && (
                              <button
                                type="button"
                                onClick={handleAnswerIncomingCall}
                                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-700"
                              >
                                <Video className="h-3.5 w-3.5" />
                                Answer Video Call from {ac?.callerName || d.providerName || 'Business'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {waitingApp && (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          playTapSound(soundEnabled);
                          openGigById(waitingApp.gigId);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            playTapSound(soundEnabled);
                            openGigById(waitingApp.gigId);
                          }
                        }}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-3 transition hover:bg-slate-50"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-900">
                            Waiting for {waitingApp.ownerName}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {waitingApp.gigTitle} · Tap to view gig
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playTapSound(soundEnabled);
                            setWaitingApp(null);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </main>
        );
      })() : activeTab === 'settings' ? (
        <main className="relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
          <div className="shrink-0 border-b border-slate-100 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-black" />
              <h2 className="font-display text-sm font-bold text-slate-900">Settings</h2>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto px-5 pt-5 pb-10">
            <div className="mx-auto w-full max-w-xl space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <p className="text-xs font-bold text-slate-900">Sound effects</p>
                  <p className="text-[11px] text-slate-500">Play click sound on interaction</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    toggleSound();
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    soundEnabled ? 'bg-black' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                      soundEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div>
                  <p className="text-xs font-bold text-slate-900">Account profile</p>
                  <p className="text-[11px] text-slate-500 capitalize">
                    {profileType === 'business' ? 'Business account (with backcover)' : 'Seeker / User account'}
                  </p>
                </div>
                {profileType === 'business' ? (
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound(soundEnabled);
                      setActiveTab('profile');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 shadow-xs hover:bg-slate-100 cursor-pointer"
                  >
                    <Building2 className="h-3 w-3" />
                    Open profile
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-800 shadow-sm">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Locked
                  </div>
                )}
              </div>

              {(profileType === 'seeker' || profileType === 'business') && (() => {
                const origin =
                  typeof window !== 'undefined' ? window.location.origin : 'https://casually.app';
                const query =
                  referralAudience === 'user'
                    ? `?ref=${encodeURIComponent(currentApplicantId)}&invite=seeker`
                    : referralAudience === 'business'
                      ? `?ref=${encodeURIComponent(currentApplicantId)}&invite=business`
                      : `?ref=${encodeURIComponent(currentApplicantId)}`;
                const referralLink = `${origin}/${query}`;
                const inviteText =
                  referralAudience === 'business'
                    ? 'Join Casually for Business! Post local gigs and connect with workers nearby:'
                    : referralAudience === 'user'
                      ? 'Join me on Casually! Create your seeker profile and find casual gigs nearby:'
                      : 'Join me on Casually! Find local casual gigs or invite your business to post services:';

                const realInvitedCount = referralRows.filter((r) => {
                  const d = r.data || {};
                  const ref = String(d.referrerId || d.referrer_id || '').trim();
                  return Boolean(ref && ref === currentApplicantId);
                }).length;

                const totalInvited = Math.max(realInvitedCount, demoReferralCount);
                const targetInvites = 50;
                const progressPercent = Math.min(100, Math.round((totalInvited / targetInvites) * 100));
                const remaining = Math.max(0, targetInvites - totalInvited);
                const isGoalReached = totalInvited >= targetInvites;

                const socialPlatforms = [
                  {
                    id: 'whatsapp',
                    name: 'WhatsApp',
                    href: `https://wa.me/?text=${encodeURIComponent(`${inviteText} ${referralLink}`)}`,
                    bg: 'bg-[#25D366] text-white hover:brightness-95',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                        <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.47 0 .11 5.36.11 11.95c0 2.11.55 4.16 1.6 5.98L0 24l6.22-1.63a11.9 11.9 0 0 0 5.84 1.49h.01c6.59 0 11.95-5.36 11.95-11.95 0-3.19-1.24-6.19-3.5-8.43Zm-8.46 18.37h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.22-3.69.97.99-3.6-.24-.37a9.89 9.89 0 0 1-1.52-5.29c0-5.46 4.44-9.9 9.91-9.9 2.65 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.47-4.44 9.9-9.93 9.9Zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15s-.77.97-.94 1.17c-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37s-1.05 1.02-1.05 2.49 1.07 2.89 1.22 3.09c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
                      </svg>
                    ),
                  },
                  {
                    id: 'facebook',
                    name: 'Facebook',
                    href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
                      referralLink
                    )}&quote=${encodeURIComponent(inviteText)}`,
                    bg: 'bg-[#1877F2] text-white hover:brightness-95',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                        <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0Z" />
                      </svg>
                    ),
                  },
                  {
                    id: 'x',
                    name: 'X',
                    href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(
                      inviteText
                    )}&url=${encodeURIComponent(referralLink)}`,
                    bg: 'bg-black text-white hover:bg-slate-800',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                      </svg>
                    ),
                  },
                  {
                    id: 'linkedin',
                    name: 'LinkedIn',
                    href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
                      referralLink
                    )}`,
                    bg: 'bg-[#0A66C2] text-white hover:brightness-95',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
                      </svg>
                    ),
                  },
                  {
                    id: 'telegram',
                    name: 'Telegram',
                    href: `https://t.me/share/url?url=${encodeURIComponent(
                      referralLink
                    )}&text=${encodeURIComponent(inviteText)}`,
                    bg: 'bg-[#229ED9] text-white hover:brightness-95',
                    icon: (
                      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                        <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                      </svg>
                    ),
                  },
                  {
                    id: 'email',
                    name: 'Email',
                    href: `mailto:?subject=${encodeURIComponent(
                      'Join Casually'
                    )}&body=${encodeURIComponent(`${inviteText}\n\n${referralLink}`)}`,
                    bg: 'bg-slate-700 text-white hover:bg-slate-800',
                    icon: <Mail className="h-4 w-4" />,
                  },
                ];

                const handleCopyReferral = async () => {
                  playTapSound(soundEnabled);
                  try {
                    await navigator.clipboard.writeText(referralLink);
                    setReferralCopied(true);
                    setTimeout(() => setReferralCopied(false), 2200);
                  } catch {}
                };

                const handleNativeShare = async () => {
                  playTapSound(soundEnabled);
                  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                    try {
                      await navigator.share({
                        title: 'Join Casually',
                        text: inviteText,
                        url: referralLink,
                      });
                    } catch {}
                  }
                };

                return (
                  <div className="space-y-3.5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    {/* R200 Reward Progress Bar Card — Seeker Accounts Only */}
                    {profileType === 'seeker' && (
                      <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-teal-50/40 to-white p-3.5 shadow-xs">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs ring-4 ring-emerald-100">
                              <Trophy className="h-5 w-5" />
                            </span>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="font-display text-xs font-bold text-slate-900">
                                  Earn R200 Reward
                                </p>
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-2xs">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  R200
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500">
                                Invite 50 users to join the app to unlock your reward
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Progress Metrics & Bar */}
                        <div className="mt-3.5 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-1 font-bold text-slate-900">
                              <span className="text-sm font-extrabold text-emerald-700 tabular-nums">
                                {totalInvited}
                              </span>
                              <span className="text-slate-400">/</span>
                              <span className="text-slate-600">{targetInvites} users invited</span>
                            </div>
                            <span className="font-bold text-slate-700 tabular-nums">
                              {progressPercent}%
                            </span>
                          </div>

                          {/* Interactive Progress Bar */}
                          <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 shadow-2xs transition-all duration-500 ease-out"
                              style={{ width: `${progressPercent}%` }}
                            />
                          </div>

                          {/* Milestone indicators / status text */}
                          <div className="flex flex-wrap items-center justify-between gap-1 pt-1 text-[11px]">
                            {isGoalReached ? (
                              <span className="flex items-center gap-1 font-bold text-emerald-800">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                Goal reached! You earned your R200 reward!
                              </span>
                            ) : (
                              <span className="text-slate-600">
                                Invite <strong className="text-slate-900">{remaining}</strong> more {remaining === 1 ? 'user' : 'users'} to reach R200
                              </span>
                            )}

                            {/* Quick test buttons to preview progress */}
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound(soundEnabled);
                                  const next = Math.min(50, totalInvited + 5);
                                  setDemoReferralCount(next);
                                  try {
                                    localStorage.setItem('casually_demo_ref_count', String(next));
                                  } catch {}
                                }}
                                title="Test invite progress (+5)"
                                className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-50 active:scale-95"
                              >
                                +5 test
                              </button>
                              {demoReferralCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTapSound(soundEnabled);
                                    setDemoReferralCount(0);
                                    try {
                                      localStorage.removeItem('casually_demo_ref_count');
                                    } catch {}
                                  }}
                                  title="Reset test counter"
                                  className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-slate-100"
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-2 pt-1">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Your invite link
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {profileType === 'business'
                            ? 'Share on social media to invite workers and businesses (rewards apply to seeker accounts only)'
                            : 'Share on social media so friends can sign up with your link'}
                        </p>
                      </div>
                      {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                        <button
                          type="button"
                          onClick={() => void handleNativeShare()}
                          aria-label="Share referral link"
                          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-slate-900 hover:bg-slate-100"
                        >
                          <Share2 className="h-3 w-3" />
                          Share
                        </button>
                      )}
                    </div>

                    {/* Invite target selector */}
                    <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-200/70 p-1">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'user', label: 'Invite Users' },
                          { id: 'business', label: 'Invite Businesses' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            playTapSound(soundEnabled);
                            setReferralAudience(opt.id);
                          }}
                          className={`rounded-md py-1 text-[11px] font-semibold transition ${
                            referralAudience === opt.id
                              ? 'bg-white text-black shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {/* Exact Referral Link + Copy */}
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        readOnly
                        value={referralLink}
                        aria-label="Your referral link"
                        onFocus={(e) => e.currentTarget.select()}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-[11px] text-slate-800 outline-none focus:border-black"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCopyReferral()}
                        className={`inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-white transition ${
                          referralCopied ? 'bg-emerald-600' : 'bg-black hover:bg-slate-800'
                        }`}
                      >
                        {referralCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>

                    {/* Social Media Icons linking directly with the exact referral link */}
                    <div>
                      <p className="mb-2 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                        Share on Social Media
                      </p>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {socialPlatforms.map((platform) => (
                          <a
                            key={platform.id}
                            href={platform.href}
                            target={platform.id === 'email' ? undefined : '_blank'}
                            rel={platform.id === 'email' ? undefined : 'noopener noreferrer'}
                            onClick={() => playTapSound(soundEnabled)}
                            aria-label={`Invite via ${platform.name}`}
                            title={`Share referral link on ${platform.name}`}
                            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 transition hover:border-slate-300 hover:shadow-xs active:scale-95"
                          >
                            <span
                              className={`flex h-8 w-8 items-center justify-center rounded-full shadow-2xs transition ${platform.bg}`}
                            >
                              {platform.icon}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-700">
                              {platform.name}
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  playTapSound(soundEnabled);
                  void handleExit();
                }}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-red-600 text-xs font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </div>
        </main>
      ) : activeTab === 'profile' ? (
        <main className="relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
          {profileType === 'seeker' ? (
            <SeekerProfileCard
              initialProfile={resolvedSeekerProfile}
              onSaveProfile={handleSaveSeekerProfile}
              onAvatarInteracting={setSeekerAvatarActive}
              onPlaySound={() => playTapSound(soundEnabled)}
            />
          ) : (
            <BusinessProfileCard
              initialProfile={resolvedBusinessProfile}
              myGigs={businessOwnedGigs}
              onEditGig={handleOpenEditGigById}
              onDeleteGig={handleDeleteGig}
              onSaveProfile={handleSaveBusinessProfile}
              onPlaySound={() => playTapSound(soundEnabled)}
            />
          )}
        </main>
      ) : (
        <main className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-hidden p-6">
          <div className="relative flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                playTapSound(soundEnabled);
                setPopupOpen(true);
              }}
              aria-label="Choose gig trade and location"
              className="relative z-10 flex h-28 w-28 cursor-pointer flex-col items-center justify-center rounded-full bg-white shadow-md ring-1 ring-slate-200 transition duration-200 hover:scale-105 hover:shadow-lg hover:ring-2 hover:ring-black active:scale-95 focus:outline-none focus:ring-2 focus:ring-black"
            >
              <Briefcase className="h-8 w-8 text-black" />
              <span className="mt-1 font-display text-xs font-bold tracking-tight text-black">
                Explore
              </span>
            </button>
          </div>

          <p className="mt-5 text-xs font-medium text-slate-600">
            Tap the bubble to pick a gig trade &amp; location
          </p>
        </main>
      )}

      {/* Notification messages are shown exclusively inside the Notification Bell (Alerts) feature */}

      {/* Centered Create Gig icon shown ONLY in GiGs icon feature */}
      {activeTab === 'gigs' && (
        <div className="pointer-events-none relative z-[45] flex shrink-0 justify-center">
          <button
            type="button"
            onClick={() => {
              playTapSound(soundEnabled);
              setCreateGigOpen(true);
            }}
            aria-label="Create a gig post"
            title="Create a gig post"
            className="pointer-events-auto -mb-3 flex h-12 w-12 items-center justify-center rounded-full border-4 border-slate-100 bg-black text-white shadow-lg transition hover:scale-105 hover:bg-slate-800 active:scale-95 focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-2"
          >
            <Plus className="h-5 w-5 stroke-[2.5]" />
          </button>
        </div>
      )}

      {/* Bottom Menu Bar with Chat, Notifications, GiGs (middle), Settings, and Profile icons (hidden when capturing selfie, uploading photo, or choosing avatar) */}
      {!isAvatarInteracting && (
        <nav
          aria-label="Bottom navigation"
          className="relative z-40 shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom,0px)]"
        >
          <div className="mx-auto flex h-16 max-w-md items-center justify-around px-2">
            <button
              type="button"
              onClick={() => {
                playTapSound(soundEnabled);
                if (activeTab === 'chat') {
                  setActiveTab(null);
                  setActiveChatContact(null);
                } else {
                  setActiveTab('chat');
                  setActiveChatContact(null);
                }
              }}
              aria-label="Chat"
              aria-pressed={activeTab === 'chat'}
              className={`flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl transition ${
                activeTab === 'chat' ? 'bg-slate-100 font-bold' : ''
              }`}
            >
              <MessageSquare className="h-5 w-5 text-black" />
              <span className="text-[10px] leading-none text-black">Chat</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound(soundEnabled);
                setActiveTab((prev) => (prev === 'notifications' ? null : 'notifications'));
              }}
              aria-label="Notifications"
              aria-pressed={activeTab === 'notifications'}
              className={`relative flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl transition ${
                activeTab === 'notifications' ? 'bg-slate-100 font-bold' : ''
              }`}
            >
              <div className="relative">
                <Bell className="h-5 w-5 text-black" />
                {(() => {
                  const visibleBellCount =
                    appNotifications.length +
                    (profileType === 'business'
                      ? businessCandidateRequests.filter((r) => !clearedNotificationIds.includes(r.id)).length
                      : myApplicationRows.filter((r) => !clearedNotificationIds.includes(r.id)).length) +
                    (waitingApp ? 1 : 0);
                  if (visibleBellCount <= 0) return null;
                  return (
                    <span className="absolute -top-1.5 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white shadow-xs">
                      {visibleBellCount}
                    </span>
                  );
                })()}
              </div>
              <span className="text-[10px] leading-none text-black">Alerts</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound(soundEnabled);
                if (activeTab === 'gigs' && mapOpen) {
                  setMapOpen(false);
                  setGigsOpen(false);
                  setGigsMinimized(false);
                  setActiveTab(null);
                  return;
                }
                if (!selectedLocation) {
                  const defaultLoc = { lat: 51.5074, lng: -0.1278, label: 'Central London', countryCode: 'GB' };
                  setSelectedLocation(defaultLoc);
                  saveLockedLocation(defaultLoc);
                }
                setActiveTab('gigs');
                setMapOpen(true);
                setGigsOpen(false);
                setGigsMinimized(false);
              }}
              aria-label="GiGs"
              aria-pressed={activeTab === 'gigs' && mapOpen}
              className={`flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl transition ${
                activeTab === 'gigs' ? 'bg-slate-100 font-bold' : ''
              }`}
            >
              <Zap className="h-5 w-5 text-black" />
              <span className="text-[10px] leading-none text-black">GiGs</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound(soundEnabled);
                setActiveTab((prev) => (prev === 'settings' ? null : 'settings'));
              }}
              aria-label="Settings"
              aria-pressed={activeTab === 'settings'}
              className={`flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl transition ${
                activeTab === 'settings' ? 'bg-slate-100 font-bold' : ''
              }`}
            >
              <Settings className="h-5 w-5 text-black" />
              <span className="text-[10px] leading-none text-black">Settings</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTapSound(soundEnabled);
                setActiveTab((prev) => (prev === 'profile' ? null : 'profile'));
              }}
              aria-label="Profile"
              aria-pressed={activeTab === 'profile'}
              className={`flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-1 rounded-xl transition ${
                activeTab === 'profile' ? 'bg-slate-100 font-bold' : ''
              }`}
            >
              <User className="h-5 w-5 text-black" />
              <span className="text-[10px] leading-none text-black">Profile</span>
            </button>
          </div>
        </nav>
      )}




      {popupOpen && (
        <GigTradeLocationPopup
          initialTrade={selectedTrade}
          initialLocation={selectedLocation}
          lockedLocation={selectedLocation}
          radiusMiles={maxRadiusMiles}
          onChangeRadiusMiles={handleChangeRadiusMiles}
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
            setActiveTab('gigs');
            setMapOpen(true);
            setGigsOpen(true);
            setGigsMinimized(false);
          }}
          onClose={() => setPopupOpen(false)}
        />
      )}

      {isEntered && selectedLocation && (
        <UserAvatarOsmMap
          trade={selectedTrade}
          initialLocation={selectedLocation}
          userName={currentUserProfile.name}
          userPhotoURL={currentUserProfile.photoURL}
          currentUserId={currentApplicantId}
          canManageGigs={profileType === 'business'}
          isMinimized={activeTab !== 'gigs' || !mapOpen}
          hideBottomPill={(gigsOpen && !gigsMinimized) || Boolean(navigationTarget)}
          bottomPillOffset={gigsOpen && gigsMinimized}
          focusTarget={focusTarget}
          navigationTarget={navigationTarget}
          casualGigs={casualGigsList}
          otherUsers={otherUsersOnMap}
          radiusMiles={maxRadiusMiles}
          onChangeRadiusMiles={handleChangeRadiusMiles}
          onExactLocationDetected={handleExactLocationDetected}
          onSelectGig={(gig) => {
            const rawRow = serviceRows.find((r) => r.id === gig.id);
            const rawData = rawRow?.data || {};
            setFullScreenGig({
              id: gig.id,
              ownerId: gig.ownerId || '',
              ownerName: gig.ownerName,
              ownerPhotoURL: gig.ownerPhotoURL,
              title: gig.title,
              description:
                gig.description ||
                (typeof rawData.description === 'string' ? rawData.description : '') ||
                '',
              category: gig.category,
              rawPrice: gig.rawPrice,
              priceLabel: gig.priceLabel || '',
              locationLabel: gig.locationLabel || '',
              lat: gig.lat,
              lng: gig.lng,
              createdAt: typeof rawData.createdAt === 'string' ? rawData.createdAt : undefined,
            });
          }}
          onEditGig={(gig) => handleOpenEditGigById(gig.id)}
          onDeleteGig={handleDeleteGig}
          onStopNavigation={() => setNavigationTarget(null)}
          onChangeTrade={() => {
            setMapOpen(false);
            setGigsOpen(false);
            setGigsMinimized(false);
            setPopupOpen(true);
          }}
        />
      )}

      {activeTab === 'gigs' && gigsOpen && selectedLocation && (
        <NearbyGigsSheet
          currency={userCurrency}
          trade={selectedTrade}
          userLocation={selectedLocation}
          radiusMiles={maxRadiusMiles}
          onChangeRadiusMiles={handleChangeRadiusMiles}
          serviceRows={serviceRows}
          userRows={userRows}
          geocodedCoords={geocodedGigCoords}
          currentUserId={currentApplicantId}
          canManageGigs={profileType === 'business'}
          appliedServiceIds={appliedServiceIds}
          rejectedServiceIds={rejectedServiceIds}
          onApply={handleApplyToGig}
          onUnapply={handleUnapplyFromGig}
          onViewGigDetails={(gig) => setFullScreenGig(gig)}
          onViewBusinessProfile={(ownerId, ownerName, ownerPhotoURL) => {
            const row = userRows.find((r) => r.id === ownerId);
            const bp = (ownerId === currentApplicantId && profileType === 'business'
              ? resolvedBusinessProfile
              : row?.data?.businessProfile || null) as Partial<BusinessProfileData> | null;
            setViewingBusinessProfile({
              ownerId,
              ownerName,
              ownerPhotoURL,
              fallbackEmail: typeof row?.data?.email === 'string' ? row.data.email : undefined,
              businessProfile: bp,
            });
          }}
          onEditGig={(gig) => handleOpenEditGigById(gig.id)}
          onDeleteGig={handleDeleteGig}
          isOpen={!gigsMinimized}
          onToggleOpen={(open) => setGigsMinimized(!open)}
          onPlaySound={() => playTapSound(soundEnabled)}
          onFocusLocation={(loc) => {
            setActiveTab('gigs');
            setMapOpen(true);
            setGigsMinimized(true);
            setFocusTarget({ ...loc, nonce: Date.now() });
          }}
        />
      )}

      {fullScreenGig && (() => {
        const liveRow = serviceRows.find((r) => r.id === fullScreenGig.id);
        const liveData = liveRow?.data;
        const liveCoords = liveData
          ? extractGigCoords(liveData) || geocodedGigCoords[fullScreenGig.id]
          : null;
        const liveRawPrice = liveData
          ? liveData.price ?? liveData.rate ?? liveData.pay ?? liveData.amount ?? liveData.budget
          : undefined;
        const resolvedGig: NearbyGigItem = liveData
          ? {
              ...fullScreenGig,
              title:
                (typeof liveData.title === 'string' && liveData.title.trim()) ||
                (typeof liveData.serviceName === 'string' && liveData.serviceName.trim()) ||
                fullScreenGig.title,
              description:
                (typeof liveData.description === 'string' && liveData.description.trim()) ||
                (typeof liveData.details === 'string' && liveData.details.trim()) ||
                '',
              category:
                (typeof liveData.category === 'string' && liveData.category.trim()) ||
                (typeof liveData.trade === 'string' && liveData.trade.trim()) ||
                fullScreenGig.category,
              priceLabel: formatGigPrice(liveRawPrice, userCurrency) || fullScreenGig.priceLabel,
              locationLabel:
                (typeof liveData.locationLabel === 'string' && liveData.locationLabel.trim()) ||
                (typeof liveData.locationName === 'string' && liveData.locationName.trim()) ||
                fullScreenGig.locationLabel,
              lat: liveCoords?.lat ?? fullScreenGig.lat,
              lng: liveCoords?.lng ?? fullScreenGig.lng,
              createdAt:
                typeof liveData.createdAt === 'string'
                  ? liveData.createdAt
                  : fullScreenGig.createdAt,
            }
          : fullScreenGig;

        const baseOwnerData = resolvedGig.ownerId
          ? userRows.find((r) => r.id === resolvedGig.ownerId)?.data
          : undefined;
        const ownerData =
          resolvedGig.ownerId && resolvedGig.ownerId === currentApplicantId
            ? {
                ...(baseOwnerData || {}),
                ...(profileType === 'business'
                  ? { businessProfile: resolvedBusinessProfile }
                  : { seekerProfile: resolvedSeekerProfile }),
              }
            : baseOwnerData;

        return (
          <GigDetailFullScreen
            gig={resolvedGig}
            ownerData={ownerData}
            isApplied={appliedServiceIds.has(resolvedGig.id)}
            isRejected={rejectedServiceIds.has(resolvedGig.id)}
            canManage={
              Boolean(
                profileType === 'business' &&
                  currentApplicantId &&
                  resolvedGig.ownerId === currentApplicantId
              )
            }
            onClose={() => setFullScreenGig(null)}
            onPlaySound={() => playTapSound(soundEnabled)}
            onViewBusinessProfile={
              resolvedGig.ownerId
                ? () => {
                    setViewingBusinessProfile({
                      ownerId: resolvedGig.ownerId,
                      ownerName: resolvedGig.ownerName,
                      ownerPhotoURL: resolvedGig.ownerPhotoURL,
                      fallbackEmail:
                        typeof ownerData?.email === 'string' ? ownerData.email : undefined,
                      businessProfile:
                        (ownerData?.businessProfile as Partial<BusinessProfileData> | undefined) ||
                        null,
                    });
                  }
                : undefined
            }
            onApply={async (g, note) => {
              await handleApplyToGig(g, note);
              setFullScreenGig(null);
            }}
            onUnapply={async (g) => {
              await handleUnapplyFromGig(g);
            }}
            onEdit={(g) => handleOpenEditGigById(g.id)}
            onDelete={async (gid) => {
              await handleDeleteGig(gid);
              setFullScreenGig(null);
            }}
            onViewOnMap={async (g) => {
              const label = g.locationLabel ? `${g.title} · ${g.locationLabel}` : g.title;
              let lat = g.lat;
              let lng = g.lng;
              if (
                (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) &&
                g.locationLabel.trim()
              ) {
                try {
                  const res = await fetch(
                    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(
                      g.locationLabel.trim()
                    )}`,
                    { headers: { Accept: 'application/json' } }
                  );
                  if (res.ok) {
                    const items = await res.json();
                    if (Array.isArray(items) && items[0]) {
                      const pLat = Number(items[0].lat);
                      const pLng = Number(items[0].lon);
                      if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
                        lat = pLat;
                        lng = pLng;
                      }
                    }
                  }
                } catch {}
              }
              const targetLat =
                typeof lat === 'number' && Number.isFinite(lat) && (lat !== 0 || lng !== 0)
                  ? lat
                  : selectedLocation?.lat || 51.5074;
              const targetLng =
                typeof lng === 'number' && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
                  ? lng
                  : selectedLocation?.lng || -0.1278;

              setFullScreenGig(null);
              setActiveTab('gigs');
              setMapOpen(true);
              setGigsMinimized(true);
              setFocusTarget({ lat: targetLat, lng: targetLng, label, nonce: Date.now() });
            }}
          />
        );
      })()}

      {/* Startup pop-up after 5s name display: choose Seeker or Business profile */}
      {profileTypePromptOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choose profile type"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-[340px] rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="mb-4 text-center">
              <h2 className="font-display text-base font-bold text-slate-900">
                Welcome to Casually
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Choose the type of profile you want to create
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleSelectProfileType('seeker')}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-black hover:bg-white active:scale-[0.99]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black text-white">
                  <Search className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">Create seeker profile</p>
                  <p className="text-[11px] text-slate-500">Find and apply for casual gigs near you</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectProfileType('business')}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-left transition hover:border-black hover:bg-white active:scale-[0.99]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                  <Building2 className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">Create business profile</p>
                  <p className="text-[11px] text-slate-500">Post gigs &amp; customize your backcover</p>
                </div>
              </button>
            </div>
          </div>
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
      {editingGig && (
        <CreateGigModal
          currency={userCurrency}
          defaultTrade={selectedTrade}
          defaultLocation={selectedLocation}
          initialGig={editingGig}
          onCreate={(payload) => handleUpdateGig(editingGig.id, payload)}
          onClose={() => setEditingGig(null)}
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

      {incomingOpen && profileType === 'business' && (
        <CandidateListFullScreen
          requests={businessCandidateRequests}
          currentUserId={currentApplicantId}
          filterTab={candidateListTab}
          onChangeFilterTab={setCandidateListTab}
          updatingRequestId={updatingRequestId}
          initialSelectedId={selectedCandidateIdForOpen}
          onConsumeInitialSelected={() => setSelectedCandidateIdForOpen(null)}
          getProfileDetails={getRequestProfileDetails}
          onViewProfile={(details) => setViewingRequestProfile(details)}
          onVideoCall={handleStartVideoCall}
          onRespond={handleRespondToIncoming}
          onEditSchedule={(reqId) => setHireScheduleModalReqId(reqId)}
          onSendChatMessage={handleSendCandidateChatMessage}
          onClose={() => {
            setSelectedCandidateIdForOpen(null);
            setIncomingOpen(false);
          }}
          onPlaySound={() => playTapSound(soundEnabled)}
        />
      )}

      {/* Automatic Pop-Up Message for Business When Users Apply to Gig Posts */}
      {pendingPopupRequests.length > 0 &&
        !incomingOpen &&
        !activeCallSession &&
        !profileTypePromptOpen &&
        (() => {
          const req = pendingPopupRequests[0];
          const busyReq = updatingRequestId === req.id;
          const profileDetails = getRequestProfileDetails(req);
          const dismissPopup = () => {
            playTapSound(soundEnabled);
            setDismissedPopupRequestIds((prev) =>
              prev.includes(req.id) ? prev : [...prev, req.id]
            );
          };
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="New gig application"
              className="fixed inset-0 z-[68] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
              onClick={dismissPopup}
            >
              <div
                className="w-full max-w-[380px] overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
                      <Bell className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <h2 className="font-display text-sm font-bold text-slate-900">
                        New Gig Application
                      </h2>
                      {pendingPopupRequests.length > 1 && (
                        <p className="text-[10px] font-semibold text-emerald-700">
                          1 of {pendingPopupRequests.length} new requests
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={dismissPopup}
                    aria-label="Close application popup"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-700 shadow-xs hover:bg-slate-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-3 p-4">
                  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-3">
                    {profileDetails.clientPhotoURL ? (
                      <img
                        src={profileDetails.clientPhotoURL}
                        alt={profileDetails.clientName}
                        className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover shadow-sm"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black text-sm font-bold text-white shadow-sm">
                        {profileDetails.clientName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {profileDetails.clientName}
                      </p>
                      <p className="truncate text-xs text-slate-600">
                        Applied for <strong>{profileDetails.serviceTitle}</strong>
                      </p>
                      {profileDetails.trade && (
                        <span className="mt-1 inline-block rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 border border-slate-200">
                          {profileDetails.trade}
                        </span>
                      )}
                    </div>
                  </div>

                  {profileDetails.note && (
                    <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs text-slate-700 italic">
                      &ldquo;{profileDetails.note}&rdquo;
                    </div>
                  )}

                  {/* Primary View / Approve / Reject Buttons */}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound(soundEnabled);
                        setViewingRequestProfile(profileDetails);
                      }}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold text-slate-800 shadow-xs transition hover:bg-slate-50"
                    >
                      <User className="h-3.5 w-3.5" />
                      View
                    </button>

                    <button
                      type="button"
                      disabled={busyReq}
                      onClick={async () => {
                        setDismissedPopupRequestIds((prev) =>
                          prev.includes(req.id) ? prev : [...prev, req.id]
                        );
                        await handleRespondToIncoming(req.id, 'accepted');
                      }}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {busyReq ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Approve
                    </button>

                    <button
                      type="button"
                      disabled={busyReq}
                      onClick={async () => {
                        setDismissedPopupRequestIds((prev) =>
                          prev.includes(req.id) ? prev : [...prev, req.id]
                        );
                        await handleRespondToIncoming(req.id, 'declined');
                      }}
                      className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>

                  {/* Secondary Pre-Hire Shortlist & Video Call Shortcuts */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyReq}
                      onClick={async () => {
                        setDismissedPopupRequestIds((prev) =>
                          prev.includes(req.id) ? prev : [...prev, req.id]
                        );
                        await handleRespondToIncoming(req.id, 'shortlisted');
                      }}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2 text-[11px] font-bold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                      Add to List
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDismissedPopupRequestIds((prev) =>
                          prev.includes(req.id) ? prev : [...prev, req.id]
                        );
                        handleStartVideoCall(profileDetails);
                      }}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-blue-600 px-2 text-[11px] font-bold text-white shadow-xs transition hover:bg-blue-700"
                    >
                      <Video className="h-3.5 w-3.5" />
                      Video Call
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {viewingRequestProfile && (
        <RequestProfileDetailsModal
          details={viewingRequestProfile}
          canVideoCall={profileType === 'business'}
          isProcessing={updatingRequestId === viewingRequestProfile.requestId}
          onVideoCall={() => {
            handleStartVideoCall(viewingRequestProfile);
          }}
          onShortlist={async () => {
            setDismissedPopupRequestIds((prev) =>
              prev.includes(viewingRequestProfile.requestId)
                ? prev
                : [...prev, viewingRequestProfile.requestId]
            );
            await handleRespondToIncoming(viewingRequestProfile.requestId, 'shortlisted');
            setViewingRequestProfile((prev) => (prev ? { ...prev, status: 'shortlisted' } : null));
          }}
          onAccept={async () => {
            setDismissedPopupRequestIds((prev) =>
              prev.includes(viewingRequestProfile.requestId)
                ? prev
                : [...prev, viewingRequestProfile.requestId]
            );
            await handleRespondToIncoming(viewingRequestProfile.requestId, 'accepted');
            setViewingRequestProfile((prev) => (prev ? { ...prev, status: 'accepted' } : null));
          }}
          onHire={async () => {
            setDismissedPopupRequestIds((prev) =>
              prev.includes(viewingRequestProfile.requestId)
                ? prev
                : [...prev, viewingRequestProfile.requestId]
            );
            await handleRespondToIncoming(viewingRequestProfile.requestId, 'hired');
          }}
          onDecline={async () => {
            setDismissedPopupRequestIds((prev) =>
              prev.includes(viewingRequestProfile.requestId)
                ? prev
                : [...prev, viewingRequestProfile.requestId]
            );
            await handleRespondToIncoming(viewingRequestProfile.requestId, 'declined');
            setViewingRequestProfile(null);
          }}
          onClose={() => setViewingRequestProfile(null)}
          onPlaySound={() => playTapSound(soundEnabled)}
        />
      )}

      {/* Incoming Video Call Ringing Popup for User / Seeker */}
      {incomingVideoCall && !activeCallSession && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Incoming video call"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-[340px] rounded-3xl border border-slate-700 bg-slate-900 p-6 text-center text-white shadow-2xl">
            <div className="mx-auto flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-emerald-500 bg-slate-800 shadow-lg ring-4 ring-emerald-500/30 animate-pulse">
              {incomingVideoCall.callerPhotoURL ? (
                <img
                  src={incomingVideoCall.callerPhotoURL}
                  alt={incomingVideoCall.callerName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <PhoneIncoming className="h-8 w-8 text-emerald-400" />
              )}
            </div>
            <p className="mt-4 text-[11px] font-bold tracking-wider text-emerald-400 uppercase">
              Incoming Video Call
            </p>
            <h3 className="mt-1 font-display text-lg font-bold text-white">
              {incomingVideoCall.callerName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {incomingVideoCall.gigTitle}
            </p>

            <div className="mt-6 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => void handleDeclineIncomingCall()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-red-600 px-4 py-3 text-xs font-bold text-white shadow-md transition hover:bg-red-700 active:scale-95"
              >
                <PhoneOff className="h-4 w-4" />
                Decline
              </button>
              <button
                type="button"
                onClick={handleAnswerIncomingCall}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-md transition hover:bg-emerald-500 active:scale-95"
              >
                <Video className="h-4 w-4" />
                Answer
              </button>
            </div>
          </div>
        </div>
      )}

      {activeCallSession && (() => {
        const currentRow = applicationRows.find((r) => r.id === activeCallSession.requestId);
        const currentReqStatus = String(currentRow?.data?.status || 'pending').toLowerCase();
        return (
          <VideoInterviewModal
            requestId={activeCallSession.requestId}
            callId={activeCallSession.callId}
            role={activeCallSession.role}
            localUser={{
              id: currentApplicantId,
              name: currentUserProfile.name,
              photoURL: currentUserProfile.photoURL,
            }}
            remoteUser={activeCallSession.remoteUser}
            gigTitle={activeCallSession.gigTitle}
            initialActiveCall={
              activeCallSession.initialActiveCall ||
              (currentRow?.data?.activeCall as ActiveCallSignal | undefined) ||
              null
            }
            requestStatus={currentReqStatus}
            onEndCall={() => {
              setDismissedCallIds((prev) => [...prev, activeCallSession.callId]);
              setActiveCallSession(null);
            }}
            onShortlist={
              activeCallSession.role === 'caller'
                ? () => {
                    void handleRespondToIncoming(activeCallSession.requestId, 'shortlisted');
                  }
                : undefined
            }
            onAccept={
              activeCallSession.role === 'caller'
                ? () => {
                    void handleRespondToIncoming(activeCallSession.requestId, 'accepted');
                  }
                : undefined
            }
            onHire={
              activeCallSession.role === 'caller'
                ? () => {
                    void handleRespondToIncoming(activeCallSession.requestId, 'hired');
                  }
                : undefined
            }
            onPlaySound={() => playTapSound(soundEnabled)}
          />
        );
      })()}

      {hireScheduleModalReqId &&
        (() => {
          const req = applicationRows.find((r) => r.id === hireScheduleModalReqId);
          if (!req) return null;
          const d = req.data || {};
          const statusLower = String(d.status || '').toLowerCase();
          return (
            <HireScheduleModal
              candidateName={d.clientName || 'Candidate'}
              gigTitle={d.serviceTitle || 'Casual Gig'}
              businessAddress={
                (resolvedBusinessProfile.address && resolvedBusinessProfile.address.trim()) ||
                (typeof d.destLabel === 'string' ? d.destLabel : '') ||
                selectedLocation?.label ||
                ''
              }
              initialStartDate={typeof d.startDate === 'string' ? d.startDate : undefined}
              initialStartTime={typeof d.startTime === 'string' ? d.startTime : undefined}
              isAlreadyHired={statusLower === 'hired'}
              isSubmitting={updatingRequestId === req.id}
              onConfirm={(schedule) => handleConfirmHireWithSchedule(req.id, schedule)}
              onClose={() => setHireScheduleModalReqId(null)}
            />
          );
        })()}

      {viewingBusinessProfile && (
        <BusinessProfileViewModal
          ownerName={viewingBusinessProfile.ownerName}
          ownerPhotoURL={viewingBusinessProfile.ownerPhotoURL}
          businessProfile={viewingBusinessProfile.businessProfile}
          fallbackEmail={viewingBusinessProfile.fallbackEmail}
          onClose={() => setViewingBusinessProfile(null)}
          onPlaySound={() => playTapSound(soundEnabled)}
        />
      )}
    </div>
  );
}
