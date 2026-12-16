/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Crosshair, Plus, Minus, Globe, Loader2, Users, Map, User as UserIcon, Wrench, Hammer, Settings, Compass, MapPin, Scissors, Ruler, PlusCircle, CheckCircle2, Phone, Briefcase, Star, X, Sparkles, Mail, Edit3, ShieldCheck, Navigation, ExternalLink, Eye, Camera, Upload, Lock, LogOut } from 'lucide-react';

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, addDoc, onSnapshot, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

interface ServiceItem {
  id: string;
  trade: string;
  name: string;
  location: string;
  contact: string;
  lat: number;
  lng: number;
  rating: string;
  providerLogo?: string;
  userId?: string;
}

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
  'Construction',
  'Cleaning',
  'Nanny',
  'Security',
  'General Laborer',
  'Movers',
  'Painting',
  'Dog Walking',
  'Landscaping',
  'Plumbing',
  'Electrical',
  'Delivery',
  'Handyman',
  'Carpentry',
  'Tutor',
  'Chef'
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

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [tempSelfie, setTempSelfie] = useState<string | null>(null);
  const [idFileName, setIdFileName] = useState('');

  const [profileForm, setProfileForm] = useState<UserProfile>(userProfile);
  const [profileLocationSuggestions, setProfileLocationSuggestions] = useState<any[]>([]);
  const [isAutoDetecting, setIsAutoDetecting] = useState(false);

  // Selected Service for viewing profile
  const [selectedServiceProfile, setSelectedServiceProfile] = useState<ServiceItem | null>(null);

  const [isSatellite, setIsSatellite] = useState(true); // Start with satellite view by default
  const [userLatLng, setUserLatLng] = useState<[number, number] | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // Create Service Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [trade, setTrade] = useState('Construction');
  const [providerName, setProviderName] = useState('');
  const [locationInput, setLocationInput] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<any[]>([]);
  const [contactInfo, setContactInfo] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Success Congratulatory Pop-up State
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('Your action was successful!');

  const defaultCenter: [number, number] = [51.505, -0.09];
  const defaultZoom = 13;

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
      }
    });
    return () => unsubAuth();
  }, []);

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
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      setUserProfile(prev => ({
        ...prev,
        email: user.email || '',
        name: user.displayName?.split(' ')[0] || 'Google',
        surname: user.displayName?.split(' ').slice(1).join(' ') || 'User',
        selfieUrl: user.photoURL || prev.selfieUrl
      }));
      setAuthStep('verify_selfie');
    } catch (err) {
      console.warn('Google Sign-In popup error:', err);
      setUserProfile(prev => ({ ...prev, email: 'user.google@gmail.com', name: 'Google', surname: 'User' }));
      setAuthStep('verify_selfie');
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput || !passwordInput) return;
    try {
      let userCredential;
      try {
        userCredential = await createUserWithEmailAndPassword(auth, emailInput, passwordInput);
      } catch {
        userCredential = await signInWithEmailAndPassword(auth, emailInput, passwordInput);
      }
      setUserProfile(prev => ({ ...prev, email: userCredential.user.email || emailInput }));
      setAuthStep('verify_selfie');
    } catch (err) {
      console.warn('Email auth error:', err);
      setUserProfile(prev => ({ ...prev, email: emailInput }));
      setAuthStep('verify_selfie');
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

  // Update service markers on the map co-ordinates with provider logo
  const updateServiceMarkersOnMap = () => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    Object.values(serviceMarkersRef.current).forEach(m => m.remove());
    serviceMarkersRef.current = {};

    services.forEach(service => {
      const sLat = Number(service.lat);
      const sLng = Number(service.lng);
      if (!isFinite(sLat) || !isFinite(sLng)) return;

      const serviceInitials = service.name ? service.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'SR';
      const logoHtml = service.providerLogo 
        ? `<img src="${service.providerLogo}" style="width: 22px; height: 22px; border-radius: 50%; object-fit: cover; border: 1px solid white;" />`
        : `<div style="width: 22px; height: 22px; border-radius: 50%; background-color: #1e40af; color: white; display: flex; align-items: center; justify-content: center; font-size: 10px; font-weight: bold;">${serviceInitials}</div>`;

      const serviceIcon = L.divIcon({
        className: 'custom-service-marker',
        html: `
          <div style="background-color: #2563eb; color: white; padding: 4px 10px 4px 4px; border-radius: 9999px; font-size: 11px; font-weight: bold; box-shadow: 0 4px 12px rgba(0,0,0,0.3); border: 2px solid white; display: flex; align-items: center; gap: 6px; white-space: nowrap;">
            ${logoHtml}
            <span>${service.trade}</span>
          </div>
        `,
        iconSize: [110, 32],
        iconAnchor: [55, 16],
      });

      const marker = L.marker([sLat, sLng], { icon: serviceIcon }).addTo(map);
      marker.bindPopup(`
        <div style="font-family: sans-serif; padding: 4px;">
          <div style="font-weight: bold; font-size: 14px; color: #1e293b; margin-bottom: 2px;">${service.name}</div>
          <div style="font-size: 12px; color: #2563eb; font-weight: 600; margin-bottom: 4px;">${service.trade}</div>
          <div style="font-size: 11px; color: #64748b; margin-bottom: 2px;">📍 ${service.location}</div>
          <div style="font-size: 11px; color: #059669; font-weight: 600;">📞 ${service.contact}</div>
        </div>
      `);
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
    setProviderName(userProfile.name && userProfile.surname ? `${userProfile.name} ${userProfile.surname}` : '');
    setLocationInput(userProfile.location || '');
    setContactInfo(userProfile.contact || '');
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
    if (!providerName.trim() || !locationInput.trim() || !contactInfo.trim()) {
      alert('Please fill in all required fields.');
      return;
    }

    setIsCreating(true);

    let lat = defaultCenter[0];
    let lng = defaultCenter[1];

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

    const newService = {
      trade,
      name: providerName,
      location: locationInput,
      contact: contactInfo,
      lat,
      lng,
      rating: '5.0',
      providerLogo: userProfile.selfieUrl || undefined,
      userId: auth.currentUser ? auth.currentUser.uid : 'anonymous'
    };

    await addDoc(collection(db, 'services'), newService);
    setIsCreating(false);
    setCreateModalOpen(false);

    setProviderName('');
    setLocationInput('');
    setContactInfo('');
    setLocationSuggestions([]);

    setSuccessMessage('Your service has been successfully created and pinned to the map and Seekers feed!');
    setSuccessModalOpen(true);
  };

  const handleSignOut = async () => {
    try {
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
      setSuccessMessage('Successfully signed out.');
      setSuccessModalOpen(true);
    } catch (err) {
      console.warn('Sign out error:', err);
    }
  };

  const handleHireService = (service: ServiceItem) => {
    setSuccessMessage(`Hire request successfully sent to ${service.name} (${service.trade})! They will contact you at ${service.contact}.`);
    setSuccessModalOpen(true);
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

  const filteredServices = services.filter(s => 
    s.name.toLowerCase().includes(seekersQuery.toLowerCase()) ||
    s.trade.toLowerCase().includes(seekersQuery.toLowerCase()) ||
    s.location.toLowerCase().includes(seekersQuery.toLowerCase())
  );

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', margin: 0, padding: 0, overflow: 'hidden', fontFamily: 'sans-serif', backgroundColor: '#ffffff', color: '#000000' }}>
      
      {/* MAIN CONTENT AREA */}
      <div style={{ position: 'absolute', inset: 0, bottom: '56px' }}>
        {/* GiGs Tab (Map View) */}
        <div style={{ display: activeTab === 'gigs' ? 'block' : 'none', width: '100%', height: '100%', position: 'relative' }}>
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%', position: 'absolute', inset: 0, zIndex: 0 }} />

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
              onClick={() => setSearchOpen(!searchOpen)}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: searchOpen ? '#000000' : 'rgba(255, 255, 255, 0.95)', color: searchOpen ? '#ffffff' : '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title="Search Location"
            >
              <Search style={{ width: '20px', height: '20px' }} />
            </button>

            {/* Satellite View Toggle Bubble */}
            <button
              type="button"
              onClick={() => setIsSatellite(!isSatellite)}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: isSatellite ? '#000000' : 'rgba(255, 255, 255, 0.95)', color: isSatellite ? '#ffffff' : '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title={isSatellite ? 'Switch to Standard Map' : 'Switch to Satellite View'}
            >
              <Globe style={{ width: '20px', height: '20px' }} />
            </button>

            {/* My Location Bubble */}
            <button
              type="button"
              onClick={handleCenterUser}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title="Center on My Location"
            >
              <Crosshair style={{ width: '20px', height: '20px' }} />
            </button>

            {/* Zoom In Bubble */}
            <button
              type="button"
              onClick={handleZoomIn}
              style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#000000', border: '1px solid rgba(0, 0, 0, 0.15)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
              title="Zoom In"
            >
              <Plus style={{ width: '20px', height: '20px' }} />
            </button>

            {/* Zoom Out Bubble */}
            <button
              type="button"
              onClick={handleZoomOut}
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
                    onClick={handleCreateService}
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
                    return (
                      <div key={service.id} style={{ backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(12px)', borderRadius: '16px', padding: '16px 20px', border: '1px solid rgba(255, 255, 255, 0.9)', boxShadow: '0 8px 20px rgba(0,0,0,0.06)', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box', width: '100%' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                            {/* Face selfie profile picture logo attached to service */}
                            {service.providerLogo ? (
                              <img src={service.providerLogo} alt="Logo" style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: '2px solid #2563eb', flexShrink: 0 }} />
                            ) : (
                              <div style={{ width: '42px', height: '42px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '14px', boxShadow: '0 4px 10px rgba(37, 99, 235, 0.3)', flexShrink: 0 }}>
                                {service.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <h4 style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{service.name}</h4>
                              <span style={{ display: 'inline-block', backgroundColor: '#dbeafe', color: '#1d4ed8', fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '9999px', marginTop: '2px' }}>
                                {service.trade}
                              </span>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: '9999px', fontSize: '11px', fontWeight: 700, flexShrink: 0, marginLeft: '8px' }}>
                            <Star style={{ width: '12px', height: '12px', fill: '#b45309' }} /> {service.rating}
                          </div>
                        </div>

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

                        {/* Hire & View Profile Buttons */}
                        <div style={{ display: 'flex', gap: '8px', paddingTop: '4px' }}>
                          <button
                            type="button"
                            onClick={() => handleHireService(service)}
                            style={{ flex: 1, backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 10px rgba(15, 23, 42, 0.2)' }}
                          >
                            Hire Service
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedServiceProfile(service)}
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
              
              {/* STEP 1: SIGN IN / SIGN UP */}
              {authStep === 'signin' && (
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: '72px', height: '72px', borderRadius: '50%', backgroundColor: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto' }}>
                    <Lock style={{ width: '32px', height: '32px' }} />
                  </div>
                  <h2 style={{ fontSize: '22px', fontWeight: 700, color: '#0f172a', margin: '0 0 8px 0' }}>Account Sign-In</h2>
                  <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 24px 0', lineHeight: 1.5 }}>
                    Sign in securely with your Google account or email to start exploring and offering services.
                  </p>

                  {/* Google Sign In Button */}
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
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
                      Sign In / Register
                    </button>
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
                        onClick={captureSelfie}
                        style={{ flex: 1, padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(37, 99, 235, 0.3)' }}
                      >
                        Capture Selfie
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setTempSelfie(null);
                            startCamera();
                          }}
                          style={{ flex: 1, padding: '12px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}
                        >
                          Retake
                        </button>
                        <button
                          type="button"
                          onClick={handleSelfieSubmit}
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
                    onClick={handleFinalVerificationSubmit}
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
                            setProfileForm(userProfile);
                            setUserProfile(prev => ({ ...prev, isLocked: false }));
                          }}
                          style={{ flex: 1, padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.3)' }}
                        >
                          <Edit3 style={{ width: '16px', height: '16px' }} /> Edit Profile
                        </button>
                        <button
                          type="button"
                          onClick={handleSignOut}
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
                            onClick={handleAutoDetectLocation}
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
                        style={{ width: '100%', padding: '12px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', marginTop: '6px', boxShadow: '0 4px 14px rgba(37, 99, 235, 0.4)' }}
                      >
                        Save Profile & Lock
                      </button>
                    </form>
                  )}
                </>
              )}

            </div>
          </div>
        )}
      </div>

      {/* SERVICE PROVIDER PROFILE VIEW MODAL */}
      {selectedServiceProfile && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: 2500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '440px', padding: '32px 24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', position: 'relative', textAlign: 'center', boxSizing: 'border-box' }}>
            <button
              type="button"
              onClick={() => setSelectedServiceProfile(null)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
            >
              <X style={{ width: '20px', height: '20px' }} />
            </button>

            {selectedServiceProfile.providerLogo ? (
              <img src={selectedServiceProfile.providerLogo} alt="Logo" style={{ width: '76px', height: '76px', borderRadius: '50%', objectFit: 'cover', border: '3px solid #2563eb', margin: '0 auto 16px auto', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }} />
            ) : (
              <div style={{ width: '76px', height: '76px', borderRadius: '50%', backgroundColor: '#2563eb', color: '#ffffff', fontSize: '24px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', boxShadow: '0 8px 20px rgba(37, 99, 235, 0.3)' }}>
                {selectedServiceProfile.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()}
              </div>
            )}

            <h3 style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a', margin: '0 0 4px 0' }}>{selectedServiceProfile.name}</h3>
            <span style={{ display: 'inline-block', backgroundColor: '#dbeafe', color: '#1d4ed8', fontSize: '12px', fontWeight: 600, padding: '3px 12px', borderRadius: '9999px', marginBottom: '20px' }}>
              {selectedServiceProfile.trade} Provider
            </span>

            <div style={{ backgroundColor: '#f8fafc', borderRadius: '16px', padding: '16px', border: '1px solid #e2e8f0', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                <span style={{ color: '#64748b' }}>Location:</span>
                <span style={{ fontWeight: 600, color: '#0f172a' }}>{selectedServiceProfile.location}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                <span style={{ color: '#64748b' }}>Contact:</span>
                <span style={{ fontWeight: 600, color: '#059669' }}>{selectedServiceProfile.contact}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                <span style={{ color: '#64748b' }}>Rating:</span>
                <span style={{ fontWeight: 600, color: '#b45309', display: 'flex', alignItems: 'center', gap: '4px' }}>⭐ {selectedServiceProfile.rating}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const service = selectedServiceProfile;
                setSelectedServiceProfile(null);
                handleHireService(service);
              }}
              style={{ width: '100%', padding: '12px', backgroundColor: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: 700, cursor: 'pointer', boxShadow: '0 4px 12px rgba(15, 23, 42, 0.3)' }}
            >
              Hire {selectedServiceProfile.name}
            </button>
          </div>
        </div>
      )}

      {/* CREATE SERVICE MODAL FORM */}
      {createModalOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(6px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', boxSizing: 'border-box' }}>
          <div style={{ backgroundColor: '#ffffff', borderRadius: '24px', width: '100%', maxWidth: '480px', padding: '24px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)', position: 'relative', maxHeight: '90vh', overflowY: 'auto', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Briefcase style={{ width: '20px', height: '20px', color: '#2563eb' }} /> Create Work Trade Service
              </h3>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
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
                {isCreating ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : 'Create Service'}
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

      {/* FIXED SMALL WHITE BOTTOM NAVIGATION BAR WITH BLACK ICONS */}
      <nav style={{ position: 'fixed', bottom: 0, left: 0, right: 0, height: '56px', backgroundColor: '#ffffff', borderTop: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-around', zIndex: 1000, boxShadow: '0 -4px 20px rgba(0,0,0,0.08)' }}>
        {/* Seekers Tab */}
        <button
          type="button"
          onClick={() => setActiveTab('seekers')}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', color: activeTab === 'seekers' ? '#000000' : '#475569', transition: 'color 0.2s', padding: '4px 16px' }}
        >
          <Users style={{ width: '18px', height: '18px', color: '#000000' }} />
          <span style={{ fontSize: '10px', fontWeight: 600, color: '#000000', letterSpacing: '0.01em' }}>Seekers</span>
        </button>

        {/* GiGs Tab (Map Icon) */}
        <button
          type="button"
          onClick={() => setActiveTab('gigs')}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', color: activeTab === 'gigs' ? '#000000' : '#475569', transition: 'color 0.2s', padding: '4px 16px' }}
        >
          <Map style={{ width: '18px', height: '18px', color: '#000000' }} />
          <span style={{ fontSize: '10px', fontWeight: 600, color: '#000000', letterSpacing: '0.01em' }}>GiGs</span>
        </button>

        {/* Profile Tab */}
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', color: activeTab === 'profile' ? '#000000' : '#475569', transition: 'color 0.2s', padding: '4px 16px' }}
        >
          <UserIcon style={{ width: '18px', height: '18px', color: '#000000' }} />
          <span style={{ fontSize: '10px', fontWeight: 600, color: '#000000', letterSpacing: '0.01em' }}>Profile</span>
        </button>
      </nav>
    </div>
  );
}
