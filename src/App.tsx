/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Search, Crosshair, Plus, Minus, Globe, Loader2, X } from 'lucide-react';

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [isSatellite, setIsSatellite] = useState(false);
  const [userLatLng, setUserLatLng] = useState<[number, number] | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const defaultCenter: [number, number] = [51.505, -0.09];
  const defaultZoom = 13;

  // Initialize Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        zoomControl: false,
        attributionControl: false, // Hide Leaflet OSM contributors attribution
      }).setView(defaultCenter, defaultZoom);

      // Default OpenStreetMap tiles (zero API costs)
      const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        subdomains: ['a', 'b', 'c'],
      }).addTo(map);

      tileLayerRef.current = tileLayer;
      mapInstanceRef.current = map;
    }

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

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
    <div style={{ position: 'relative', width: '100vw', height: '100vh', margin: 0, padding: 0, overflow: 'hidden', fontFamily: 'sans-serif' }}>
      {/* Map Container */}
      <div ref={mapContainerRef} style={{ width: '100%', height: '100%', position: 'absolute', inset: 0, zIndex: 0 }} />

      {/* Collapsible Search Bar Popup with Small Icon Inside */}
      {searchOpen && (
        <div style={{ position: 'absolute', top: '16px', left: '50%', transform: 'translateX(-50%)', zIndex: 1000, width: '90%', maxWidth: '480px' }}>
          <form onSubmit={handleSearchSubmit} style={{ display: 'flex', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(12px)', borderRadius: '9999px', padding: '8px 12px 8px 16px', boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.2), 0 8px 10px -6px rgba(0, 0, 0, 0.2)', border: '1px solid rgba(255, 255, 255, 0.8)' }}>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search area, address, city, or province..."
              autoFocus
              style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '14px', color: '#1e293b' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', marginRight: '6px', color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                title="Clear"
              >
                <X style={{ width: '16px', height: '16px' }} />
              </button>
            )}
            <button
              type="submit"
              disabled={isSearching}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'transform 0.2s' }}
              title="Search"
            >
              {isSearching ? <Loader2 style={{ width: '18px', height: '18px', animation: 'spin 1s linear infinite' }} /> : <Search style={{ width: '18px', height: '18px' }} />}
            </button>
            <div style={{ width: '1px', height: '20px', backgroundColor: '#e2e8f0', margin: '0 6px' }} />
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '6px', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              title="Close"
            >
              <X style={{ width: '18px', height: '18px' }} />
            </button>
          </form>
        </div>
      )}

      {/* Bottom Right Floating Bubbles for Search, Satellite, Location, and Zoom */}
      <div style={{ position: 'absolute', bottom: '24px', right: '24px', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {/* Search Toggle Bubble */}
        <button
          type="button"
          onClick={() => setSearchOpen(!searchOpen)}
          style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: searchOpen ? '#2563eb' : 'rgba(255, 255, 255, 0.95)', color: searchOpen ? '#ffffff' : '#1e293b', border: '1px solid rgba(255, 255, 255, 0.8)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
          title="Search Location"
        >
          <Search style={{ width: '20px', height: '20px' }} />
        </button>

        {/* Satellite View Toggle Bubble */}
        <button
          type="button"
          onClick={() => setIsSatellite(!isSatellite)}
          style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: isSatellite ? '#2563eb' : 'rgba(255, 255, 255, 0.95)', color: isSatellite ? '#ffffff' : '#1e293b', border: '1px solid rgba(255, 255, 255, 0.8)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
          title={isSatellite ? 'Switch to Standard Map' : 'Switch to Satellite View'}
        >
          <Globe style={{ width: '20px', height: '20px' }} />
        </button>

        {/* My Location Bubble */}
        <button
          type="button"
          onClick={handleCenterUser}
          style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#2563eb', border: '1px solid rgba(255, 255, 255, 0.8)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
          title="Center on My Location"
        >
          <Crosshair style={{ width: '20px', height: '20px' }} />
        </button>

        {/* Zoom In Bubble */}
        <button
          type="button"
          onClick={handleZoomIn}
          style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#1e293b', border: '1px solid rgba(255, 255, 255, 0.8)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
          title="Zoom In"
        >
          <Plus style={{ width: '20px', height: '20px' }} />
        </button>

        {/* Zoom Out Bubble */}
        <button
          type="button"
          onClick={handleZoomOut}
          style={{ width: '46px', height: '46px', borderRadius: '50%', backgroundColor: 'rgba(255, 255, 255, 0.95)', color: '#1e293b', border: '1px solid rgba(255, 255, 255, 0.8)', boxShadow: '0 6px 20px rgba(0, 0, 0, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s' }}
          title="Zoom Out"
        >
          <Minus style={{ width: '20px', height: '20px' }} />
        </button>
      </div>
    </div>
  );
}
