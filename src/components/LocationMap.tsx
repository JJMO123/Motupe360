import L from 'leaflet';
import React, { useEffect, useRef } from 'react';
import { Coordinates } from '../data/places';

type LocationMapProps = {
  coordinates: Coordinates;
  placeName: string;
};

const pinIcon = L.divIcon({
  className: 'motupe-map-pin',
  html: `<svg width="32" height="40" viewBox="0 0 24 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 0C5.373 0 0 5.373 0 12c0 8.25 12 20 12 20s12-11.75 12-20c0-6.627-5.373-12-12-12z" fill="#FF4633"/>
    <circle cx="12" cy="12" r="4.5" fill="#f3cf1f"/>
  </svg>`,
  iconSize: [32, 40],
  iconAnchor: [16, 40],
});

export const LocationMap: React.FC<LocationMapProps> = ({ coordinates, placeName }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      scrollWheelZoom: false,
    }).setView([coordinates.latitude, coordinates.longitude], 16);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    L.marker([coordinates.latitude, coordinates.longitude], { icon: pinIcon })
      .addTo(map)
      .bindPopup(placeName);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [coordinates.latitude, coordinates.longitude, placeName]);

  return <div ref={mapContainerRef} className="h-[220px] w-full rounded-xl overflow-hidden z-0" />;
};
