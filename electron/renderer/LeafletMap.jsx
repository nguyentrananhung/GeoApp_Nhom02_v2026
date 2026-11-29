import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const backgroundKey = 'geoapp.map-background';

export function useMapBackground() {
  const [onlineMap, setOnlineMap] = useState(() => {
    try {
      const saved = localStorage.getItem(backgroundKey);
      if (saved === 'osm' || saved === 'grid') return saved === 'osm';
    } catch {
      // Fall back to the platform default when storage is unavailable.
    }
    return window.geoappPlatform === 'linux';
  });
  const [tileError, setTileError] = useState(false);

  function toggleBackground() {
    setOnlineMap(!onlineMap);
    setTileError(false);
    try {
      localStorage.setItem(backgroundKey, onlineMap ? 'grid' : 'osm');
    } catch {
      // The current map can still switch backgrounds without storage.
    }
  }

  function resetBackground() {
    const onlineByDefault = window.geoappPlatform === 'linux';
    if (onlineMap !== onlineByDefault) setTileError(false);
    setOnlineMap(onlineByDefault);
    try {
      localStorage.removeItem(backgroundKey);
    } catch {
      // The current map can still return to the platform default without storage.
    }
  }

  return { onlineMap, tileError, toggleBackground, resetBackground, onTileError: () => setTileError(true) };
}

export const tileErrorMessage = 'Không tải được ảnh nền OpenStreetMap. Nền lưới và các lớp phân tích vẫn hiển thị.';

export function tooltipText(value) {
  const label = document.createElement('span');
  label.textContent = value;
  return label;
}

export function LeafletMap({ center = [21.0285, 105.8542], zoom = 13, onMapClick, mapRef, online = true, onTileError }) {
  const containerRef = useRef(null);
  const clickRef = useRef(onMapClick);
  const tileErrorRef = useRef(onTileError);
  clickRef.current = onMapClick;
  tileErrorRef.current = onTileError;

  useEffect(() => {
    const map = L.map(containerRef.current, { zoomAnimation: false }).setView(center, zoom);
    L.control.scale({ imperial: false }).addTo(map);
    map.on('click', e => clickRef.current?.(e.latlng.lng, e.latlng.lat));
    mapRef.current = map;
    const resize = new ResizeObserver(() => map.invalidateSize({ animate: false, debounceMoveend: true }));
    resize.observe(containerRef.current);
    return () => {
      resize.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!online) return;
    const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      referrerPolicy: 'strict-origin-when-cross-origin',
    });
    layer.on('tileerror', () => tileErrorRef.current?.());
    layer.addTo(mapRef.current);
    return () => layer.remove();
  }, [mapRef, online]);

  return <div ref={containerRef} className="leaflet-map" role="region" aria-label="Bản đồ tương tác" />;
}
