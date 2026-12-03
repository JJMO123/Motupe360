import L from 'leaflet';
import { ExternalLink, MapPin, X } from 'lucide-react';
import React, { useEffect, useRef } from 'react';

const pickerPinIcon = L.divIcon({
  className: 'peru360-picker-pin',
  html: `<svg width="32" height="42" viewBox="0 0 24 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 0C5.373 0 0 5.373 0 12c0 8.25 12 20 12 20s12-11.75 12-20c0-6.627-5.373-12-12-12z" fill="#EA580C"/>
    <circle cx="12" cy="12" r="4.5" fill="#FFFFFF"/>
  </svg>`,
  iconSize: [32, 42],
  iconAnchor: [16, 42],
});

type LocationPickerMapProps = {
  latitude: number;
  longitude: number;
  onChangeCoords: (lat: number, lng: number) => void;
};

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  latitude,
  longitude,
  onChangeCoords,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChangeCoords);
  onChangeRef.current = onChangeCoords;

  useEffect(() => {
    if (!containerRef.current) return;

    const map = L.map(containerRef.current, {
      scrollWheelZoom: false,
      zoomControl: true,
    }).setView([latitude, longitude], 14);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([latitude, longitude], {
      icon: pickerPinIcon,
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current(pos.lat, pos.lng);
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      marker.setLatLng(ev.latlng);
      onChangeRef.current(ev.latlng.lat, ev.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once; coordinate updates are synced in the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const current = marker.getLatLng();
    const moved =
      Math.abs(current.lat - latitude) > 0.00005 ||
      Math.abs(current.lng - longitude) > 0.00005;

    if (moved) {
      marker.setLatLng([latitude, longitude]);
      map.setView([latitude, longitude], Math.max(map.getZoom(), 14), {
        animate: true,
      });
    }
  }, [latitude, longitude]);

  return (
    <div
      ref={containerRef}
      className="h-[220px] w-full overflow-hidden rounded-xl border border-[#E7E5E4] z-0"
    />
  );
};

export type CommunityLocationModalTarget = {
  title: string;
  locationName: string;
  latitude: number;
  longitude: number;
};

type CommunityLocationViewerModalProps = {
  target: CommunityLocationModalTarget | null;
  onClose: () => void;
  closeLabel: string;
  directionsLabel: string;
  coordsLabel: string;
};

export const CommunityLocationViewerModal: React.FC<
  CommunityLocationViewerModalProps
> = ({ target, onClose, closeLabel, directionsLabel, coordsLabel }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!target || !containerRef.current) return;

    const map = L.map(containerRef.current, {
      scrollWheelZoom: false,
    }).setView([target.latitude, target.longitude], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    L.marker([target.latitude, target.longitude], { icon: pickerPinIcon })
      .addTo(map)
      .bindPopup(target.locationName)
      .openPopup();

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      map.remove();
    };
  }, [target]);

  if (!target) return null;

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${target.latitude.toFixed(6)},${target.longitude.toFixed(6)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={target.locationName}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E7E5E4] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E7E5E4] px-4 py-3.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#EA580C] uppercase">
              <MapPin size={13} className="shrink-0" />
              <span className="truncate">{target.locationName}</span>
            </p>
            <h3 className="font-display mt-0.5 truncate text-base font-bold text-[#1C1917]">
              {target.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E7E5E4] text-[#57534E] transition-colors hover:bg-[#FAF9F6] hover:text-[#1C1917] cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4">
          <div
            ref={containerRef}
            className="h-[240px] w-full overflow-hidden rounded-xl border border-[#E7E5E4] z-0"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#78716C]">
            <span>
              {coordsLabel}:{' '}
              <strong className="font-semibold text-[#1C1917] tabular-nums">
                {target.latitude.toFixed(5)}, {target.longitude.toFixed(5)}
              </strong>
            </span>
          </div>

          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#EA580C] px-4 text-xs font-bold text-white transition-colors hover:bg-[#C2410C]"
          >
            <ExternalLink size={15} />
            <span>{directionsLabel}</span>
          </a>
        </div>
      </div>
    </div>
  );
};
