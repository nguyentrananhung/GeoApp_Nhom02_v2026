import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export function defaultOnlineTiles() {
  return window.location.protocol !== 'geoapp:' && navigator.onLine;
}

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
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }));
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
