import L from 'leaflet';
import { LocateFixed, Navigation, View, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  getCoordinates,
  getPlaceText,
  Place,
  PlaceCategory,
  places,
} from '../data/places';
import { Language, uiText } from '../i18n/translations';

type MapScreenProps = {
  onSelectPlace: (place: Place) => void;
  lang: Language;
};

type CategoryFilter = 'all' | PlaceCategory;
type GeoPoint = { latitude: number; longitude: number };

function createPinIcon(indexLabel: string, selected: boolean) {
  const fill = selected ? '#231a0f' : '#ef8606';
  const size = selected ? 38 : 32;
  return L.divIcon({
    className: 'motupe-overview-pin',
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${fill};
      color:#ffffff;
      border:2.5px solid #ffffff;
      box-shadow:0 3px 10px rgba(0,0,0,0.35);
      display:flex;
      align-items:center;
      justify-content:center;
      font-weight:700;
      font-size:12px;
      transition:transform 0.15s ease;
    ">${indexLabel}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createUserLocationIcon() {
  return L.divIcon({
    className: 'motupe-user-pin',
    html: `<div style="
      width:18px;
      height:18px;
      border-radius:9999px;
      background:#2563eb;
      border:3px solid #ffffff;
      box-shadow:0 0 0 6px rgba(37,99,235,0.25);
    "></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function formatDistanceLabel(km: number, suffix: string): string {
  if (km < 1) {
    return `${Math.round(km * 1000)} m ${suffix}`;
  }
  return `${km.toFixed(1)} km ${suffix}`;
}

export const MapScreen: React.FC<MapScreenProps> = ({ onSelectPlace, lang }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(places[0]);
  const [userLocation, setUserLocation] = useState<GeoPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const t = uiText[lang];

  const categories: { key: CategoryFilter; label: string }[] = [
    { key: 'all', label: t.allCategories },
    { key: 'culture', label: t.catCulture },
    { key: 'nature', label: t.catNature },
    { key: 'religious', label: t.catReligious },
  ];

  const visiblePlaces = useMemo(
    () =>
      places.filter(
        (p) => selectedCategory === 'all' || p.category === selectedCategory
      ),
    [selectedCategory]
  );

  const nearestPlaces = useMemo(() => {
    if (!userLocation) return [];
    return visiblePlaces
      .map((place) => {
        const coords = getCoordinates(place.link);
        if (!coords) return null;
        return {
          place,
          km: haversineKm(userLocation, coords),
        };
      })
      .filter((item): item is { place: Place; km: number } => Boolean(item))
      .sort((a, b) => a.km - b.km);
  }, [userLocation, visiblePlaces]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
    }).setView([-6.165, -79.735], 12);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layerGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const layerGroup = markersLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();
    const bounds: [number, number][] = [];

    visiblePlaces.forEach((place) => {
      const coords = getCoordinates(place.link);
      if (!coords) return;
      bounds.push([coords.latitude, coords.longitude]);

      const isSelected = selectedPlace?.id === place.id;
      const marker = L.marker([coords.latitude, coords.longitude], {
        icon: createPinIcon(place.id, isSelected),
      });

      marker.on('click', () => {
        setSelectedPlace(place);
      });

      marker.addTo(layerGroup);
    });

    if (bounds.length > 0 && !selectedPlace && !userLocation) {
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [visiblePlaces, selectedPlace, userLocation]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !userLocation) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([userLocation.latitude, userLocation.longitude]);
    } else {
      userMarkerRef.current = L.marker(
        [userLocation.latitude, userLocation.longitude],
        { icon: createUserLocationIcon(), zIndexOffset: 500 }
      ).addTo(map);
    }
  }, [userLocation]);

  const handleLocateMe = () => {
    setGeoError(null);
    if (!('geolocation' in navigator)) {
      setGeoError(t.nearMeErrorUnavailable);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLoc = {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        setUserLocation(nextLoc);
        setLocating(false);

        const closest = visiblePlaces
          .map((p) => {
            const c = getCoordinates(p.link);
            return c ? { place: p, km: haversineKm(nextLoc, c) } : null;
          })
          .filter((item): item is { place: Place; km: number } => Boolean(item))
          .sort((a, b) => a.km - b.km)[0];

        if (closest) {
          setSelectedPlace(closest.place);
          const map = mapInstanceRef.current;
          const closestCoords = getCoordinates(closest.place.link);
          if (map && closestCoords) {
            map.fitBounds(
              [
                [nextLoc.latitude, nextLoc.longitude],
                [closestCoords.latitude, closestCoords.longitude],
              ],
              { padding: [50, 50], maxZoom: 14 }
            );
          }
        }
      },
      () => {
        setLocating(false);
        setGeoError(t.nearMeErrorDenied);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const selectedText = selectedPlace ? getPlaceText(selectedPlace, lang) : null;
  const selectedCoords = selectedPlace ? getCoordinates(selectedPlace.link) : null;
  const selectedDistanceKm =
    userLocation && selectedCoords ? haversineKm(userLocation, selectedCoords) : null;

  return (
    <div className="relative flex h-[calc(100vh-124px)] min-h-[480px] flex-col bg-[#f8f7f4]">
      {/* Category Filters + Near Me Controls */}
      <div className="no-scrollbar z-10 mx-auto flex w-full max-w-5xl items-center gap-2 overflow-x-auto px-4 py-2.5 sm:px-6">
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            userLocation
              ? 'bg-[#1c1611] text-white'
              : 'border border-[#ef8606] bg-white text-[#ef8606] hover:bg-[#fffaf3]'
          }`}
        >
          <LocateFixed size={14} className={locating ? 'animate-spin' : ''} />
          <span>{locating ? t.nearMeLocating : t.nearMeButton}</span>
        </button>

        {categories.map((cat) => {
          const active = selectedCategory === cat.key;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.key);
                setSelectedPlace(null);
              }}
              className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#ef8606] text-white'
                  : 'border border-[#eae6df] bg-white text-[#5c5349] hover:bg-[#f1eee8]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {geoError && (
        <div className="mx-auto mb-2 w-full max-w-5xl px-4 sm:px-6">
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-[#5c3d15]">
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="ml-2 rounded-full p-0.5 hover:bg-amber-100 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Nearest Places Quick Strip when GPS active */}
      {userLocation && nearestPlaces.length > 0 && (
        <div className="no-scrollbar mx-auto mb-2 flex w-full max-w-5xl gap-2 overflow-x-auto px-4 sm:px-6">
          {nearestPlaces.slice(0, 5).map(({ place, km }) => {
            const isSelected = selectedPlace?.id === place.id;
            return (
              <button
                key={place.id}
                type="button"
                onClick={() => {
                  setSelectedPlace(place);
                  const c = getCoordinates(place.link);
                  if (c && mapInstanceRef.current) {
                    mapInstanceRef.current.panTo([c.latitude, c.longitude]);
                  }
                }}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#ef8606] bg-[#fffaf3]'
                    : 'border-[#eae6df] bg-white hover:bg-[#f1eee8]'
                }`}
              >
                <div className="max-w-[150px] truncate font-bold text-[#1c1611]">
                  {getPlaceText(place, lang).name}
                </div>
                <div className="text-[11px] font-semibold tabular-nums text-[#ef8606]">
                  {formatDistanceLabel(km, t.nearMeAwaySuffix)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Overview Map */}
      <div className="relative mx-auto w-full max-w-5xl flex-1 px-4 pb-3 sm:px-6">
        <div
          ref={mapContainerRef}
          className="h-full w-full overflow-hidden rounded-2xl border border-[#eae6df] z-0"
        />

        {/* Selected Place Floating Preview Card */}
        {selectedPlace && selectedText && selectedCoords ? (
          <div className="absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-2xl border border-[#eae6df] bg-white/95 p-4 shadow-xl backdrop-blur-md sm:left-10 sm:right-auto sm:w-full">
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              aria-label="Cerrar tarjeta"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-[#8c8277] hover:bg-[#f8f7f4] cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-3 pr-7">
              <img
                src={selectedPlace.thumbnail}
                alt={selectedText.name}
                className="h-16 w-16 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-display truncate text-base font-semibold text-[#1c1611]">
                  {selectedText.name}
                </h3>
                <p className="line-clamp-1 text-xs text-[#5c5349]">
                  {selectedText.description}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#ef8606]">
                  {selectedDistanceKm !== null
                    ? formatDistanceLabel(selectedDistanceKm, t.nearMeAwaySuffix)
                    : selectedText.distance}
                </p>
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onSelectPlace(selectedPlace)}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#ef8606] text-xs font-semibold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
              >
                <View size={15} />
                <span>{t.view360}</span>
              </button>

              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedCoords.latitude},${selectedCoords.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#e2ddd5] bg-[#f8f7f4] px-4 text-xs font-semibold text-[#1c1611] transition-colors hover:bg-[#efebe4]"
              >
                <Navigation size={14} className="text-[#ef8606]" />
                <span>GPS</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-xl bg-[#1c1611]/88 px-4 py-2.5 text-center text-xs font-medium text-white backdrop-blur-xs">
            {t.mapSelectPrompt}
          </div>
        )}
      </div>
    </div>
  );
};
