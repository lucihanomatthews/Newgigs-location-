/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Crosshair, Plus, Minus, Globe, Loader2, Users, Map, User as UserIcon, Wrench, Hammer, Settings, Compass, MapPin, Scissors, Ruler, PlusCircle, CheckCircle2, Phone, Briefcase, Star, X, Sparkles, Mail, Edit3, ShieldCheck, Navigation, ExternalLink, Eye, Camera, Upload, Lock, LogOut, Volume2, VolumeX, Car, Trophy, Clock, AlertCircle, ThumbsUp, Check, Award, Power, Trash2 } from 'lucide-react';

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, getDocs, query, where, collection, addDoc, onSnapshot, getDocFromServer, updateDoc, deleteDoc } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

interface ServiceItem {
  id: string;
  trade: string;
  name: string;
  description?: string;
  location: string;
  contact: string;
  lat: number;
  lng: number;
  isOnline?: boolean;
  manuallyOffline?: boolean;
  rating: string;
  ratingCount?: number;
  ratingTotal?: number;
  completedGigs?: number;
  lastRating?: number;
  lastReview?: string;
  providerLogo?: string;
  userId?: string;
}

interface HireRequest {
  id: string;
  serviceId: string;
  serviceName: string;
  serviceTrade?: string;
  serviceProviderId: string;
  serviceProviderLogo?: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientSelfieUrl?: string;
  clientLat: number;
  clientLng: number;
  destination: string;
  serviceLat: number;
  serviceLng: number;
  status: 'pending' | 'accepted' | 'declined' | 'in_progress' | 'completed' | 'cancelled';
  cancelReason?: string;
  cancelledBy?: 'user' | 'service';
  cancelNotified?: boolean;
  serviceNotified?: boolean;
  rating?: number;
  ratingComment?: string;
  createdAt: string;
  updatedAt: string;
}

const CLIENT_CANCEL_SUGGESTIONS = [
  'Found alternative assistance',
  'Emergency / Plans changed',
  'Service taking too long to arrive',
  'Accidentally requested service',
  'Incorrect location or address provided'
];

const SERVICE_CANCEL_SUGGESTIONS = [
  'Vehicle breakdown / Severe traffic',
  'Tools or equipment unavailable',
  'Emergency callout conflict',
  'Cannot reach client destination',
  'Severe weather / Safety concerns'
];

interface UserProfile {
  email: string;
  name: string;
  surname: string;
  location: string;
  contact: string;
  selfieUrl: string | null;
  idDocumentUploaded: boolean;
  isVerified: boolean;
  isLocked: boolean;
}

