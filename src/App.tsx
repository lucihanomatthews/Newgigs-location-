/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Crosshair, Plus, Minus, Globe, Loader2, X, Users, Map, User as UserIcon, Wrench, Hammer, Settings, Compass, MapPin, Scissors, Ruler } from 'lucide-react';

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const [activeTab, setActiveTab] = useState<'seekers' | 'gigs' | 'profile'>('gigs');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isSatellite, setIsSatellite] = useState(true); // Start with satellite view by default
  const [userLatLng, setUserLatLng] = useState<[number, number] | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const defaultCenter: [number, number] = [51.505, -0.09];
  const defaultZoom = 13;

  // Initialize Map when GiGs tab is active
  useEffect(() => {
    if (activeTab !== 'gigs') return;

    // Small timeout to allow container DOM node to render
    const timer = setTimeout(() => {
      if (!mapContainerRef.current) return;

      if (!mapInstanceRef.current) {
        const map = L.map(mapContainerRef.current, {
          zoomControl: false,
          attributionControl: false,
        }).setView(defaultCenter, defaultZoom);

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
      }
    }, 50);

    return () => clearTimeout(timer);
  }, [activeTab]);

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

  // Geolocation tracking
  useEffect(() => {
    if (!navigator.geolocation) return;

    const updateMapMarker = (lat: number, lng: number, accuracy: number, panTo = false) => {
      if (!mapInstanceRef.current) return;

      const map = mapInstanceRef.current;
      const latLng: [number, number] = [lat, lng];
      setUserLatLng(latLng);

      const customIcon = L.divIcon({
        className: 'custom-user-location-marker',
        html: `
          <div style="position: relative; display: flex; align-items: center; justify-content: center; width: 32px; height: 32px;">
            <div style="position: absolute; width: 32px; height: 32px; background-color: #3b82f6; border-radius: 50%; opacity: 0.3; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
            <div style="width: 20px; height: 20px; background-color: #2563eb; border: 2px solid #ffffff; border-radius: 50%; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;">
              <div style="width: 6px; height: 6px; background-color: #ffffff; border-radius: 50%;"></div>
            </div>
          </div>
        `,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });

      if (markerRef.current) {
        markerRef.current.setLatLng(latLng);
      } else {
        const marker = L.marker(latLng, { icon: customIcon }).addTo(map);
        marker.bindPopup('<b>Your Location</b>');
        markerRef.current = marker;
      }

      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setLatLng(latLng);
        accuracyCircleRef.current.setRadius(accuracy);
      } else {
        const circle = L.circle(latLng, {
          radius: accuracy,
          color: '#3b82f6',
          fillColor: '#3b82f6',
          fillOpacity: 0.15,
          weight: 1,
        }).addTo(map);
        accuracyCircleRef.current = circle;
      }

      if (panTo) {
        map.flyTo(latLng, 16, { animate: true, duration: 1.5 });
      }
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updateMapMarker(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, true);
      },
      (err) => {
        console.warn('Geolocation error:', err.message);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
    );

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        updateMapMarker(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, false);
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
        const latLng: [number, number] = [parseFloat(lat), parseFloat(lon)];
        
        mapInstanceRef.current.flyTo(latLng, 16, { animate: true, duration: 1.5 });

        // Drop a temporary marker for searched location
        const searchMarker = L.marker(latLng).addTo(mapInstanceRef.current);
        searchMarker.bindPopup(`<b>${display_name}</b>`).openPopup();
        setSearchOpen(false);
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
    if (userLatLng && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo(userLatLng, 16, { animate: true, duration: 1.5 });
      if (markerRef.current) {
        markerRef.current.openPopup();
      }
    } else {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const latLng: [number, number] = [pos.coords.latitude, pos.coords.longitude];
          setUserLatLng(latLng);
          if (mapInstanceRef.current) {
            mapInstanceRef.current.flyTo(latLng, 16, { animate: true, duration: 1.5 });
          }
        },
        () => {
          alert('Unable to retrieve your current location.');
        },
        { enableHighAccuracy: true }
      );
    }
  };

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', margin: 0, padding: 0, overflow: 'hidden', fontFamily: 'sans-serif', backgroundColor: '#ffffff', color: '#000000' }}>
      
      {/* MAIN CONTENT AREA */}
      <div style={{ position: 'absolute', inset: 0, bottom: '56px' }}>
        {/* GiGs Tab (Map View) */}
        <div style={{ display: activeTab === 'gigs' ? 'block' : 'none', width: '100%', height: '100%', position: 'relative' }}>
          <div ref={mapContainerRef} style={{ width: '100%', height: '100%', position: 'absolute', inset: 0, zIndex: 0 }} />

          {/* Collapsible Search Bar Popup with Small Icon Inside */}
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
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', marginRight: '6px', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    title="Clear"
                  >
                    <X style={{ width: '16px', height: '16px' }} />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSearching}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'transform 0.2s' }}
                  title="Search"
                >
                  {isSearching ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : <Search style={{ width: '18px', height: '18px' }} />}
                </button>
                <div style={{ width: '1px', height: '20px', backgroundColor: '#e2e8f0', margin: '0 6px' }} />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#000000', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  title="Close"
                >
                  <X style={{ width: '18px', height: '18px' }} />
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

        {/* Seekers Tab - Wallpaper with Blurred Floating Tools */}
        {activeTab === 'seekers' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden', backgroundColor: '#f1f5f9' }}>
            {/* Background Gradient Wallpaper */}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #e2e8f0 0%, #cbd5e1 50%, #94a3b8 100%)', zIndex: 0 }} />
            
            {/* Floating Blurred Random Tools */}
            <div style={{ position: 'absolute', top: '10%', left: '15%', filter: 'blur(8px)', opacity: 0.35, transform: 'rotate(-15deg)', zIndex: 1 }}>
              <Wrench style={{ width: '96px', height: '96px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', top: '60%', left: '75%', filter: 'blur(10px)', opacity: 0.3, transform: 'rotate(25deg)', zIndex: 1 }}>
              <Hammer style={{ width: '110px', height: '110px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', top: '25%', right: '15%', filter: 'blur(7px)', opacity: 0.3, transform: 'rotate(45deg)', zIndex: 1 }}>
              <Settings style={{ width: '80px', height: '80px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', bottom: '15%', left: '20%', filter: 'blur(9px)', opacity: 0.3, transform: 'rotate(-30deg)', zIndex: 1 }}>
              <Compass style={{ width: '100px', height: '100px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', top: '45%', left: '45%', filter: 'blur(12px)', opacity: 0.25, transform: 'rotate(10deg)', zIndex: 1 }}>
              <Ruler style={{ width: '120px', height: '120px', color: '#0f172a' }} />
            </div>
            <div style={{ position: 'absolute', top: '15%', left: '60%', filter: 'blur(6px)', opacity: 0.35, transform: 'rotate(-45deg)', zIndex: 1 }}>
              <Scissors style={{ width: '70px', height: '70px', color: '#0f172a' }} />
            </div>

            {/* Empty Foreground Center Content */}
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
              <div style={{ textAlign: 'center', padding: '24px', backgroundColor: 'rgba(255, 255, 255, 0.75)', backdropFilter: 'blur(16px)', borderRadius: '24px', boxShadow: '0 20px 40px rgba(0,0,0,0.1)', border: '1px solid rgba(255, 255, 255, 0.9)' }}>
                <Users style={{ width: '48px', height: '48px', color: '#000000', margin: '0 auto 12px auto' }} />
                <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#000000', margin: '0 0 4px 0' }}>Seekers</h2>
                <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>Explore tools and community seekers</p>
              </div>
            </div>
          </div>
        )}

        {/* Profile Tab - Wallpaper with Blurred Floating Tools */}
        {activeTab === 'profile' && (
          <div style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden', backgroundColor: '#f1f5f9' }}>
            {/* Background Gradient Wallpaper */}
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #cbd5e1 0%, #94a3b8 50%, #64748b 100%)', zIndex: 0 }} />
            
            {/* Floating Blurred Random Tools */}
            <div style={{ position: 'absolute', top: '15%', right: '20%', filter: 'blur(8px)', opacity: '0.35', transform: 'rotate(20deg)', zIndex: 1 }}>
              <MapPin style={{ width: '100px', height: '100px', color: '#ffffff' }} />
            </div>
            <div style={{ position: 'absolute', bottom: '20%', left: '15%', filter: 'blur(10px)', opacity: '0.3', transform: 'rotate(-20deg)', zIndex: 1 }}>
              <Settings style={{ width: '90px', height: '90px', color: '#ffffff' }} />
            </div>
            <div style={{ position: 'absolute', top: '50%', left: '25%', filter: 'blur(9px)', opacity: '0.3', transform: 'rotate(15deg)', zIndex: 1 }}>
              <Wrench style={{ width: '85px', height: '85px', color: '#ffffff' }} />
            </div>
            <div style={{ position: 'absolute', top: '20%', left: '15%', filter: 'blur(11px)', opacity: '0.25', transform: 'rotate(-35deg)', zIndex: 1 }}>
              <Hammer style={{ width: '110px', height: '110px', color: '#ffffff' }} />
            </div>

            {/* Empty Foreground Center Content */}
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2 }}>
              <div style={{ textAlign: 'center', padding: '24px', backgroundColor: 'rgba(255, 255, 255, 0.75)', backdropFilter: 'blur(16px)', borderRadius: '24px', boxShadow: '0 20px 40px rgba(0,0,0,0.1)', border: '1px solid rgba(255, 255, 255, 0.9)' }}>
                <UserIcon style={{ width: '48px', height: '48px', color: '#000000', margin: '0 auto 12px auto' }} />
                <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#000000', margin: '0 0 4px 0' }}>Profile</h2>
                <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>User account & preferences</p>
              </div>
            </div>
          </div>
        )}
      </div>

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