const WORK_TRADES = [
  'Appliance Repair',
  'Auto Mechanic',
  'Babysitting',
  'Bartender',
  'Carpentry',
  'Catering',
  'Chef',
  'Cleaning',
  'Construction',
  'Delivery',
  'DJ & Music',
  'Dog Walking',
  'Driving',
  'Electrical',
  'Event Setup',
  'Gardening',
  'General Laborer',
  'Hair & Beauty',
  'Handyman',
  'House Sitting',
  'HVAC Repair',
  'IT Support',
  'Landscaping',
  'Laundry & Ironing',
  'Locksmith',
  'Massage Therapy',
  'Movers',
  'Nanny',
  'Painting',
  'Personal Trainer',
  'Pest Control',
  'Pet Grooming',
  'Photography',
  'Plumbing',
  'Pool Cleaning',
  'Roofing',
  'Security',
  'Snow Removal',
  'Tailoring',
  'Tutor',
  'Watering',
  'Welding',
  'Window Washing'
];

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const serviceMarkersRef = useRef<{ [key: string]: L.Marker }>({});

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeTab, setActiveTab] = useState<'seekers' | 'gigs' | 'profile'>('gigs');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  
  const [seekersQuery, setSeekersQuery] = useState('');
  const [isSearchingSeekers, setIsSearchingSeekers] = useState(false);
  
  const [services, setServices] = useState<ServiceItem[]>([]);

  // User Session & Verification Profile State
  const [userProfile, setUserProfile] = useState<UserProfile>({
    email: '',
    name: '',
    surname: '',
    location: '',
    contact: '',
    selfieUrl: null,
    idDocumentUploaded: false,
    isVerified: false,
    isLocked: false
  });

  // Auth / Verification flow steps: 'signin' | 'verify_selfie' | 'verify_id' | 'verified_profile'
  const [authStep, setAuthStep] = useState<'signin' | 'verify_selfie' | 'verify_id' | 'verified_profile'>('signin');
  const [currentUid, setCurrentUid] = useState<string | null>(null);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [tempSelfie, setTempSelfie] = useState<string | null>(null);
  const [idFileName, setIdFileName] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('osm_locator_sound_enabled');
    return saved !== null ? saved === 'true' : true;
  });

  const playClickSound = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(750, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1150, ctx.currentTime + 0.05);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } catch {
      // Audio autoplay restrictions fallback
    }
  };

  const soundEnabledRef = useRef<boolean>(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  }, []);

  const speakLadyVoice = (phrase: string) => {
    if (!soundEnabledRef.current) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(phrase);
      const voices = window.speechSynthesis.getVoices();
      const femaleVoice = voices.find((v) =>
        /female|samantha|victoria|karen|moira|tessa|serena|zira|hazel|susan|aria|jenny|ava|allison|google uk english female|google us english/i.test(v.name)
      ) || voices.find((v) => v.lang.startsWith('en'));

      if (femaleVoice) {
        utterance.voice = femaleVoice;
      }
      utterance.lang = 'en-US';
      utterance.pitch = 1.18;
      utterance.rate = 0.98;
      utterance.volume = 1;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech synthesis unsupported or blocked
    }
  };

  const handleToggleSound = () => {
    const nextVal = !soundEnabled;
    setSoundEnabled(nextVal);
    localStorage.setItem('osm_locator_sound_enabled', String(nextVal));
    if (nextVal) {
      setTimeout(() => {
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.setValueAtTime(950, ctx.currentTime);
            gain.gain.setValueAtTime(0.12, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.08);
          }
        } catch {}
      }, 20);
    }
  };

  const [profileForm, setProfileForm] = useState<UserProfile>(userProfile);
  const [profileLocationSuggestions, setProfileLocationSuggestions] = useState<any[]>([]);
  const [isAutoDetecting, setIsAutoDetecting] = useState(false);

  // Selected Service for viewing profile
  const [selectedServiceProfile, setSelectedServiceProfile] = useState<ServiceItem | null>(null);

  const [isSatellite, setIsSatellite] = useState(true); // Start with satellite view by default
  const [userLatLng, setUserLatLng] = useState<[number, number] | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // Create / Edit / Delete Service Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [serviceToDelete, setServiceToDelete] = useState<ServiceItem | null>(null);
  const [isDeletingService, setIsDeletingService] = useState(false);
  const [trade, setTrade] = useState('Construction');
  const [providerName, setProviderName] = useState('');
  const [serviceDescription, setServiceDescription] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<any[]>([]);
  const [contactInfo, setContactInfo] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Success Congratulatory Pop-up State
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('Your action was successful!');

  // Hire Request & Live Navigation State
  const [activeHireRequest, setActiveHireRequest] = useState<HireRequest | null>(null);
  const [incomingHireRequest, setIncomingHireRequest] = useState<HireRequest | null>(null);
  const [waitingForAccept, setWaitingForAccept] = useState(false);
  const [hiredService, setHiredService] = useState<ServiceItem | null>(null);

  // Navigation State
  const [navigationActive, setNavigationActive] = useState(false);
  const [remainingDistance, setRemainingDistance] = useState('2.4 km');
  const [remainingEta, setRemainingEta] = useState('5 mins');
  const [hasArrived, setHasArrived] = useState(false);
  const [serviceCurrentLoc, setServiceCurrentLoc] = useState<[number, number] | null>(null);

  // Navigation Map Refs
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const routeLineCasingRef = useRef<L.Polyline | null>(null);
  const serviceMovingMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const movementTimerRef = useRef<any>(null);
  const routeCoordsRef = useRef<[number, number][]>([]);
  const routeIndexRef = useRef<number>(0);

  // Cancellation Modal State
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [selectedCancelReason, setSelectedCancelReason] = useState(CLIENT_CANCEL_SUGGESTIONS[0]);
  const [customCancelReason, setCustomCancelReason] = useState('');
  const [cancellationAlert, setCancellationAlert] = useState<{ cancelledBy: string; reason: string } | null>(null);

  // Star Rating & GiG Completed Modal State (User only!)
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [selectedRating, setSelectedRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [ratingFeedback, setRatingFeedback] = useState('');

  // Thank User Pop-up Animation Modal State
  const [thankUserModalOpen, setThankUserModalOpen] = useState(false);
  const [thankUserData, setThankUserData] = useState<{ serviceName: string; rating: number } | null>(null);

  // Service Congratulations Pop-up Animation Modal State
  const [serviceCongratModalOpen, setServiceCongratModalOpen] = useState(false);
  const [serviceCongratData, setServiceCongratData] = useState<{ requestId?: string; rating: number; clientName: string; newRating: string; comment?: string } | null>(null);

  const defaultCenter: [number, number] = [51.505, -0.09];
  const defaultZoom = 13;

  const clearNavigationFromMap = () => {
    if (movementTimerRef.current) {
      clearInterval(movementTimerRef.current);
      movementTimerRef.current = null;
    }
    if (routePolylineRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(routePolylineRef.current); } catch {}
      routePolylineRef.current = null;
    }
    if (routeLineCasingRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(routeLineCasingRef.current); } catch {}
      routeLineCasingRef.current = null;
    }
    if (serviceMovingMarkerRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(serviceMovingMarkerRef.current); } catch {}
      serviceMovingMarkerRef.current = null;
    }
    if (destMarkerRef.current && mapInstanceRef.current) {
      try { mapInstanceRef.current.removeLayer(destMarkerRef.current); } catch {}
      destMarkerRef.current = null;
    }
  };

  const getRoadDirections = async (start: [number, number], end: [number, number]) => {
    try {
      const url = `https://router.project-osrm.org/route/v1/driving/${start[1]},${start[0]};${end[1]},${end[0]}?overview=full&geometries=geojson`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.routes && data.routes[0] && data.routes[0].geometry) {
        const coords: [number, number][] = data.routes[0].geometry.coordinates.map((pt: [number, number]) => [pt[1], pt[0]]);
        const dist = (data.routes[0].distance / 1000).toFixed(1) + ' km';
        const duration = Math.max(1, Math.round(data.routes[0].duration / 60)) + ' mins';
        return { coords, dist, duration };
      }
    } catch (err) {
      console.warn('OSRM routing fallback:', err);
    }
    // High-contrast natural road-curve fallback
    const fallbackCoords: [number, number][] = [];
    const segments = 24;
    for (let i = 0; i <= segments; i++) {
      const factor = i / segments;
      const curve = Math.sin(factor * Math.PI) * 0.0035;
      fallbackCoords.push([
        start[0] + (end[0] - start[0]) * factor + curve,
        start[1] + (end[1] - start[1]) * factor + curve
      ]);
    }
    return { coords: fallbackCoords, dist: '2.5 km', duration: '6 mins' };
  };

  const startNavigationRoute = async (request: HireRequest) => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    clearNavigationFromMap();

    let startPt: [number, number] = [Number(request.serviceLat) || defaultCenter[0], Number(request.serviceLng) || defaultCenter[1]];
    const endPt: [number, number] = [Number(request.clientLat) || defaultCenter[0], Number(request.clientLng) || defaultCenter[1]];

    // Ensure visible road route & live service movement even if service and user coordinates are very close
    if (Math.abs(startPt[0] - endPt[0]) < 0.001 && Math.abs(startPt[1] - endPt[1]) < 0.001) {
      startPt = [endPt[0] + 0.011, endPt[1] - 0.014];
    }

    const { coords, dist, duration } = await getRoadDirections(startPt, endPt);
    routeCoordsRef.current = coords;
    routeIndexRef.current = 0;
    setRemainingDistance(dist);
    setRemainingEta(duration);
    setHasArrived(false);
    setServiceCurrentLoc(coords[0]);

    // Concise lady voice announcement on navigation start
    speakLadyVoice('Start navigation');

    // Outer road glow casing
    const casing = L.polyline(coords, {
      color: '#1e3a8a',
      weight: 8,
      opacity: 0.7,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);
    routeLineCasingRef.current = casing;

    // Main road polyline
    const polyline = L.polyline(coords, {
      color: '#2563eb',
      weight: 5,
      opacity: 0.95,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);
    routePolylineRef.current = polyline;

    // Destination Pin (User Destination)
    const destIcon = L.divIcon({
      className: 'dest-pin',
      html: `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%);">
          <div style="background-color: #ef4444; color: white; padding: 4px 10px; border-radius: 9999px; font-size: 11px; font-weight: 700; box-shadow: 0 4px 10px rgba(239, 68, 68, 0.4); white-space: nowrap; margin-bottom: 2px;">
            🎯 ${request.destination || 'User Destination'}
          </div>
          <div style="width: 14px; height: 14px; background-color: #ef4444; transform: rotate(45deg); border: 2px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.2);"></div>
        </div>
      `,
      iconSize: [0, 0]
    });
    const destMarker = L.marker(endPt, { icon: destIcon }).addTo(map);
    destMarker.bindPopup(`<b>Destination</b><br/>${request.destination}<br/>Client: ${request.clientName}`);
    destMarkerRef.current = destMarker;

    // Moving Service Marker with service face selfie or logo
    const serviceAvatar = request.serviceProviderLogo
      ? `<img src="${request.serviceProviderLogo}" style="width: 100%; height: 100%; object-fit: cover;" />`
      : `<span style="font-size: 18px;">🚗</span>`;

    const serviceIcon = L.divIcon({
      className: 'service-nav-pin',
      html: `
        <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; transform: translate(-50%, -50%);">
          <div style="position: absolute; width: 50px; height: 50px; background-color: #2563eb; border-radius: 50%; opacity: 0.35; animation: ping 1.5s infinite;"></div>
          <div style="width: 40px; height: 40px; border-radius: 50%; border: 3px solid #2563eb; background-color: #ffffff; overflow: hidden; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 14px rgba(0,0,0,0.3); font-weight: bold; font-size: 13px;">
            ${serviceAvatar}
          </div>
        </div>
      `,
      iconSize: [0, 0]
    });
    const sMarker = L.marker(coords[0], { icon: serviceIcon }).addTo(map);
    sMarker.bindPopup(`<b>${request.serviceName}</b><br/>${request.serviceTrade || 'Service'} En Route`);
    serviceMovingMarkerRef.current = sMarker;

    // Fit map bounds safely to show entire road route
    try {
      const size = map.getSize();
      if (size && size.x > 50 && size.y > 50) {
        map.fitBounds(polyline.getBounds(), { padding: [90, 90] });
      }
    } catch {}

    // Step-by-step movement along road waypoints so user monitors service movement
    const totalDistNum = parseFloat(dist) || 3.0;
    const totalMinsNum = parseInt(duration) || 6;

    movementTimerRef.current = setInterval(() => {
      routeIndexRef.current += 1;
      const curIdx = routeIndexRef.current;
      if (curIdx < coords.length) {
        const pt = coords[curIdx];
        setServiceCurrentLoc(pt);
        if (serviceMovingMarkerRef.current) {
          serviceMovingMarkerRef.current.setLatLng(pt);
        }
        const remainingRatio = Math.max(0, 1 - (curIdx / coords.length));
        const remD = (totalDistNum * remainingRatio).toFixed(1);
        setRemainingDistance(remD > '0.1' ? `${remD} km` : `${Math.round(remainingRatio * 800)} m`);
        setRemainingEta(`${Math.max(1, Math.round(totalMinsNum * remainingRatio))} mins`);
      } else {
        setHasArrived(true);
        setRemainingDistance('0 m (Arrived)');
        setRemainingEta('Arrived!');
        speakLadyVoice('Arrived at destination');
        if (movementTimerRef.current) {
          clearInterval(movementTimerRef.current);
          movementTimerRef.current = null;
        }
      }
    }, 1800);
  };

  const initials = userProfile.name && userProfile.surname 
    ? `${userProfile.name[0]}${userProfile.surname[0]}`.toUpperCase() 
    : 'OM';

  const userProfileRef = useRef<UserProfile>(userProfile);
  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  const activeTabRef = useRef<'seekers' | 'gigs' | 'profile'>(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // Test Firestore connection on startup
  useEffect(() => {
    getDocFromServer(doc(db, 'test', 'connection')).catch(() => {});
  }, []);

  // Sync services from Firestore real-time collection
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'services'), (snapshot) => {
      const list: ServiceItem[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const rawLat = Number(data.lat);
        const rawLng = Number(data.lng);
        list.push({
          id: docSnap.id,
          ...data,
          lat: isFinite(rawLat) ? rawLat : defaultCenter[0],
          lng: isFinite(rawLng) ? rawLng : defaultCenter[1]
        } as ServiceItem);
      });
      setServices(list);
    }, (err) => {
      console.warn('Services sync error:', err);
    });
    return () => unsub();
  }, []);

  // Firebase Auth State Listener & Profile Synchronization
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      setCurrentUid(firebaseUser ? firebaseUser.uid : null);
      if (firebaseUser) {
        const userDocRef = doc(db, 'users', firebaseUser.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const data = userDoc.data() as UserProfile;
          setUserProfile(data);
          setProfileForm(data);
          if (data.isVerified) {
            setAuthStep('verified_profile');
          }
        } else {
          const initialProfile: UserProfile = {
            email: firebaseUser.email || '',
            name: firebaseUser.displayName?.split(' ')[0] || '',
            surname: firebaseUser.displayName?.split(' ').slice(1).join(' ') || '',
            location: '',
            contact: '',
            selfieUrl: firebaseUser.photoURL || null,
            idDocumentUploaded: false,
            isVerified: false,
            isLocked: false
          };
          setUserProfile(initialProfile);
          setProfileForm(initialProfile);
          await setDoc(userDocRef, initialProfile);
        }

        // Bring user's services back online on login unless manually turned off
        try {
          const userServicesSnap = await getDocs(
            query(collection(db, 'services'), where('userId', '==', firebaseUser.uid))
          );
          const restorePromises: Promise<void>[] = [];
          userServicesSnap.forEach((svcDoc) => {
            const svcData = svcDoc.data();
            if (!svcData.manuallyOffline && svcData.isOnline === false) {
              restorePromises.push(updateDoc(doc(db, 'services', svcDoc.id), { isOnline: true }));
            }
          });
          if (restorePromises.length > 0) {
            await Promise.all(restorePromises);
          }
        } catch (err) {
          console.warn('Error restoring service online status:', err);
        }
      }
    });
    return () => unsubAuth();
  }, []);

  // Real-time synchronization of hireRequests for active user
  useEffect(() => {
    if (!currentUid) return;
    const unsub = onSnapshot(collection(db, 'hireRequests'), (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        const data = { id: change.doc.id, ...change.doc.data() } as HireRequest;
        
        // If current user is client
        if (data.clientId === currentUid) {
          if (data.status === 'pending' && change.type === 'added') {
            const ageMs = Date.now() - new Date(data.createdAt).getTime();
            if (ageMs < 15 * 60 * 1000) {
              setActiveHireRequest(data);
              setWaitingForAccept(true);
            }
          } else if (data.status === 'accepted' || data.status === 'in_progress') {
            setWaitingForAccept(false);
            setActiveHireRequest(data);
            setNavigationActive(true);
            setActiveTab('gigs');
          } else if (data.status === 'declined' && change.type === 'modified') {
            setWaitingForAccept(false);
            setActiveHireRequest(null);
            setCancellationAlert({
              cancelledBy: 'Service Provider',
              reason: 'The service provider declined this request.'
            });
          } else if (data.status === 'cancelled' && !data.cancelNotified && (change.type === 'modified' || data.cancelledBy === 'service')) {
            setWaitingForAccept(false);
            setNavigationActive(false);
            setActiveHireRequest(null);
            clearNavigationFromMap();
            if (data.cancelledBy === 'service') {
              setCancellationAlert({
                cancelledBy: 'Service Provider',
                reason: data.cancelReason || 'No reason provided'
              });
              updateDoc(doc(db, 'hireRequests', data.id), { cancelNotified: true }).catch(() => {});
            }
          }
        }

        // If current user is the service provider
        if (data.serviceProviderId === currentUid) {
          if (data.status === 'pending') {
            setIncomingHireRequest(data);
          } else if (data.status === 'accepted' || data.status === 'in_progress') {
            setIncomingHireRequest(null);
            setActiveHireRequest(data);
            setNavigationActive(true);
            setActiveTab('gigs');
          } else if (data.status === 'completed' && !data.serviceNotified) {
            setServiceCongratData({
              requestId: data.id,
              rating: data.rating || 5,
              clientName: data.clientName || 'Client',
              newRating: `${(data.rating || 5).toFixed(1)}`,
              comment: data.ratingComment
            });
            setServiceCongratModalOpen(true);
            setNavigationActive(false);
            setActiveHireRequest(null);
            clearNavigationFromMap();
            updateDoc(doc(db, 'hireRequests', data.id), { serviceNotified: true }).catch(() => {});
          } else if (data.status === 'cancelled' && !data.cancelNotified && (change.type === 'modified' || data.cancelledBy === 'user')) {
            setNavigationActive(false);
            setActiveHireRequest(null);
            setIncomingHireRequest(null);
            clearNavigationFromMap();
            if (data.cancelledBy === 'user') {
              setCancellationAlert({
                cancelledBy: 'User (Client)',
                reason: data.cancelReason || 'No reason provided'
              });
              updateDoc(doc(db, 'hireRequests', data.id), { cancelNotified: true }).catch(() => {});
            }
          }
        }
      });
    }, (err) => {
      console.warn('Hire requests sync error:', err);
    });
    return () => unsub();
  }, [currentUid]);

  // Trigger navigation route plotting when GiGs tab is active
  useEffect(() => {
    if (activeTab === 'gigs' && navigationActive && activeHireRequest) {
      const timer = setTimeout(() => {
        if (!routePolylineRef.current) {
          startNavigationRoute(activeHireRequest);
        }
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [activeTab, navigationActive, activeHireRequest]);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraActive(true);
      }
    } catch (err) {
      console.warn('Camera error:', err);
    }
  };

  useEffect(() => {
    if (authStep === 'verify_selfie' && !tempSelfie) {
      startCamera();
    }
  }, [authStep]);

  const handleGoogleSignIn = async () => {
    try {
      const provider = new GoogleAuthProvider();
      // Prompt user to select an account so they can sign in with different Google accounts
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      // Check if user already exists and is verified
      const userDocRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userDocRef);
      if (userDoc.exists()) {
        const data = userDoc.data() as UserProfile;
        if (data.isVerified) {
          // Remember verified user: do not let user register again, direct straight to verified profile!
          setUserProfile(data);
          setProfileForm(data);
          setAuthStep('verified_profile');
          setSuccessMessage(`Welcome back, ${data.name || 'User'}! You are signed in.`);
          setSuccessModalOpen(true);
          setActiveTab('gigs');
          return;
        }
      }

      // If new or not yet verified, prepare profile and direct to selfie verification
      setUserProfile(prev => ({
        ...prev,
        email: user.email || '',
        name: user.displayName?.split(' ')[0] || prev.name || 'Google',
        surname: user.displayName?.split(' ').slice(1).join(' ') || prev.surname || 'User',
        selfieUrl: user.photoURL || prev.selfieUrl
      }));
      setAuthStep('verify_selfie');
    } catch (err: any) {
      console.warn('Google Sign-In popup error:', err);
      if (err.code !== 'auth/popup-closed-by-user') {
        alert(err.message || 'Google Sign-In failed.');
      }
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput || !passwordInput) return;

    if (authMode === 'register') {
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, emailInput, passwordInput);
        const newProfile: UserProfile = {
          email: userCredential.user.email || emailInput,
          name: '',
          surname: '',
          location: '',
          contact: '',
          selfieUrl: null,
          idDocumentUploaded: false,
          isVerified: false,
          isLocked: false
        };
        setUserProfile(newProfile);
        setProfileForm(newProfile);
        setAuthStep('verify_selfie');
      } catch (err: any) {
        if (err.code === 'auth/email-already-in-use') {
          // Prevent registering again and direct user to sign in instead
          setAuthMode('signin');
          alert('This account is already registered. Please sign in with your password instead.');
          return;
        }
        alert(err.message || 'Registration failed.');
      }
    } else {
      // Sign-in mode
      try {
        const userCredential = await signInWithEmailAndPassword(auth, emailInput, passwordInput);
        const userDocRef = doc(db, 'users', userCredential.user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const data = userDoc.data() as UserProfile;
          setUserProfile(data);
          setProfileForm(data);
          if (data.isVerified) {
            setAuthStep('verified_profile');
            setSuccessMessage(`Welcome back, ${data.name || 'User'}!`);
            setSuccessModalOpen(true);
            setActiveTab('gigs');
            return;
          }
        }
        // If not yet verified, direct to verification
        setAuthStep('verify_selfie');
      } catch (err: any) {
        if (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential') {
          alert('Account not found or invalid password. If you are a new user, please switch to Register.');
        } else {
          alert(err.message || 'Failed to sign in.');
        }
      }
    }
  };

  const captureSelfie = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 320;
      canvas.height = video.videoHeight || 240;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        setTempSelfie(dataUrl);
        const tracks = (video.srcObject as MediaStream)?.getTracks();
        tracks?.forEach(t => t.stop());
        setCameraActive(false);
      }
    }
  };

  const handleSelfieSubmit = async () => {
    if (!tempSelfie) return;
    const updated = { ...userProfile, selfieUrl: tempSelfie };
    setUserProfile(updated);
    if (auth.currentUser) {
      await setDoc(doc(db, 'users', auth.currentUser.uid), updated, { merge: true });
    }
    setAuthStep('verify_id');
  };

  const handleIdUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setIdFileName(e.target.files[0].name);
      const updated = { ...userProfile, idDocumentUploaded: true };
      setUserProfile(updated);
      if (auth.currentUser) {
        await setDoc(doc(db, 'users', auth.currentUser.uid), updated, { merge: true });
      }
    }
  };

  const handleFinalVerificationSubmit = async () => {
    const updated = { ...userProfile, isVerified: true };
    setUserProfile(updated);
    if (auth.currentUser) {
      await setDoc(doc(db, 'users', auth.currentUser.uid), updated, { merge: true });
    }
    setAuthStep('verified_profile');
    setProfileForm(updated);
    setSuccessMessage('Verification complete! Congratulations on setting up your verified profile.');
    setSuccessModalOpen(true);
  };

  // Initialize Map when GiGs tab is active
  useEffect(() => {
    if (activeTab !== 'gigs') return;

    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      const initialCenter = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])
        ? userLatLng
        : defaultCenter;

      if (!mapInstanceRef.current) {
        const map = L.map(mapContainerRef.current, {
          zoomControl: false,
          attributionControl: false,
        }).setView(initialCenter, defaultZoom);

        const tileUrl = isSatellite
          ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
          : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

        const tileLayer = L.tileLayer(tileUrl, {
          maxZoom: 19,
          subdomains: ['a', 'b', 'c'],
        }).addTo(map);

        tileLayerRef.current = tileLayer;
        mapInstanceRef.current = map;
      } else {
        mapInstanceRef.current.invalidateSize();
        if (userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])) {
          try {
            mapInstanceRef.current.setView(userLatLng, 16);
          } catch {}
        }
      }

      updateServiceMarkersOnMap();
    }, 100);

    return () => clearTimeout(timer);
  }, [activeTab, services]);

  // Update service markers on the map co-ordinates as profile picture logos
  const updateServiceMarkersOnMap = () => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    Object.values(serviceMarkersRef.current).forEach(m => m.remove());
    serviceMarkersRef.current = {};

    services.forEach(service => {
      if (service.isOnline === false) return;
      const sLat = Number(service.lat);
      const sLng = Number(service.lng);
      if (!isFinite(sLat) || !isFinite(sLng)) return;

      const serviceInitials = service.name ? service.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'SR';
      const avatarHtml = service.providerLogo
        ? `<img src="${service.providerLogo}" style="width: 44px; height: 44px; border-radius: 50%; object-fit: cover; display: block;" />`
        : `<div style="width: 44px; height: 44px; border-radius: 50%; background: linear-gradient(135deg, #2563eb, #1e40af); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 800;">${serviceInitials}</div>`;

      const serviceIcon = L.divIcon({
        className: 'custom-service-logo-marker',
        html: `
          <div style="position: relative; width: 50px; height: 58px; display: flex; flex-direction: column; align-items: center; cursor: pointer;">
            <div style="width: 50px; height: 50px; border-radius: 50%; padding: 2px; background: #ffffff; border: 2.5px solid #2563eb; box-shadow: 0 6px 16px rgba(15, 23, 42, 0.42); display: flex; align-items: center; justify-content: center; overflow: hidden;">
              ${avatarHtml}
            </div>
            <div style="position: absolute; top: 1px; right: 1px; width: 12px; height: 12px; border-radius: 50%; background-color: #16a34a; border: 2px solid #ffffff; box-shadow: 0 1px 4px rgba(0,0,0,0.3);"></div>
            <div style="width: 0; height: 0; border-left: 6px solid transparent; border-right: 6px solid transparent; border-top: 8px solid #2563eb; margin-top: -1px;"></div>
          </div>
        `,
        iconSize: [50, 58],
        iconAnchor: [25, 58],
      });

      const marker = L.marker([sLat, sLng], { icon: serviceIcon }).addTo(map);
      marker.bindTooltip(`${service.name} • ${service.trade}`, {
        direction: 'top',
        offset: [0, -56],
      });
      marker.on('click', () => {
        playClickSound();
        setSelectedServiceProfile(service);
      });
      serviceMarkersRef.current[service.id] = marker;
    });
  };

  // Switch between Standard OSM and Free Esri Satellite Tiles
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const tileUrl = isSatellite
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

    const newLayer = L.tileLayer(tileUrl, {
      maxZoom: 19,
      subdomains: ['a', 'b', 'c'],
    }).addTo(map);

    tileLayerRef.current = newLayer;
  }, [isSatellite]);

  // Update user marker icon whenever selfie or name changes
  useEffect(() => {
    if (markerRef.current && userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])) {
      const avatarHtml = userProfile.selfieUrl
        ? `<img src="${userProfile.selfieUrl}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 2px solid white;" />`
        : `<div style="width: 36px; height: 36px; background-color: #2563eb; color: white; border: 2px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 13px;">${initials}</div>`;

      const customIcon = L.divIcon({
        className: 'custom-user-location-marker',
        html: `
          <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px;">
            <div style="position: absolute; width: 48px; height: 48px; background-color: #3b82f6; border-radius: 50%; opacity: 0.3; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            ${avatarHtml}
          </div>
        `,
        iconSize: [48, 48],
        iconAnchor: [24, 24],
      });
      markerRef.current.setIcon(customIcon);
      markerRef.current.bindPopup(`<b>Your Location (${userProfile.name} ${userProfile.surname})</b>`);
    }
  }, [userProfile.selfieUrl, userProfile.name, userProfile.surname, initials, userLatLng]);

  // Geolocation tracking with user's face selfie logo on map marker
  useEffect(() => {
    if (!navigator.geolocation) return;

    const updateMapMarker = (lat: number, lng: number, accuracy: number, panTo = false) => {
      if (!isFinite(lat) || !isFinite(lng)) return;
      const latLng: [number, number] = [lat, lng];
      setUserLatLng(latLng);

      if (!mapInstanceRef.current) return;
      const map = mapInstanceRef.current;
      const currentProfile = userProfileRef.current;
      const currentInitials = currentProfile.name && currentProfile.surname
        ? `${currentProfile.name[0]}${currentProfile.surname[0]}`.toUpperCase()
        : 'OM';

      const avatarHtml = currentProfile.selfieUrl
        ? `<img src="${currentProfile.selfieUrl}" style="width: 36px; height: 36px; border-radius: 50%; object-fit: cover; border: 2px solid white;" />`
        : `<div style="width: 36px; height: 36px; background-color: #2563eb; color: white; border: 2px solid #ffffff; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 13px;">${currentInitials}</div>`;

      const customIcon = L.divIcon({
        className: 'custom-user-location-marker',
        html: `
          <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px;">
            <div style="position: absolute; width: 48px; height: 48px; background-color: #3b82f6; border-radius: 50%; opacity: 0.3; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            ${avatarHtml}
          </div>
        `,
        iconSize: [48, 48],
        iconAnchor: [24, 24],
      });

      if (markerRef.current) {
        markerRef.current.setIcon(customIcon);
        markerRef.current.setLatLng(latLng);
      } else {
        const marker = L.marker(latLng, { icon: customIcon }).addTo(map);
        marker.bindPopup(`<b>Your Location (${currentProfile.name} ${currentProfile.surname})</b>`);
        markerRef.current = marker;
      }

      const validAccuracy = isFinite(accuracy) && accuracy > 0 ? accuracy : 25;
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setLatLng(latLng);
        accuracyCircleRef.current.setRadius(validAccuracy);
      } else {
        const circle = L.circle(latLng, {
          radius: validAccuracy,
          color: '#3b82f6',
          fillColor: '#3b82f6',
          fillOpacity: 0.15,
          weight: 1,
        }).addTo(map);
        accuracyCircleRef.current = circle;
      }

      if (panTo && activeTabRef.current === 'gigs') {
        try {
          const size = map.getSize();
          if (size && size.x > 50 && size.y > 50) {
            map.flyTo(latLng, 16, { animate: true, duration: 1.5 });
          } else {
            map.setView(latLng, 16);
          }
        } catch {
          try {
            map.setView(latLng, 16);
          } catch {}
        }
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (isFinite(lat) && isFinite(lng)) {
          updateMapMarker(lat, lng, pos.coords.accuracy, true);
        }
      },
      (err) => {
        console.warn('Geolocation error:', err.message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (isFinite(lat) && isFinite(lng)) {
          updateMapMarker(lat, lng, pos.coords.accuracy, false);
        }
      },
      (err) => {
        console.warn('Watch position error:', err.message);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Search location via Nominatim (Free OpenStreetMap Geocoding API)
  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim() || !mapInstanceRef.current) return;

    setIsSearching(true);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();

      if (data && data.length > 0) {
        const { lat, lon, display_name } = data[0];
        const latVal = parseFloat(lat);
        const lonVal = parseFloat(lon);
        if (isFinite(latVal) && isFinite(lonVal)) {
          const latLng: [number, number] = [latVal, lonVal];
          
          try {
            const size = mapInstanceRef.current.getSize();
            if (size && size.x > 50 && size.y > 50) {
              mapInstanceRef.current.flyTo(latLng, 16, { animate: true, duration: 1.5 });
            } else {
              mapInstanceRef.current.setView(latLng, 16);
            }
          } catch {
            mapInstanceRef.current.setView(latLng, 16);
          }

          const searchMarker = L.marker(latLng).addTo(mapInstanceRef.current);
          searchMarker.bindPopup(`<b>${display_name}</b>`).openPopup();
          setSearchOpen(false);
        } else {
          alert('Location coordinates invalid.');
        }
      } else {
        alert('Location not found. Please try another search term.');
      }
    } catch (err) {
      console.error('Search error:', err);
      alert('Failed to search location. Please check your network.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSeekersSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!seekersQuery.trim()) return;
    setIsSearchingSeekers(true);
    setTimeout(() => {
      setIsSearchingSeekers(false);
    }, 400);
  };

  const handleCreateService = () => {
    if (!userProfile.isVerified) {
      setActiveTab('profile');
      alert('Please complete sign-in and face selfie verification first.');
      return;
    }
    setEditingService(null);
    setTrade('Construction');
    setProviderName(userProfile.name && userProfile.surname ? `${userProfile.name} ${userProfile.surname}` : '');
    setServiceDescription('');
    setLocationInput(userProfile.location || '');
    setContactInfo(userProfile.contact || '');
    setLocationSuggestions([]);
    setCreateModalOpen(true);
  };

  const handleOpenEditService = (service: ServiceItem) => {
    setEditingService(service);
    setTrade(service.trade || 'Construction');
    setProviderName(service.name || '');
    setServiceDescription(service.description || '');
    setLocationInput(service.location || '');
    setContactInfo(service.contact || '');
    setLocationSuggestions([]);
    setCreateModalOpen(true);
  };

  const handleLocationInputChange = async (val: string) => {
    setLocationInput(val);
    if (val.length < 3) {
      setLocationSuggestions([]);
      return;
    }
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val)}`);
      const data = await res.json();
      if (data && data.length > 0) {
        setLocationSuggestions(data.slice(0, 5));
      }
    } catch (err) {
      console.error('Suggestion error:', err);
    }
  };

  const handleProfileLocationInputChange = async (val: string) => {
    setProfileForm(prev => ({ ...prev, location: val }));
    if (val.length < 3) {
      setProfileLocationSuggestions([]);
      return;
    }
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val)}`);
      const data = await res.json();
      if (data && data.length > 0) {
        setProfileLocationSuggestions(data.slice(0, 5));
      }
    } catch (err) {
      console.error('Suggestion error:', err);
    }
  };

  // Auto-set location automatically in profile feature via GPS & Reverse Geocoding
  const handleAutoDetectLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }

    setIsAutoDetecting(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
          const data = await res.json();
          if (data && data.display_name) {
            setProfileForm(prev => ({ ...prev, location: data.display_name }));
          } else {
            setProfileForm(prev => ({ ...prev, location: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` }));
          }
        } catch (err) {
          console.error('Reverse geocode error:', err);
          setProfileForm(prev => ({ ...prev, location: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}` }));
        } finally {
          setIsAutoDetecting(false);
        }
      },
      (err) => {
        console.error(err);
        alert('Unable to retrieve your location.');
        setIsAutoDetecting(false);
      },
      { enableHighAccuracy: true }
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileForm.name.trim() || !profileForm.surname.trim() || !profileForm.location.trim()) {
      alert('Please fill in name, surname, and choose a location.');
      return;
    }

    const lockedProfile = { ...profileForm, isLocked: true };
    setUserProfile(lockedProfile);
    if (auth.currentUser) {
      await setDoc(doc(db, 'users', auth.currentUser.uid), lockedProfile, { merge: true });
    }
    setSuccessMessage('Your profile has been successfully saved and locked!');
    setSuccessModalOpen(true);
  };

  const handleCreateServiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!providerName.trim() || !serviceDescription.trim() || !locationInput.trim() || !contactInfo.trim()) {
      alert('Please fill in all required fields, including a service description.');
      return;
    }

    setIsCreating(true);

    let lat = editingService ? editingService.lat : defaultCenter[0];
    let lng = editingService ? editingService.lng : defaultCenter[1];

    const shouldGeocode = !editingService || locationInput.trim() !== editingService.location;
    if (shouldGeocode) {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(locationInput)}`);
        const data = await res.json();
        if (data && data.length > 0) {
          const parsedLat = parseFloat(data[0].lat);
          const parsedLng = parseFloat(data[0].lon);
          if (isFinite(parsedLat) && isFinite(parsedLng)) {
            lat = parsedLat;
            lng = parsedLng;
          }
        }
      } catch (err) {
        console.error('Geocoding error:', err);
      }
    }

    if (editingService) {
      try {
        await updateDoc(doc(db, 'services', editingService.id), {
          trade,
          name: providerName.trim(),
          description: serviceDescription.trim(),
          location: locationInput.trim(),
          contact: contactInfo.trim(),
          lat,
          lng
        });
        setSuccessMessage('Your service has been updated!');
      } catch (err) {
        console.warn('Update service error:', err);
        alert('Could not update this service. Please make sure you are signed in as its owner.');
        setIsCreating(false);
        return;
      }
    } else {
      const newService = {
        trade,
        name: providerName.trim(),
        description: serviceDescription.trim(),
        location: locationInput.trim(),
        contact: contactInfo.trim(),
        lat,
        lng,
        isOnline: true,
        manuallyOffline: false,
        rating: '5.0',
        ratingCount: 0,
        ratingTotal: 0,
        completedGigs: 0,
        providerLogo: userProfile.selfieUrl || undefined,
        userId: auth.currentUser ? auth.currentUser.uid : 'anonymous'
      };
      await addDoc(collection(db, 'services'), newService);
      setSuccessMessage('Your service has been successfully created, set online, and pinned to the map and Seekers feed!');
    }

    setIsCreating(false);
    setCreateModalOpen(false);
    setEditingService(null);

    setProviderName('');
    setServiceDescription('');
    setLocationInput('');
    setContactInfo('');
    setLocationSuggestions([]);

    setSuccessModalOpen(true);
  };

  const handleConfirmDeleteService = async () => {
    if (!serviceToDelete) return;
    setIsDeletingService(true);
    try {
      await deleteDoc(doc(db, 'services', serviceToDelete.id));
      if (selectedServiceProfile?.id === serviceToDelete.id) {
        setSelectedServiceProfile(null);
      }
      setServiceToDelete(null);
      setSuccessMessage('Your service has been permanently deleted from the map and Seekers.');
      setSuccessModalOpen(true);
    } catch (err) {
      console.warn('Delete service error:', err);
      alert('Unable to delete this service. Only the creator can delete it.');
    } finally {
      setIsDeletingService(false);
    }
  };

  const handleToggleServiceOnline = async (service: ServiceItem) => {
    const activeUid = currentUid || auth.currentUser?.uid;
    if (!activeUid || service.userId !== activeUid) return;
    const isCurrentlyOnline = service.isOnline !== false;
    const nextOnline = !isCurrentlyOnline;
    try {
      await updateDoc(doc(db, 'services', service.id), {
        isOnline: nextOnline,
        manuallyOffline: !nextOnline
      });
    } catch (err) {
      console.warn('Toggle service status error:', err);
    }
  };

  const handleSignOut = async () => {
    try {
      const uid = auth.currentUser?.uid || currentUid;
      if (uid) {
        try {
          const userServicesSnap = await getDocs(
            query(collection(db, 'services'), where('userId', '==', uid))
          );
          const offlinePromises: Promise<void>[] = [];
          userServicesSnap.forEach((svcDoc) => {
            offlinePromises.push(updateDoc(doc(db, 'services', svcDoc.id), { isOnline: false }));
          });
          if (offlinePromises.length > 0) {
            await Promise.all(offlinePromises);
          }
        } catch (err) {
          console.warn('Error setting services offline on logout:', err);
        }
      }

      clearNavigationFromMap();
      setIncomingHireRequest(null);
      setActiveHireRequest(null);
      setNavigationActive(false);
      setWaitingForAccept(false);

      await signOut(auth);
      setUserProfile({
        email: '',
        name: '',
        surname: '',
        location: '',
        contact: '',
        selfieUrl: null,
        idDocumentUploaded: false,
        isVerified: false,
        isLocked: false
      });
      setAuthStep('signin');
      setSuccessMessage('Successfully signed out. Your services are now offline.');
      setSuccessModalOpen(true);
    } catch (err) {
      console.warn('Sign out error:', err);
    }
  };

  const handleHireService = async (service: ServiceItem) => {
    if (service.isOnline === false) {
      alert('This service is currently offline and unavailable for hire.');
      return;
    }
    if (!userProfile.isVerified) {
      setActiveTab('profile');
      alert('Please sign in and verify your profile with a face selfie first before hiring services.');
      return;
    }

    setHiredService(service);
    setWaitingForAccept(true);

    const clientLocation: [number, number] = userLatLng && isFinite(userLatLng[0]) && isFinite(userLatLng[1])
      ? userLatLng
      : defaultCenter;

    const userDestination = userProfile.location || service.location || 'Client Destination';

    try {
      const hireDoc = await addDoc(collection(db, 'hireRequests'), {
        serviceId: service.id,
        serviceName: service.name,
        serviceTrade: service.trade,
        serviceProviderId: service.userId || 'provider-generic',
        serviceProviderLogo: service.providerLogo || '',
        clientId: auth.currentUser ? auth.currentUser.uid : 'client-user',
        clientName: `${userProfile.name} ${userProfile.surname}`.trim() || 'Client',
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || '',
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: userDestination,
        serviceLat: service.lat,
        serviceLng: service.lng,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      const requestObj: HireRequest = {
        id: hireDoc.id,
        serviceId: service.id,
        serviceName: service.name,
        serviceTrade: service.trade,
        serviceProviderId: service.userId || 'provider-generic',
        serviceProviderLogo: service.providerLogo,
        clientId: auth.currentUser ? auth.currentUser.uid : 'client-user',
        clientName: `${userProfile.name} ${userProfile.surname}`.trim() || 'Client',
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || undefined,
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: userDestination,
        serviceLat: service.lat,
        serviceLng: service.lng,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      setActiveHireRequest(requestObj);
    } catch (err) {
      console.warn('Error creating hire request in Firestore:', err);
      // Fallback for offline / instant usage
      const fallbackRequest: HireRequest = {
        id: 'local-' + Date.now(),
        serviceId: service.id,
        serviceName: service.name,
        serviceTrade: service.trade,
        serviceProviderId: service.userId || 'provider-generic',
        serviceProviderLogo: service.providerLogo,
        clientId: auth.currentUser ? auth.currentUser.uid : 'client-user',
        clientName: `${userProfile.name} ${userProfile.surname}`.trim() || 'Client',
        clientEmail: userProfile.email || '',
        clientSelfieUrl: userProfile.selfieUrl || undefined,
        clientLat: clientLocation[0],
        clientLng: clientLocation[1],
        destination: userDestination,
        serviceLat: service.lat,
        serviceLng: service.lng,
        status: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      setActiveHireRequest(fallbackRequest);
    }
  };

  const handleServiceAcceptRequest = async (requestToAccept?: HireRequest) => {
    const target = requestToAccept || activeHireRequest;
    if (!target) return;

    try {
      await updateDoc(doc(db, 'hireRequests', target.id), {
        status: 'accepted',
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error updating request status:', err);
    }

    const updated = { ...target, status: 'accepted' as const };
    setWaitingForAccept(false);
    setActiveHireRequest(updated);
    setIncomingHireRequest(null);
    setNavigationActive(true);
    setActiveTab('gigs');
  };

  const handleDeclineRequest = async (requestToDecline: HireRequest) => {
    try {
      await updateDoc(doc(db, 'hireRequests', requestToDecline.id), {
        status: 'declined',
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error declining request:', err);
    }
    setIncomingHireRequest(null);
  };

  const handleOpenCancelModal = () => {
    const isClient = activeHireRequest?.clientId === auth.currentUser?.uid;
    setSelectedCancelReason(isClient ? CLIENT_CANCEL_SUGGESTIONS[0] : SERVICE_CANCEL_SUGGESTIONS[0]);
    setCustomCancelReason('');
    setCancelModalOpen(true);
  };

  const handleConfirmCancelNavigation = async () => {
    if (!activeHireRequest) {
      setCancelModalOpen(false);
      return;
    }

    const finalReason = customCancelReason.trim() || selectedCancelReason || 'No reason specified';
    const isClient = activeHireRequest.clientId === auth.currentUser?.uid;

    try {
      await updateDoc(doc(db, 'hireRequests', activeHireRequest.id), {
        status: 'cancelled',
        cancelReason: finalReason,
        cancelledBy: isClient ? 'user' : 'service',
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error cancelling navigation in Firestore:', err);
    }

    setWaitingForAccept(false);
    setNavigationActive(false);
    clearNavigationFromMap();
    setCancelModalOpen(false);

    setCancellationAlert({
      cancelledBy: 'You',
      reason: finalReason
    });
    setActiveHireRequest(null);
  };

  const handleCompleteGigAndRate = async () => {
    if (!activeHireRequest) return;

    const ratingVal = selectedRating;
    const commentVal = ratingFeedback.trim();
    const serviceId = activeHireRequest.serviceId;
    const isSelfDemo = activeHireRequest.serviceProviderId === (currentUid || auth.currentUser?.uid);

    // 1. Update hire request
    try {
      await updateDoc(doc(db, 'hireRequests', activeHireRequest.id), {
        status: 'completed',
        rating: ratingVal,
        ratingComment: commentVal,
        serviceNotified: isSelfDemo ? true : false,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('Error completing hire request in Firestore:', err);
    }

    // 2. Update service rating in services collection so all users see it in Seekers
    const targetService = services.find(s => s.id === serviceId);
    let newAvgRating = ratingVal.toFixed(1);
    if (targetService) {
      const hasExistingRatings = (targetService.ratingCount || 0) > 0;
      const currentCount = hasExistingRatings ? (targetService.ratingCount || 0) : 0;
      const currentTotal = hasExistingRatings ? (targetService.ratingTotal || 0) : 0;
      const newCount = currentCount + 1;
      const newTotal = currentTotal + ratingVal;
      newAvgRating = (newTotal / newCount).toFixed(1);

      try {
        await updateDoc(doc(db, 'services', serviceId), {
          rating: newAvgRating,
          ratingCount: newCount,
          ratingTotal: newTotal,
          completedGigs: (targetService.completedGigs || 0) + 1,
          lastRating: ratingVal,
          lastReview: commentVal
        });
      } catch (err) {
        console.warn('Error updating service rating in Firestore:', err);
      }
    }

    // 3. Clear navigation and rating modal
    setNavigationActive(false);
    setRatingModalOpen(false);
    clearNavigationFromMap();

    // 4. Pop-up animation thanking user for using service and rating service
    setThankUserData({
      serviceName: activeHireRequest.serviceName,
      rating: ratingVal
    });
    setThankUserModalOpen(true);

    // 5. Store service congratulation data (shown via real-time listener to service provider, or after user closes thank-you if testing same account)
    setServiceCongratData({
      requestId: activeHireRequest.id,
      rating: ratingVal,
      clientName: activeHireRequest.clientName,
      newRating: newAvgRating,
      comment: commentVal
    });

    setActiveHireRequest(null);
    setRatingFeedback('');
    setSelectedRating(5);
  };

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  const handleCenterUser = () => {
    if (userLatLng && mapInstanceRef.current && isFinite(userLatLng[0]) && isFinite(userLatLng[1])) {
      try {
        const size = mapInstanceRef.current.getSize();
        if (size && size.x > 50 && size.y > 50) {
          mapInstanceRef.current.flyTo(userLatLng, 16, { animate: true, duration: 1.5 });
        } else {
          mapInstanceRef.current.setView(userLatLng, 16);
        }
      } catch {
        mapInstanceRef.current.setView(userLatLng, 16);
      }
      if (markerRef.current) {
        markerRef.current.openPopup();
      }
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (isFinite(lat) && isFinite(lng)) {
            const latLng: [number, number] = [lat, lng];
            setUserLatLng(latLng);
            if (mapInstanceRef.current) {
              try {
                const size = mapInstanceRef.current.getSize();
                if (size && size.x > 50 && size.y > 50) {
                  mapInstanceRef.current.flyTo(latLng, 16, { animate: true, duration: 1.5 });
                } else {
                  mapInstanceRef.current.setView(latLng, 16);
                }
              } catch {
                mapInstanceRef.current.setView(latLng, 16);
              }
            }
          }
        },
        () => {
          alert('Unable to retrieve your current location.');
        },
        { enableHighAccuracy: true }
      );
    }
  };

  const filteredServices = services
    .filter(s =>
      s.name.toLowerCase().includes(seekersQuery.toLowerCase()) ||
      s.trade.toLowerCase().includes(seekersQuery.toLowerCase()) ||
      s.location.toLowerCase().includes(seekersQuery.toLowerCase()) ||
      (s.description || '').toLowerCase().includes(seekersQuery.toLowerCase())
    )
    .sort((a, b) => {
      const aOnline = a.isOnline !== false ? 1 : 0;
      const bOnline = b.isOnline !== false ? 1 : 0;
      return bOnline - aOnline;
    });

  const myServices = services.filter(s => s.userId && s.userId === (currentUid || auth.currentUser?.uid));

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', margin: 0, padding: 0, overflow: 'hidden', fontFamily: 'sans-serif', backgroundColor: '#ffffff', color: '#000000' }}>
      
      {/* MAIN CONTENT AREA */}
      <div style={{ position: 'absolute', inset: 0, bottom: '56px' }}>
        {/* GiGs Tab (Map View) */}
        <div style={{ display: activeTab === 'gigs' ? 'block' : 'none', width: '100%', height: '100%', position: 'relative' }}>
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%', position: 'absolute', inset: 0, zIndex: 0 }} />

          {/* LIVE ROAD NAVIGATION HUD (Shown when service accepts hire request) */}
          {navigationActive && activeHireRequest && (
            <div style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1050, width: '92%', maxWidth: '480px', backgroundColor: 'rgba(255, 255, 255, 0.96)', backdropFilter: 'blur(14px)', borderRadius: '20px', padding: '14px 16px', boxShadow: '0 12px 30px rgba(0, 0, 0, 0.22)', border: '1px solid rgba(255, 255, 255, 0.9)', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                  {activeHireRequest.serviceProviderLogo ? (
                    <img src={activeHireRequest.serviceProviderLogo} alt="Service" style={{ width: '40px', height: '40px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #2563eb', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Car style={{ width: '20px', height: '20px' }} />
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {activeHireRequest.serviceName}
                      </span>
                      <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '9999px', backgroundColor: hasArrived ? '#d1fae5' : '#dbeafe', color: hasArrived ? '#059669' : '#1d4ed8', flexShrink: 0 }}>
                        {hasArrived ? 'Arrived' : 'En Route'}
                      </span>
                    </div>
                    <p style={{ fontSize: '11px', color: '#475569', margin: '2px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      🎯 To: {activeHireRequest.destination}
                    </p>
                  </div>
                </div>

                {/* Track Service Button */}
                {serviceCurrentLoc && (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      if (mapInstanceRef.current && serviceCurrentLoc) {
                        try {
                          mapInstanceRef.current.flyTo(serviceCurrentLoc, 16, { animate: true, duration: 0.8 });
                        } catch {}
                      }
                    }}
                    style={{ width: '34px', height: '34px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}
                    title="Center on moving service"
                  >
                    <Navigation style={{ width: '16px', height: '16px' }} />
                  </button>
                )}
              </div>

              {/* Distance & ETA Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f8fafc', borderRadius: '12px', padding: '8px 12px', marginBottom: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#0f172a', fontWeight: 600 }}>
                  <MapPin style={{ width: '14px', height: '14px', color: '#2563eb' }} />
                  <span>{remainingDistance}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#059669', fontWeight: 700 }}>
                  <Clock style={{ width: '14px', height: '14px' }} />
                  <span>ETA: {remainingEta}</span>
                </div>
              </div>

              {/* Navigation Actions: Cancel (Both) + GiG Completed (User Only) */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    handleOpenCancelModal();
                  }}
                  style={{ flex: 1, padding: '9px 10px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                >
                  <X style={{ width: '14px', height: '14px' }} /> Cancel Navigation
                </button>

                {activeHireRequest.clientId === (currentUid || auth.currentUser?.uid) ? (
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSelectedRating(5);
                      setHoverRating(0);
                      setRatingFeedback('');
                      setRatingModalOpen(true);
                    }}
                    style={{ flex: 1, padding: '9px 10px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '10px', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px', boxShadow: '0 4px 10px rgba(5, 150, 105, 0.3)' }}
                  >
                    <CheckCircle2 style={{ width: '14px', height: '14px' }} /> GiG Completed
                  </button>
                ) : (
                  <div style={{ flex: 1, padding: '9px 10px', backgroundColor: '#f1f5f9', color: '#64748b', borderRadius: '10px', fontSize: '11px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                    Client completes GiG
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Collapsible Search Bar Popup with Small Icon Inside (No X) */}
          {searchOpen && (
            <div style={{ position: 'absolute', top: '24px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, width: '90%', maxWidth: '480px' }}>
              <form onSubmit={handleSearchSubmit} style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(12px)', borderRadius: '9999px', padding: '8px 12px 8px 16px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.2)', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search area, address, city, or province..."
                  autoFocus
                  style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#000000' }}
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  onClick={() => playClickSound()}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'transform 0.2s' }}
                  title="Search"
                >
                  {isSearching ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : <Search style={{ width: '18px', height: '18px' }} />}
                </button>
              </form>
            </div>
          )}

          {/* Floating Bubbles positioned safely above bottom menu bar */}
          <div style={{ position: 'absolute', bottom: '76px', right: '24px', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Search Toggle Bubble */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setSearchOpen(!searchOpen);
              }}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: searchOpen ? '#000000' : 'rgba(255, 255, 255, 0.95)', color: searchOpen ? '#ffffff' : '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title="Search Location"
            >
              <Search style={{ width: '20px', height: '20px' }} />
            </button>

            {/* Satellite View Toggle Bubble */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setIsSatellite(!isSatellite);
              }}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: isSatellite ? '#000000' : 'rgba(255, 255, 255, 0.95)', color: isSatellite ? '#ffffff' : '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title={isSatellite ? 'Switch to Standard Map' : 'Switch to Satellite View'}
            >
              <Globe style={{ width: '20px', height: '20px' }} />
            </button>

            {/* My Location Bubble */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                handleCenterUser();
              }}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title="Center on My Location"
            >
              <Crosshair style={{ width: '20px', height: '20px' }} />
            </button>

            {/* Zoom In Bubble */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                handleZoomIn();
              }}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title="Zoom In"
            >
              <Plus style={{ width: '20px', height: '20px' }} />
            </button>

            {/* Zoom Out Bubble */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                handleZoomOut();
              }}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title="Zoom Out"
            >
              <Minus style={{ width: '20px', height: '20px' }} />
            </button>
          </div>
        </div>

        {/* Seekers Tab - Fixed Search Header with Scrollable Cards Below & Hire / View Profile */}
        {activeTab === 'seekers' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column', backgroundColor: '#f1f5f9', boxSizing: 'border-box', overflow: 'hidden' }}>
            {/* Background Wallpaper & Blurred Tools */}
            <div style={{ position: 'fixed', inset: 0, background: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 50%, #94a3b8 100%)', zIndex: 0, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: '10%', left: '15%', filter: 'blur(8px)', opacity: 0.25, transform: 'rotate(-15deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Wrench style={{ width: '96px', height: '96px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', top: '50%', left: '75%', filter: 'blur(10px)', opacity: 0.25, transform: 'rotate(25deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Hammer style={{ width: '110px', height: '110px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', bottom: '10%', left: '20%', filter: 'blur(9px)', opacity: 0.25, transform: 'rotate(-30deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Compass style={{ width: '100px', height: '100px', color: '#0f172a' }} />
            </div>

            {/* FIXED TOP HEADER */}
            <div style={{ position: 'relative', zIndex: 10, width: '100%', padding: '16px 16px 12px 16px', backgroundColor: 'rgba(241, 245, 249, 0.85)', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(226, 232, 240, 0.8)', boxSizing: 'border-box', flexShrink: 0 }}>
              <div style={{ maxWidth: '600px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box' }}>
                
                {/* Seekers Always Visible Fixed Search Bar */}
                <form onSubmit={handleSeekersSearchSubmit} style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.98)', borderRadius: '9999px', padding: '8px 12px 8px 16px', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.08)', border: '1px solid #cbd5e1', boxSizing: 'border-box', width: '100%' }}>
                  <input
                    type="text"
                    value={seekersQuery}
                    onChange={(e) => setSeekersQuery(e.target.value)}
                    placeholder="Search work trade, company, or location..."
                    style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#000000', minWidth: 0 }}
                  />
                  <button
                    type="submit"
                    onClick={() => playClickSound()}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                    title="Search Seekers"
                  >
                    <Search style={{ width: '18px', height: '18px' }} />
                  </button>
                </form>

                {/* Section Header & Add Button */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', margin: 0 }}>Available Services ({filteredServices.length})</h3>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleCreateService();
                    }}
                    style={{ backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '8px', padding: '6px 12px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)', flexShrink: 0 }}
                  >
                    <PlusCircle style={{ width: '14px', height: '14px' }} /> Add Service
                  </button>
                </div>

              </div>
            </div>

            {/* SCROLLABLE CARDS LIST CONTAINER */}
            <div style={{ position: 'relative', zIndex: 2, flex: 1, overflowY: 'auto', padding: '16px', boxSizing: 'border-box' }}>
              <div style={{ maxWidth: '600px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', boxSizing: 'border-box', paddingBottom: '32px' }}>
                {filteredServices.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '40px', backgroundColor: 'rgba(255,255,255,0.85)', backdropFilter: 'blur(12px)', borderRadius: '16px', color: '#64748b' }}>
                    <p style={{ fontWeight: 600, margin: '0 0 4px 0' }}>No services found</p>
                    <p style={{ fontSize: '12px', margin: 0 }}>Try searching for another work trade or create a new one using the Add Service button.</p>
                  </div>
                ) : (
                  filteredServices.map((service) => {
                    const isServiceOnline = service.isOnline !== false;
                    const isOwner = Boolean(service.userId && service.userId === (currentUid || auth.currentUser?.uid));
                    return (
                      <div key={service.id} style={{ backgroundColor: isServiceOnline ? 'rgba(255, 255, 255, 0.95)' : 'rgba(248, 250, 252, 0.9)', backdropFilter: 'blur(12px)', borderRadius: '16px', padding: '16px 20px', border: isServiceOnline ? '1px solid rgba(255, 255, 255, 0.9)' : '1px solid #e2e8f0', boxShadow: '0 8px 20px rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box', width: '100%', opacity: isServiceOnline ? 1 : 0.88 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                            {/* Face selfie profile picture logo attached to service */}
                            {service.providerLogo ? (
                              <img src={service.providerLogo} alt="Logo" style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: isServiceOnline ? '2px solid #2563eb' : '2px solid #94a3b8', flexShrink: 0, filter: isServiceOnline ? 'none' : 'grayscale(50%)' }} />
                            ) : (
                              <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: isServiceOnline ? '#2563eb' : '#64748b', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '14px', boxShadow: '0 4px 10px rgba(37, 99, 235, 0.25)', flexShrink: 0 }}>
                                {service.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <h4 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{service.name}</h4>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '3px' }}>
                                <span style={{ display: 'inline-block', backgroundColor: '#dbeafe', color: '#1d4ed8', fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px' }}>
                                  {service.trade}
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: isServiceOnline ? '#dcfce7' : '#f1f5f9', color: isServiceOnline ? '#15803d' : '#64748b', fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '9999px', border: isServiceOnline ? '1px solid #bbf7d0' : '1px solid #cbd5e1' }}>
                                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: isServiceOnline ? '#16a34a' : '#94a3b8' }} />
                                  {isServiceOnline ? 'Online' : 'Offline'}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0, marginLeft: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 9px', borderRadius: '9999px', fontSize: '12px', fontWeight: 700 }}>
                              <Star style={{ width: '13px', height: '13px', fill: '#f59e0b', color: '#f59e0b' }} />
                              <span>{service.rating}</span>
                              {service.ratingCount ? (
                                <span style={{ fontSize: '10px', fontWeight: 600, color: '#92400e' }}>({service.ratingCount})</span>
                              ) : null}
                            </div>
                            {(service.completedGigs || 0) > 0 && (
                              <span style={{ fontSize: '10px', fontWeight: 600, color: '#059669' }}>
                                ✓ {service.completedGigs} GiG{service.completedGigs === 1 ? '' : 's'}
                              </span>
                            )}
                          </div>
                        </div>

                        {service.description && (
                          <p style={{ fontSize: '13px', color: '#334155', margin: 0, lineHeight: 1.45, backgroundColor: '#f8fafc', padding: '10px 12px', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                            {service.description}
                          </p>
                        )}

                        {service.lastRating && (
                          <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '6px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '11px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                              {[1, 2, 3, 4, 5].map(starNum => (
                                <Star
                                  key={starNum}
                                  style={{
                                    width: '12px',
                                    height: '12px',
                                    fill: starNum <= (service.lastRating || 0) ? '#f59e0b' : 'transparent',
                                    color: starNum <= (service.lastRating || 0) ? '#f59e0b' : '#cbd5e1'
                                  }}
                                />
                              ))}
                              {service.lastReview && (
                                <span style={{ marginLeft: '6px', color: '#78350f', fontStyle: 'italic', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '220px' }}>
                                  "{service.lastReview}"
                                </span>
                              )}
                            </div>
                            <span style={{ color: '#b45309', fontWeight: 700, flexShrink: 0 }}>Latest Rating</span>
                          </div>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', color: '#475569', borderTop: '1px solid #f1f5f9', paddingTop: '10px', flexWrap: 'wrap', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <MapPin style={{ width: '14px', height: '14px', color: '#2563eb', flexShrink: 0 }} />
                            <span>{service.location}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600, color: '#059669' }}>
                            <Phone style={{ width: '14px', height: '14px', flexShrink: 0 }} />
                            <span>{service.contact}</span>
                          </div>
                        </div>

                        {/* Owner On/Off Switch + Edit / Delete */}
                        {isOwner && (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', backgroundColor: isServiceOnline ? '#f0fdf4' : '#f1f5f9', border: isServiceOnline ? '1px solid #bbf7d0' : '1px solid #cbd5e1', borderRadius: '10px', padding: '8px 12px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: isServiceOnline ? '#166534' : '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <Power style={{ width: '14px', height: '14px' }} />
                              {isServiceOnline ? 'Your Service is Online' : 'Your Service is Offline'}
                            </span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  handleOpenEditService(service);
                                }}
                                style={{ backgroundColor: '#ffffff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '4px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                                title="Edit Service"
                              >
                                <Edit3 style={{ width: '12px', height: '12px' }} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  setServiceToDelete(service);
                                }}
                                style={{ backgroundColor: '#ffffff', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '8px', padding: '4px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                                title="Delete Service"
                              >
                                <Trash2 style={{ width: '12px', height: '12px' }} /> Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playClickSound();
                                  handleToggleServiceOnline(service);
                                }}
                                aria-label={isServiceOnline ? 'Turn service off' : 'Turn service on'}
                                style={{ width: '44px', height: '24px', borderRadius: '9999px', backgroundColor: isServiceOnline ? '#16a34a' : '#94a3b8', border: 'none', padding: '2px', cursor: 'pointer', position: 'relative', transition: 'background-color 0.2s' }}
                              >
                                <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#ffffff', transform: isServiceOnline ? 'translateX(20px)' : 'translateX(0)', transition: 'transform 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Hire & View Profile Buttons */}
                        <div style={{ display: 'flex', gap: '8px', paddingTop: '4px' }}>
                          <button
                            type="button"
                            disabled={!isServiceOnline}
                            onClick={() => {
                              playClickSound();
                              handleHireService(service);
                            }}
                            style={{ flex: 1, backgroundColor: isServiceOnline ? '#0f172a' : '#cbd5e1', color: isServiceOnline ? '#ffffff' : '#64748b', border: 'none', borderRadius: '10px', padding: '8px', fontSize: '13px', fontWeight: 700, cursor: isServiceOnline ? 'pointer' : 'not-allowed', boxShadow: isServiceOnline ? '0 4px 10px rgba(15, 23, 42, 0.2)' : 'none' }}
                          >
                            {isServiceOnline ? 'Hire Service' : 'Service Offline'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              setSelectedServiceProfile(service);
                            }}
                            style={{ backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '8px 12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                            title="View Service Profile"
                          >
                            <Eye style={{ width: '16px', height: '16px' }} /> Profile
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

        {/* Profile Tab - Signup/Sign-in screen first, Face Selfie Verification, ID Upload, and Verified Profile View */}
        {activeTab === 'profile' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', overflowY: 'auto', backgroundColor: '#f1f5f9', padding: '24px 16px 96px 16px', boxSizing: 'border-box' }}>
            {/* Background Wallpaper & Blurred Tools */}
            <div style={{ position: 'fixed', inset: 0, background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 50%, #64748b 100%)', zIndex: 0, pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', top: '15%', right: '20%', filter: 'blur(8px)', opacity: '0.35', transform: 'rotate(20deg)', zIndex: 1, pointerEvents: 'none' }}>
              <MapPin style={{ width: '100px', height: '100px', color: '#ffffff' }} />
            </div>
            <div style={{ position: 'absolute', bottom: '20%', left: '15%', filter: 'blur(10px)', opacity: '0.3', transform: 'rotate(-20deg)', zIndex: 1, pointerEvents: 'none' }}>
              <Settings style={{ width: '90px', height: '90px', color: '#ffffff' }} />
            </div>

            {/* Profile Card Container */}
            <div style={{ position: 'relative', zIndex: 2, maxWidth: '520px', margin: '0 auto', backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(16px)', borderRadius: '24px', padding: '32px', boxShadow: '0 20px 40px rgba(0,0,0,0.12)', border: '1px solid rgba(255, 255, 255, 0.9)', boxSizing: 'border-box' }}>
              
              {/* Small Settings Icon in Profile at Top Corner */}
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSettingsModalOpen(true);
                }}
                style={{
                  position: 'absolute',
                  top: '16px',
                  right: '16px',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#475569',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.06)',
                  transition: 'background-color 0.2s',
                  zIndex: 10
                }}
                title="Settings"
              >
                <Settings style={{ width: '16px', height: '16px' }} />
              </button>

              {/* STEP 1: SIGN IN / SIGN UP */}
              {authStep === 'signin' && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: '72px', height: '72px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
                    <Lock style={{ width: '32px', height: '32px' }} />
                  </div>
                  <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>
                    {authMode === 'signin' ? 'Account Sign-In' : 'Create an Account'}
                  </h2>
                  <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0', lineHeight: 1.5 }}>
                    {authMode === 'signin'
                      ? 'Sign in to access your verified profile and work trade services.'
                      : 'Register a new account. Verified members will be directed to Sign In.'}
                  </p>

                  {/* Mode Selector: Sign In vs Register */}
                  <div style={{ display: 'flex', backgroundColor: '#f1f5f9', borderRadius: '12px', padding: '4px', marginBottom: '18px' }}>
                    <button
                      type="button"
                      onClick={() => { playClickSound(); setAuthMode('signin'); }}
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: 'none',
                        backgroundColor: authMode === 'signin' ? '#ffffff' : 'transparent',
                        color: authMode === 'signin' ? '#0f172a' : '#64748b',
                        fontWeight: authMode === 'signin' ? 700 : 500,
                        fontSize: '13px',
                        cursor: 'pointer',
                        boxShadow: authMode === 'signin' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                        transition: 'all 0.2s'
                      }}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => { playClickSound(); setAuthMode('register'); }}
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: 'none',
                        backgroundColor: authMode === 'register' ? '#ffffff' : 'transparent',
                        color: authMode === 'register' ? '#0f172a' : '#64748b',
                        fontWeight: authMode === 'register' ? 700 : 500,
                        fontSize: '13px',
                        cursor: 'pointer',
                        boxShadow: authMode === 'register' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                        transition: 'all 0.2s'
                      }}
                    >
                      Register
                    </button>
                  </div>

                  {/* Google Sign In Button */}
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleGoogleSignIn();
                    }}
                    style={{ width: '100%', padding: '12px 16px', backgroundColor: '#ffffff', color: '#1e293b', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', boxShadow: '0 4px 12px rgba(0,0,0,0.05)', marginBottom: '16px', transition: 'background-color 0.2s' }}
                  >
                    <svg style={{ width: '18px', height: '18px' }} viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    Continue with Google
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', margin: '16px 0', color: '#94a3b8', fontSize: '12px' }}>
                    <div style={{ flex: 1, height: '1px', backgroundColor: '#e2e8f0' }} />
                    <span style={{ padding: '0 10px' }}>or use email</span>
                    <div style={{ flex: 1, height: '1px', backgroundColor: '#e2e8f0' }} />
                  </div>

                  <form onSubmit={handleEmailAuthSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px', textAlign: 'left' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Email Address</label>
                      <input
                        type="email"
                        required
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="you@example.com"
                        style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Password</label>
                      <input
                        type="password"
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="••••••••"
                        style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                      />
                    </div>
                    <button
                      type="submit"
                      style={{ width: '100%', padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', marginTop: '6px', boxShadow: '0 4px 14px rgba(37, 99, 235, 0.4)' }}
                    >
                      {authMode === 'signin' ? 'Sign In' : 'Register Account'}
                    </button>
                    <p style={{ textAlign: 'center', fontSize: '12px', color: '#64748b', margin: '8px 0 0 0' }}>
                      {authMode === 'signin' ? (
                        <>Need an account? <button type="button" onClick={() => { playClickSound(); setAuthMode('register'); }} style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0 }}>Register</button></>
                      ) : (
                        <>Already registered? <button type="button" onClick={() => { playClickSound(); setAuthMode('signin'); }} style={{ background: 'none', border: 'none', color: '#2563eb', fontWeight: 700, cursor: 'pointer', padding: 0 }}>Sign In</button></>
                      )}
                    </p>
                  </form>
                </div>
              )}

              {/* STEP 2: VERIFY FACE SELFIE */}
              {authStep === 'verify_selfie' && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px auto' }}>
                    <Camera style={{ width: '28px', height: '28px' }} />
                  </div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>Identity Verification</h3>
                  <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 20px 0' }}>
                    Please capture a live face selfie to use as your profile picture logo.
                  </p>

                  <div style={{ position: 'relative', width: '100%', maxWidth: '280px', height: '210px', margin: '0 auto 16px auto', borderRadius: '16px', overflow: 'hidden', backgroundColor: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 20px rgba(0,0,0,0.2)' }}>
                    {tempSelfie ? (
                      <img src={tempSelfie} alt="Selfie preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
                    )}
                    <canvas ref={canvasRef} style={{ display: 'none' }} />
                  </div>

                  <div style={{ display: 'flex', gap: '10px' }}>
                    {!tempSelfie ? (
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          captureSelfie();
                        }}
                        style={{ flex: 1, padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)' }}
                      >
                        Capture Selfie
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setTempSelfie(null);
                            startCamera();
                          }}
                          style={{ flex: 1, padding: '12px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Retake
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleSelfieSubmit();
                          }}
                          style={{ flex: 1, padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(5, 150, 105, 0.3)' }}
                        >
                          Confirm & Next
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 3: UPLOAD ID DOCUMENT */}
              {authStep === 'verify_id' && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px auto' }}>
                    <Upload style={{ width: '28px', height: '28px' }} />
                  </div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>Upload ID Document</h3>
                  <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 20px 0' }}>
                    Please upload a government-issued ID (Passport, Driver's License, or National ID).
                  </p>

                  <div style={{ border: '2px dashed #cbd5e1', borderRadius: '16px', padding: '24px', backgroundColor: '#f8fafc', marginBottom: '20px', textAlign: 'center' }}>
                    <input
                      type="file"
                      id="id-upload"
                      onChange={handleIdUpload}
                      accept="image/*,.pdf"
                      style={{ display: 'none' }}
                    />
                    <label htmlFor="id-upload" style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Upload style={{ width: '28px', height: '28px', color: '#2563eb' }} />
                      <span style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>
                        {idFileName ? idFileName : 'Click to select ID document file'}
                      </span>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>Supports PNG, JPG, PDF</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      handleFinalVerificationSubmit();
                    }}
                    disabled={!idFileName}
                    style={{ width: '100%', padding: '12px', backgroundColor: idFileName ? '#2563eb' : '#94a3b8', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: idFileName ? 'pointer' : 'not-allowed', boxShadow: '0 4px 14px rgba(37, 99, 235, 0.4)' }}
                  >
                    Submit Verification
                  </button>
                </div>
              )}

              {/* STEP 4: VERIFIED PROFILE VIEW / EDIT */}
              {authStep === 'verified_profile' && (
                <>
                  {/* Profile Picture Logo at Top Center */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '24px' }}>
                    {userProfile.selfieUrl ? (
                      <img src={userProfile.selfieUrl} alt="Face Selfie Logo" style={{ width: '84px', height: '84px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #2563eb', boxShadow: '0 8px 25px rgba(37, 99, 235, 0.4)', marginBottom: '12px' }} />
                    ) : (
                      <div style={{ width: '84px', height: '84px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', fontSize: '28px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 25px rgba(37, 99, 235, 0.4)', border: '3px solid #ffffff', marginBottom: '12px' }}>
                        {initials}
                      </div>
                    )}
                    <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                      {userProfile.name} {userProfile.surname}
                    </h2>
                    <p style={{ fontSize: '13px', color: '#64748b', margin: '4px 0 0 0' }}>{userProfile.email}</p>
                    {userProfile.isLocked && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: 'rgba(5, 150, 105, 0.1)', color: '#059669', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '9999px', marginTop: '8px' }}>
                        <ShieldCheck style={{ width: '12px', height: '12px' }} /> Profile Verified & Locked
                      </div>
                    )}
                  </div>

                  {userProfile.isLocked ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '16px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                          <span style={{ color: '#64748b' }}>Full Name:</span>
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>{userProfile.name} {userProfile.surname}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                          <span style={{ color: '#64748b' }}>Location:</span>
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>{userProfile.location}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                          <span style={{ color: '#64748b' }}>Contact Number:</span>
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>{userProfile.contact}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                          <span style={{ color: '#64748b' }}>Email Address:</span>
                          <span style={{ fontWeight: 600, color: '#0f172a' }}>{userProfile.email}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '10px' }}>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            setProfileForm(userProfile);
                            setUserProfile(prev => ({ ...prev, isLocked: false }));
                          }}
                          style={{ flex: 1, padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.3)' }}
                        >
                          <Edit3 style={{ width: '16px', height: '16px' }} /> Edit Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            playClickSound();
                            handleSignOut();
                          }}
                          style={{ padding: '12px 16px', backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                          title="Sign Out"
                        >
                          <LogOut style={{ width: '16px', height: '16px' }} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Name</label>
                          <input
                            type="text"
                            required
                            value={profileForm.name}
                            onChange={(e) => setProfileForm(prev => ({ ...prev, name: e.target.value }))}
                            placeholder="Name"
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Surname</label>
                          <input
                            type="text"
                            required
                            value={profileForm.surname}
                            onChange={(e) => setProfileForm(prev => ({ ...prev, surname: e.target.value }))}
                            placeholder="Surname"
                            style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                          />
                        </div>
                      </div>

                      <div style={{ position: 'relative' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569' }}>Location (Choose 1 or Auto-Detect)</label>
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              handleAutoDetectLocation();
                            }}
                            disabled={isAutoDetecting}
                            style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                          >
                            {isAutoDetecting ? <Loader2 style={{ width: '12px', height: '12px', animation: 'spin 1s linear infinite' }} /> : <Navigation style={{ width: '12px', height: '12px' }} />} Auto-Set Location
                          </button>
                        </div>
                        <input
                          type="text"
                          required
                          value={profileForm.location}
                          onChange={(e) => handleProfileLocationInputChange(e.target.value)}
                          placeholder="Type location or click Auto-Set..."
                          style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                        />
                        {profileLocationSuggestions.length > 0 && (
                          <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', marginTop: '4px', zIndex: 10, boxShadow: '0 10px 25px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                            {profileLocationSuggestions.map((s, idx) => (
                              <div
                                key={idx}
                                onClick={() => {
                                  playClickSound();
                                  setProfileForm(prev => ({ ...prev, location: s.display_name }));
                                  setProfileLocationSuggestions([]);
                                }}
                                style={{ padding: '8px 12px', fontSize: '12px', color: '#1e293b', cursor: 'pointer', borderBottom: idx < profileLocationSuggestions.length - 1 ? '1px solid #f1f5f9' : 'none' }}
                              >
                                📍 {s.display_name}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Contact Information</label>
                        <input
                          type="text"
                          required
                          value={profileForm.contact}
                          onChange={(e) => setProfileForm(prev => ({ ...prev, contact: e.target.value }))}
                          placeholder="Phone or WhatsApp"
                          style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Email Information</label>
                        <input
                          type="email"
                          required
                          value={profileForm.email}
                          onChange={(e) => setProfileForm(prev => ({ ...prev, email: e.target.value }))}
                          placeholder="Email address"
                          style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                        />
                      </div>

                      <button
                        type="submit"
                        onClick={() => playClickSound()}
                        style={{ width: '100%', padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', marginTop: '6px', boxShadow: '0 4px 14px rgba(37, 99, 235, 0.4)' }}
                      >
                        Save Profile & Lock
                      </button>
                    </form>
                  )}

                  {/* MY SERVICES ONLINE / OFFLINE CONTROLS */}
                  <div style={{ marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Briefcase style={{ width: '15px', height: '15px', color: '#2563eb' }} /> My Services ({myServices.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          handleCreateService();
                        }}
                        style={{ backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '4px 10px', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                      >
                        <PlusCircle style={{ width: '12px', height: '12px' }} /> Add
                      </button>
                    </div>
                    {myServices.length === 0 ? (
                      <p style={{ fontSize: '12px', color: '#64748b', margin: 0, textAlign: 'center', padding: '12px', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                        No services listed yet. Create a service to appear on the map and Seekers feed.
                      </p>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {myServices.map(srv => {
                          const isOnline = srv.isOnline !== false;
                          return (
                            <div key={srv.id} style={{ backgroundColor: isOnline ? '#f0fdf4' : '#f8fafc', border: isOnline ? '1px solid #bbf7d0' : '1px solid #e2e8f0', borderRadius: '12px', padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{srv.name}</span>
                                  <span style={{ fontSize: '10px', fontWeight: 700, padding: '2px 7px', borderRadius: '9999px', backgroundColor: '#dbeafe', color: '#1d4ed8', flexShrink: 0 }}>{srv.trade}</span>
                                </div>
                                {srv.description && (
                                  <p style={{ fontSize: '11px', color: '#475569', margin: '4px 0 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{srv.description}</p>
                                )}
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 700, color: isOnline ? '#15803d' : '#64748b', marginTop: '4px' }}>
                                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: isOnline ? '#16a34a' : '#94a3b8' }} />
                                  {isOnline ? 'Online (Visible on Map & Seekers)' : 'Offline (Hidden from Map)'}
                                </span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    handleOpenEditService(srv);
                                  }}
                                  style={{ backgroundColor: '#ffffff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                  title="Edit Service"
                                >
                                  <Edit3 style={{ width: '14px', height: '14px' }} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    setServiceToDelete(srv);
                                  }}
                                  style={{ backgroundColor: '#ffffff', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '8px', padding: '6px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                  title="Delete Service"
                                >
                                  <Trash2 style={{ width: '14px', height: '14px' }} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playClickSound();
                                    handleToggleServiceOnline(srv);
                                  }}
                                  aria-label={isOnline ? 'Turn service off' : 'Turn service on'}
                                  style={{ width: '46px', height: '26px', borderRadius: '9999px', backgroundColor: isOnline ? '#16a34a' : '#94a3b8', border: 'none', padding: '2px', cursor: 'pointer', position: 'relative', flexShrink: 0, transition: 'background-color 0.2s' }}
                                >
                                  <div style={{ width: '22px', height: '22px', borderRadius: '50%', backgroundColor: '#ffffff', transform: isOnline ? 'translateX(20px)' : 'translateX(0)', transition: 'transform 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}

            </div>
          </div>
        )}
      </div>

      {/* FULL SERVICE BOARD MODAL (Shown when clicked on Map or Profile button) */}
      {selectedServiceProfile && (() => {
        const boardService = services.find(s => s.id === selectedServiceProfile.id) || selectedServiceProfile;
        const isBoardOnline = boardService.isOnline !== false;
        const isBoardOwner = Boolean(boardService.userId && boardService.userId === (currentUid || auth.currentUser?.uid));
        return (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)', zIndex: 2500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
            <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '460px', padding: '28px 24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.28)', position: 'relative', textAlign: 'center', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSelectedServiceProfile(null);
                }}
                style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>

              {boardService.providerLogo ? (
                <img src={boardService.providerLogo} alt="Logo" style={{ width: '80px', height: '80px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #2563eb', margin: '0 auto 14px auto', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }} />
              ) : (
                <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', fontSize: '26px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }}>
                  {boardService.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                </div>
              )}

              <h3 style={{ fontSize: '21px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>{boardService.name}</h3>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-block', backgroundColor: '#dbeafe', color: '#1d4ed8', fontSize: '12px', fontWeight: 600, padding: '3px 12px', borderRadius: '9999px' }}>
                  {boardService.trade} Provider
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: isBoardOnline ? '#dcfce7' : '#f1f5f9', color: isBoardOnline ? '#15803d' : '#64748b', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '9999px' }}>
                  <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: isBoardOnline ? '#16a34a' : '#94a3b8' }} />
                  {isBoardOnline ? 'Online' : 'Offline'}
                </span>
              </div>

              {boardService.description && (
                <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px 14px', border: '1px solid #e2e8f0', textAlign: 'left', marginBottom: '12px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', marginBottom: '4px', textTransform: 'uppercase' }}>Service Description</div>
                  <p style={{ fontSize: '13px', color: '#1e293b', margin: 0, lineHeight: 1.5 }}>{boardService.description}</p>
                </div>
              )}

              <div style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '16px', border: '1px solid #e2e8f0', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Work Trade:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{boardService.trade}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Location:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', textAlign: 'right' }}>{boardService.location}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Map Coordinates:</span>
                  <span style={{ fontWeight: 600, color: '#475569', textAlign: 'right' }}>{Number(boardService.lat).toFixed(4)}, {Number(boardService.lng).toFixed(4)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Contact:</span>
                  <span style={{ fontWeight: 600, color: '#059669', textAlign: 'right' }}>{boardService.contact}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Rating:</span>
                  <span style={{ fontWeight: 600, color: '#b45309', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    ⭐ {boardService.rating}
                    {boardService.ratingCount ? ` (${boardService.ratingCount} reviews)` : ' (New)'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '13px' }}>
                  <span style={{ color: '#64748b', flexShrink: 0 }}>Completed GiGs:</span>
                  <span style={{ fontWeight: 600, color: '#059669' }}>{boardService.completedGigs || 0}</span>
                </div>
              </div>

              {boardService.lastRating && (
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '14px', padding: '10px 14px', textAlign: 'left', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: boardService.lastReview ? '4px' : 0 }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, color: '#b45309', textTransform: 'uppercase' }}>Latest Client Review</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                      {[1, 2, 3, 4, 5].map(starNum => (
                        <Star
                          key={starNum}
                          style={{
                            width: '12px',
                            height: '12px',
                            fill: starNum <= (boardService.lastRating || 0) ? '#f59e0b' : 'transparent',
                            color: starNum <= (boardService.lastRating || 0) ? '#f59e0b' : '#cbd5e1'
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  {boardService.lastReview && (
                    <p style={{ fontSize: '12px', color: '#78350f', fontStyle: 'italic', margin: 0 }}>"{boardService.lastReview}"</p>
                  )}
                </div>
              )}

              {/* Owner Controls from Map & App */}
              {isBoardOwner && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px', padding: '12px', borderRadius: '14px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '12px', fontWeight: 700, color: isBoardOnline ? '#166534' : '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Power style={{ width: '14px', height: '14px' }} />
                      {isBoardOnline ? 'Service Status: Online' : 'Service Status: Offline'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleToggleServiceOnline(boardService);
                      }}
                      aria-label={isBoardOnline ? 'Turn service off' : 'Turn service on'}
                      style={{ width: '44px', height: '24px', borderRadius: '9999px', backgroundColor: isBoardOnline ? '#16a34a' : '#94a3b8', border: 'none', padding: '2px', cursor: 'pointer', position: 'relative', transition: 'background-color 0.2s' }}
                    >
                      <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#ffffff', transform: isBoardOnline ? 'translateX(20px)' : 'translateX(0)', transition: 'transform 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        handleOpenEditService(boardService);
                      }}
                      style={{ flex: 1, padding: '9px 12px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      <Edit3 style={{ width: '14px', height: '14px' }} /> Edit Service
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setServiceToDelete(boardService);
                      }}
                      style={{ flex: 1, padding: '9px 12px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '10px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      <Trash2 style={{ width: '14px', height: '14px' }} /> Delete Service
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={!isBoardOnline}
                onClick={() => {
                  playClickSound();
                  setSelectedServiceProfile(null);
                  handleHireService(boardService);
                }}
                style={{ width: '100%', padding: '12px', backgroundColor: isBoardOnline ? '#0f172a' : '#cbd5e1', color: isBoardOnline ? '#ffffff' : '#64748b', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: isBoardOnline ? 'pointer' : 'not-allowed', boxShadow: isBoardOnline ? '0 4px 12px rgba(15, 23, 42, 0.3)' : 'none' }}
              >
                {isBoardOnline ? `Hire ${boardService.name}` : 'Service Currently Offline'}
              </button>
            </div>
          </div>
        );
      })()}

      {/* DELETE SERVICE CONFIRMATION MODAL */}
      {serviceToDelete && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)', zIndex: 2800, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.3)', textAlign: 'center', boxSizing: 'border-box' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
              <Trash2 style={{ width: '28px', height: '28px' }} />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>Delete Service?</h3>
            <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>{serviceToDelete.name}</strong> ({serviceToDelete.trade})? It will be removed from the map and Seekers.
            </p>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                disabled={isDeletingService}
                onClick={() => {
                  playClickSound();
                  setServiceToDelete(null);
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
              >
                Keep Service
              </button>
              <button
                type="button"
                disabled={isDeletingService}
                onClick={() => {
                  playClickSound();
                  handleConfirmDeleteService();
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
              >
                {isDeletingService ? <Loader2 style={{ width: '16px', height: '16px', animation: 'spin 1s linear infinite' }} /> : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT SERVICE MODAL FORM */}
      {createModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: 2600, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '480px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', position: 'relative', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Briefcase style={{ width: '20px', height: '20px', color: '#2563eb' }} /> {editingService ? 'Edit Work Trade Service' : 'Create Work Trade Service'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCreateModalOpen(false);
                  setEditingService(null);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            <form onSubmit={handleCreateServiceSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Work Trade Selection */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Work Trade</label>
                <select
                  value={trade}
                  onChange={(e) => setTrade(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                >
                  {WORK_TRADES.map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              {/* Name or Company Name */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Name or Company Name</label>
                <input
                  type="text"
                  required
                  value={providerName}
                  onChange={(e) => setProviderName(e.target.value)}
                  placeholder="e.g. Apex Electrical Services"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>

              {/* Service Description */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Service Description</label>
                <textarea
                  required
                  maxLength={500}
                  rows={3}
                  value={serviceDescription}
                  onChange={(e) => setServiceDescription(e.target.value)}
                  placeholder="Describe your service, experience, and what you offer..."
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

              {/* Location with Suggestions */}
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Location (City, Area, or Province)</label>
                <input
                  type="text"
                  required
                  value={locationInput}
                  onChange={(e) => handleLocationInputChange(e.target.value)}
                  placeholder="e.g. London, UK or Ontario, Canada"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                />
                {locationSuggestions.length > 0 && (
                  <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', marginTop: '4px', zIndex: 10, boxShadow: '0 10px 25px rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                    {locationSuggestions.map((s, idx) => (
                      <div
                        key={idx}
                        onClick={() => {
                          setLocationInput(s.display_name);
                          setLocationSuggestions([]);
                        }}
                        style={{ padding: '10px 14px', fontSize: '13px', color: '#1e293b', cursor: 'pointer', borderBottom: idx < locationSuggestions.length - 1 ? '1px solid #f1f5f9' : 'none' }}
                      >
                        📍 {s.display_name}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Contact Information */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#475569', marginBottom: '6px' }}>Contact Information</label>
                <input
                  type="text"
                  required
                  value={contactInfo}
                  onChange={(e) => setContactInfo(e.target.value)}
                  placeholder="Phone number, email, or WhatsApp"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isCreating}
                style={{ width: '100%', padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '15px', fontWeight: 700, cursor: 'pointer', marginTop: '8px', boxShadow: '0 4px 14px rgba(37, 99, 235, 0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                {isCreating ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : (editingService ? 'Save Changes' : 'Create Service')}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CONGRATULATIONS SUCCESS POPUP ANIMATION */}
      {successModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 3000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
              <CheckCircle2 style={{ width: '36px', height: '36px' }} />
            </div>
            <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              Congratulations! <Sparkles style={{ width: '20px', height: '20px', color: '#f59e0b' }} />
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 24px 0', lineHeight: 1.5 }}>
              {successMessage}
            </p>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setSuccessModalOpen(false);
                if (successMessage.includes('Verification complete')) {
                  setActiveTab('gigs');
                }
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {/* SETTINGS MODAL */}
      {settingsModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: 2800, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '420px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', position: 'relative', boxSizing: 'border-box' }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', borderBottom: '1px solid #f1f5f9', paddingBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Settings style={{ width: '18px', height: '18px' }} />
                </div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0 }}>Settings</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setSettingsModalOpen(false);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
                title="Close"
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            {/* Sound Effects Toggle Setting */}
            <div style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '16px', border: '1px solid #e2e8f0', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: soundEnabled ? '#dbeafe' : '#f1f5f9', color: soundEnabled ? '#2563eb' : '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                    {soundEnabled ? <Volume2 style={{ width: '20px', height: '20px' }} /> : <VolumeX style={{ width: '20px', height: '20px' }} />}
                  </div>
                  <div>
                    <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', margin: 0 }}>Icon Feature Sounds</h4>
                    <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0 0' }}>Play audio on clicking icon features and buttons</p>
                  </div>
                </div>

                {/* Switch Toggle Button */}
                <button
                  type="button"
                  onClick={handleToggleSound}
                  style={{
                    position: 'relative',
                    width: '50px',
                    height: '28px',
                    borderRadius: '9999px',
                    backgroundColor: soundEnabled ? '#2563eb' : '#cbd5e1',
                    border: 'none',
                    cursor: 'pointer',
                    transition: 'background-color 0.2s',
                    padding: 0,
                    outline: 'none',
                    flexShrink: 0
                  }}
                  title={soundEnabled ? 'Turn sound off' : 'Turn sound on'}
                >
                  <span
                    style={{
                      position: 'absolute',
                      top: '3px',
                      left: soundEnabled ? '25px' : '3px',
                      width: '22px',
                      height: '22px',
                      borderRadius: '50%',
                      backgroundColor: '#ffffff',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                      transition: 'left 0.2s'
                    }}
                  />
                </button>
              </div>

              <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#64748b' }}>
                <span>Current status:</span>
                <span style={{ fontWeight: 700, color: soundEnabled ? '#059669' : '#64748b' }}>
                  {soundEnabled ? '🔊 Sound Enabled' : '🔇 Muted'}
                </span>
              </div>
            </div>

            {/* Account & Verification Status */}
            <div style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '16px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
              <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a', margin: '0 0 10px 0' }}>Account & Verification</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#64748b' }}>Account Email:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a' }}>{userProfile.email || 'Not signed in'}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: '#64748b' }}>Status:</span>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    backgroundColor: userProfile.isVerified ? '#d1fae5' : '#fef3c7',
                    color: userProfile.isVerified ? '#059669' : '#b45309'
                  }}>
                    {userProfile.isVerified ? '✓ Verified Account' : 'Pending Verification'}
                  </span>
                </div>
                {userProfile.isVerified && (
                  <p style={{ margin: '4px 0 0 0', fontSize: '11px', color: '#64748b', lineHeight: 1.4 }}>
                    Your verified profile is remembered. Live selfie is attached as your profile logo.
                  </p>
                )}
              </div>
            </div>

            {/* Done Button */}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setSettingsModalOpen(false);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.2)' }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* WAITING FOR SERVICE ACCEPTANCE CIRCLE LOADING MODAL */}
      {waitingForAccept && hiredService && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 2850, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.4s ease-out', boxSizing: 'border-box' }}>
            {/* Circular Loading Spinner Ring around Service Avatar */}
            <div style={{ position: 'relative', width: '96px', height: '96px', margin: '0 auto 20px auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '4px solid #dbeafe', borderTopColor: '#2563eb', animation: 'spin 1s linear infinite' }} />
              {hiredService.providerLogo ? (
                <img src={hiredService.providerLogo} alt="Service" style={{ width: '74px', height: '74px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #ffffff' }} />
              ) : (
                <div style={{ width: '74px', height: '74px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', fontSize: '22px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {hiredService.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                </div>
              )}
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>
              Request Sent!
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              Waiting for <strong>{hiredService.name}</strong> ({hiredService.trade}) to accept your hire request...
            </p>

            <button
              type="button"
              onClick={() => {
                playClickSound();
                handleOpenCancelModal();
              }}
              style={{ width: '100%', padding: '11px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
            >
              Cancel Request
            </button>
          </div>
        </div>
      )}

      {/* INCOMING HIRE REQUEST MODAL (Shown to Service Provider) */}
      {incomingHireRequest && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', zIndex: 2950, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '400px', padding: '28px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)', animation: 'bounceIn 0.45s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            {incomingHireRequest.clientSelfieUrl ? (
              <img src={incomingHireRequest.clientSelfieUrl} alt="Client" style={{ width: '76px', height: '76px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #2563eb', margin: '0 auto 14px auto', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }} />
            ) : (
              <div style={{ width: '76px', height: '76px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
                <Briefcase style={{ width: '32px', height: '32px' }} />
              </div>
            )}

            <span style={{ display: 'inline-block', backgroundColor: '#dbeafe', color: '#1d4ed8', fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '9999px', marginBottom: '8px' }}>
              New GiG Hire Request
            </span>
            <h3 style={{ fontSize: '19px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              {incomingHireRequest.clientName} wants to hire you!
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0' }}>
              Accept to open GiGs road navigation to the user's destination.
            </p>

            <div style={{ backgroundColor: '#f8fafc', borderRadius: '14px', padding: '12px 14px', border: '1px solid #e2e8f0', textAlign: 'left', marginBottom: '20px', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Service:</span>
                <span style={{ fontWeight: 700, color: '#0f172a' }}>{incomingHireRequest.serviceTrade || incomingHireRequest.serviceName}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                <span style={{ color: '#64748b' }}>Destination:</span>
                <span style={{ fontWeight: 600, color: '#2563eb', textAlign: 'right' }}>{incomingHireRequest.destination}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleDeclineRequest(incomingHireRequest);
                }}
                style={{ flex: 1, padding: '12px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Decline
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleServiceAcceptRequest(incomingHireRequest);
                }}
                style={{ flex: 1.4, padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(5, 150, 105, 0.35)' }}
              >
                Accept & Navigate
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL NAVIGATION MODAL WITH REASON SUGGESTIONS */}
      {cancelModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 2980, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '420px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertCircle style={{ width: '20px', height: '20px', color: '#dc2626' }} /> Cancel Navigation
              </h3>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCancelModalOpen(false);
                }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
              >
                <X style={{ width: '20px', height: '20px' }} />
              </button>
            </div>

            <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 14px 0', lineHeight: 1.5 }}>
              You must provide a reason so the other party is notified. Select a suggestion or write your own:
            </p>

            {/* Reason Suggestions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '14px' }}>
              {(activeHireRequest?.clientId === (currentUid || auth.currentUser?.uid) ? CLIENT_CANCEL_SUGGESTIONS : SERVICE_CANCEL_SUGGESTIONS).map((reason) => {
                const isSelected = selectedCancelReason === reason && !customCancelReason.trim();
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setSelectedCancelReason(reason);
                      setCustomCancelReason('');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: '12px',
                      border: isSelected ? '2px solid #dc2626' : '1px solid #e2e8f0',
                      backgroundColor: isSelected ? '#fef2f2' : '#f8fafc',
                      color: isSelected ? '#b91c1c' : '#1e293b',
                      fontSize: '12px',
                      fontWeight: isSelected ? 700 : 500,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                  >
                    <span>{reason}</span>
                    {isSelected && <Check style={{ width: '14px', height: '14px', color: '#dc2626' }} />}
                  </button>
                );
              })}
            </div>

            {/* Custom Reason Input */}
            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '4px' }}>Or write a custom reason</label>
              <input
                type="text"
                value={customCancelReason}
                onChange={(e) => setCustomCancelReason(e.target.value)}
                placeholder="Type reason here..."
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setCancelModalOpen(false);
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Keep Active
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleConfirmCancelNavigation();
                }}
                style={{ flex: 1, padding: '11px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(220, 38, 38, 0.3)' }}
              >
                Confirm Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCELLATION REASON NOTIFICATION ALERT MODAL */}
      {cancellationAlert && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 3050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '28px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.4s ease-out', boxSizing: 'border-box' }}>
            <div style={{ width: '60px', height: '60px', borderRadius: '50%', backgroundColor: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
              <AlertCircle style={{ width: '32px', height: '32px' }} />
            </div>
            <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>
              Navigation Cancelled
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 14px 0' }}>
              Cancelled by <strong>{cancellationAlert.cancelledBy}</strong>
            </p>
            <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '12px', marginBottom: '20px', fontSize: '13px', color: '#991b1b', fontWeight: 600 }}>
              Reason: "{cancellationAlert.reason}"
            </div>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setCancellationAlert(null);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* GIG COMPLETED & STAR RATING MODAL (USER ONLY) */}
      {ratingModalOpen && activeHireRequest && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 2990, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '400px', padding: '28px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.3)', animation: 'bounceIn 0.4s ease-out', boxSizing: 'border-box' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto' }}>
              <Star style={{ width: '32px', height: '32px', fill: '#f59e0b', color: '#f59e0b' }} />
            </div>
            <h3 style={{ fontSize: '19px', fontWeight: 700, color: '#0f172a', margin: '0 0 6px 0' }}>
              GiG Completed! Rate Service
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 18px 0' }}>
              How was your experience with <strong>{activeHireRequest.serviceName}</strong>? Your star rating will be shown in Seekers.
            </p>

            {/* Interactive 5-Star Selector */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginBottom: '10px' }}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= (hoverRating || selectedRating);
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => {
                      playClickSound();
                      setSelectedRating(star);
                    }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', transform: active ? 'scale(1.12)' : 'scale(1)', transition: 'transform 0.15s' }}
                  >
                    <Star style={{ width: '34px', height: '34px', fill: active ? '#f59e0b' : 'transparent', color: active ? '#f59e0b' : '#cbd5e1' }} />
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#b45309', marginBottom: '16px' }}>
              {selectedRating} / 5 Stars
            </div>

            <textarea
              value={ratingFeedback}
              onChange={(e) => setRatingFeedback(e.target.value)}
              placeholder="Share a quick comment (optional)..."
              rows={2}
              style={{ width: '100%', padding: '10px 12px', borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#f8fafc', color: '#0f172a', outline: 'none', boxSizing: 'border-box', marginBottom: '18px', resize: 'none' }}
            />

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  setRatingModalOpen(false);
                }}
                style={{ flex: 1, padding: '12px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  handleCompleteGigAndRate();
                }}
                style={{ flex: 1.5, padding: '12px', backgroundColor: '#059669', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(5, 150, 105, 0.35)' }}
              >
                Submit Rating
              </button>
            </div>
          </div>
        </div>
      )}

      {/* THANK USER POP-UP ANIMATION MODAL */}
      {thankUserModalOpen && thankUserData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', zIndex: 3100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '380px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)', animation: 'bounceIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{ width: '70px', height: '70px', borderRadius: '50%', backgroundColor: '#d1fae5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
              <ThumbsUp style={{ width: '34px', height: '34px' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginBottom: '12px' }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  style={{
                    width: '22px',
                    height: '22px',
                    fill: s <= thankUserData.rating ? '#f59e0b' : 'transparent',
                    color: s <= thankUserData.rating ? '#f59e0b' : '#cbd5e1',
                    animation: s <= thankUserData.rating ? `starPop 0.45s ease-out ${s * 0.08}s both` : 'none'
                  }}
                />
              ))}
            </div>

            <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              Thank You! <Sparkles style={{ width: '20px', height: '20px', color: '#f59e0b' }} />
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 24px 0', lineHeight: 1.5 }}>
              Thank you for using <strong>{thankUserData.serviceName}</strong> and rating their service {thankUserData.rating} out of 5 stars! Your rating is now live in Seekers.
            </p>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setThankUserModalOpen(false);
                setThankUserData(null);
                setActiveTab('seekers');
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer' }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* SERVICE PROVIDER CONGRATULATIONS POP-UP ANIMATION MODAL */}
      {serviceCongratModalOpen && serviceCongratData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(8px)', zIndex: 3150, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '390px', padding: '32px 24px', textAlign: 'center', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)', animation: 'bounceIn 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275)', boxSizing: 'border-box' }}>
            <div style={{ width: '74px', height: '74px', borderRadius: '50%', backgroundColor: '#fef3c7', color: '#d97706', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px auto', boxShadow: '0 8px 24px rgba(245, 158, 11, 0.3)' }}>
              <Trophy style={{ width: '38px', height: '38px' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '4px', marginBottom: '12px' }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <Star
                  key={s}
                  style={{
                    width: '24px',
                    height: '24px',
                    fill: s <= serviceCongratData.rating ? '#f59e0b' : 'transparent',
                    color: s <= serviceCongratData.rating ? '#f59e0b' : '#cbd5e1',
                    animation: s <= serviceCongratData.rating ? `starPop 0.45s ease-out ${s * 0.08}s both` : 'none'
                  }}
                />
              ))}
            </div>

            <h3 style={{ fontSize: '21px', fontWeight: 800, color: '#0f172a', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              Congratulations! <Award style={{ width: '22px', height: '22px', color: '#f59e0b' }} />
            </h3>
            <p style={{ fontSize: '14px', color: '#475569', margin: '0 0 14px 0', lineHeight: 1.5 }}>
              You completed a GiG for <strong>{serviceCongratData.clientName}</strong> and received a <strong>{serviceCongratData.rating}-star rating</strong>! It is now visible on your service in Seekers.
            </p>
            {serviceCongratData.comment && (
              <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '10px 12px', marginBottom: '18px', fontSize: '12px', color: '#78350f', fontStyle: 'italic' }}>
                "{serviceCongratData.comment}"
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setServiceCongratModalOpen(false);
                setServiceCongratData(null);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 14px rgba(37, 99, 235, 0.35)' }}
            >
              Awesome!
            </button>
          </div>
        </div>
      )}

      {/* FIXED SMALL WHITE BOTTOM NAVIGATION BAR WITH BLACK ICONS */}
      <nav style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: '56px', backgroundColor: '#ffffff', borderTop: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-around', zIndex: 1000, boxShadow: '0 -4px 20px rgba(0,0,0,0.08)' }}>
        {/* Seekers Tab */}
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setActiveTab('seekers');
          }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', color: activeTab === 'seekers' ? '#000000' : '#475569', transition: 'color 0.2s', padding: '4px 16px' }}
        >
          <Users style={{ width: '18px', height: '18px', color: '#000000' }} />
          <span style={{ fontSize: '10px', fontWeight: 600, color: '#000000', letterSpacing: '0.01em' }}>Seekers</span>
        </button>

        {/* GiGs Tab (Map Icon) */}
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setActiveTab('gigs');
          }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', color: activeTab === 'gigs' ? '#000000' : '#475569', transition: 'color 0.2s', padding: '4px 16px' }}
        >
          <Map style={{ width: '18px', height: '18px', color: '#000000' }} />
          <span style={{ fontSize: '10px', fontWeight: 600, color: '#000000', letterSpacing: '0.01em' }}>GiGs</span>
        </button>

        {/* Profile Tab */}
        <button
          type="button"
          onClick={() => {
            playClickSound();
            setActiveTab('profile');
          }}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', color: activeTab === 'profile' ? '#000000' : '#475569', transition: 'color 0.2s', padding: '4px 16px' }}
        >
          <UserIcon style={{ width: '18px', height: '18px', color: '#000000' }} />
          <span style={{ fontSize: '10px', fontWeight: 600, color: '#000000', letterSpacing: '0.01em' }}>Profile</span>
        </button>
      </nav>
    </div>
  );
}
