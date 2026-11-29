import { collection, onSnapshot, query, where } from 'firebase/firestore';
import L from 'leaflet';
import { LocateFixed, MessageCircle, Navigation, Store, View, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import {
  getCoordinates,
  getPlaceText,
  Place,
  PlaceCategory,
} from '../data/places';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { trackVisit } from '../utils/analytics';
import {
  formatDistanceCompact,
  GeoCoords,
  haversineKm,
  useAllPlaces,
} from '../utils/customPlaces';
import { loadBusinessesCache } from '../utils/offlineCache';
import {
  BusinessRecord,
  mapBusinessDoc,
  parseBusinessPlanTier,
} from '../utils/businesses';

type MapScreenProps = {
  onSelectPlace: (place: Place) => void;
  lang: Language;
};

type CategoryFilter = 'all' | PlaceCategory | 'businesses';

function createPinIcon(indexLabel: string, selected: boolean, isBusiness = false) {
  const fill = selected ? '#1c1611' : isBusiness ? '#0f766e' : '#ef8606';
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
      font-size:11px;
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

export const MapScreen: React.FC<MapScreenProps> = ({ onSelectPlace, lang }) => {
  const { user } = useAuth();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);

  const { allPlaces } = useAllPlaces();
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessRecord | null>(null);
  const [viewerItem, setViewerItem] = useState<PanoramaModalItem | null>(null);
  const [userLocation, setUserLocation] = useState<GeoCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const t = uiText[lang];

  useEffect(() => {
    if (!selectedPlace && !selectedBusiness && allPlaces.length > 0) {
      setSelectedPlace(allPlaces[0]);
    }
  }, [allPlaces, selectedPlace, selectedBusiness]);

  useEffect(() => {
    let active = true;
    void loadBusinessesCache().then((cached) => {
      if (active && cached.length > 0) {
        const now = Date.now();
        setBusinesses((prev) =>
          prev.length > 0
            ? prev
            : cached
                .filter((b) => b.membershipExpiresAtMs > now)
                .map((b) => ({
                  ...b,
                  planTier: parseBusinessPlanTier(b.planTier),
                  is360: typeof b.is360 === 'boolean' ? b.is360 : b.planTier !== 'standard',
                }))
        );
      }
    });

    const q = query(collection(db, 'businesses'), where('status', '==', 'active'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        setBusinesses(
          snap.docs
            .map(mapBusinessDoc)
            .filter((b) => b.membershipExpiresAtMs > now)
        );
      },
      () => {
        // offline fallback already loaded from cache
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const categories: { key: CategoryFilter; label: string }[] = [
    { key: 'all', label: t.mapFilterAll },
    { key: 'culture', label: t.catCulture },
    { key: 'nature', label: t.catNature },
    { key: 'religious', label: t.catReligious },
    { key: 'businesses', label: t.mapFilterBusinesses },
  ];

  const visiblePlaces = useMemo(() => {
    if (selectedCategory === 'businesses') return [];
    return allPlaces.filter(
      (p) => selectedCategory === 'all' || p.category === selectedCategory
    );
  }, [allPlaces, selectedCategory]);

  const visibleBusinesses = useMemo(() => {
    if (selectedCategory !== 'all' && selectedCategory !== 'businesses') return [];
    return businesses;
  }, [businesses, selectedCategory]);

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

    visiblePlaces.forEach((place, idx) => {
      const coords = getCoordinates(place.link);
      if (!coords) return;
      bounds.push([coords.latitude, coords.longitude]);

      const isSelected = selectedPlace?.id === place.id;
      const pinText = /^\d+$/.test(place.id) ? place.id : `P${idx + 1}`;
      const marker = L.marker([coords.latitude, coords.longitude], {
        icon: createPinIcon(pinText, isSelected, false),
      });

      marker.on('click', () => {
        setSelectedBusiness(null);
        setSelectedPlace(place);
      });

      marker.addTo(layerGroup);
    });

    visibleBusinesses.forEach((biz) => {
      bounds.push([biz.latitude, biz.longitude]);
      const isSelected = selectedBusiness?.id === biz.id;
      const marker = L.marker([biz.latitude, biz.longitude], {
        icon: createPinIcon('★', isSelected, true),
      });

      marker.on('click', () => {
        setSelectedPlace(null);
        setSelectedBusiness(biz);
      });

      marker.addTo(layerGroup);
    });

    if (bounds.length > 0 && !selectedPlace && !selectedBusiness && !userLocation) {
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [visiblePlaces, visibleBusinesses, selectedPlace, selectedBusiness, userLocation]);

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
          setSelectedBusiness(null);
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

  const selectedBizDistanceKm =
    userLocation && selectedBusiness
      ? haversineKm(userLocation, {
          latitude: selectedBusiness.latitude,
          longitude: selectedBusiness.longitude,
        })
      : null;

  return (
    <div className="relative flex h-[calc(100vh-124px)] min-h-[480px] flex-col bg-[#f6f7f9] text-[#111318] transition-colors dark:bg-[#0b0d11] dark:text-[#f3f4f6]">
      {/* Category Filters + Near Me Controls */}
      <div className="no-scrollbar z-10 mx-auto flex w-full max-w-5xl items-center gap-2 overflow-x-auto px-4 py-2.5 sm:px-6">
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
            userLocation
              ? 'bg-[#0d9488] text-white'
              : 'border border-[#0d9488] bg-white text-[#0d9488] hover:bg-[#f0fdfa] dark:border-[#2dd4bf] dark:bg-[#141820] dark:text-[#2dd4bf] dark:hover:bg-[#0d9488]/15'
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
                setSelectedBusiness(null);
              }}
              className={`min-h-[40px] shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? cat.key === 'businesses'
                    ? 'bg-[#0d9488] text-white'
                    : 'bg-[#ef8606] text-white'
                  : 'border border-[#e4e7ec] bg-white text-[#374151] hover:bg-[#eef0f4] dark:border-[#242a36] dark:bg-[#141820] dark:text-[#cbd5e1] dark:hover:bg-[#1b202b]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {geoError && (
        <div className="mx-auto mb-2 w-full max-w-5xl px-4 sm:px-6">
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-[#5c3d15] dark:border-amber-800/50 dark:bg-amber-950/50 dark:text-amber-200">
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="ml-2 rounded-full p-0.5 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer"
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
                  setSelectedBusiness(null);
                  setSelectedPlace(place);
                  const c = getCoordinates(place.link);
                  if (c && mapInstanceRef.current) {
                    mapInstanceRef.current.panTo([c.latitude, c.longitude]);
                  }
                }}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#ef8606] bg-[#fff7ed] dark:bg-[#ef8606]/15'
                    : 'border-[#e4e7ec] bg-white hover:bg-[#eef0f4] dark:border-[#242a36] dark:bg-[#141820] dark:hover:bg-[#1b202b]'
                }`}
              >
                <div className="max-w-[150px] truncate font-bold text-[#111318] dark:text-white">
                  {getPlaceText(place, lang).name}
                </div>
                <div className="text-[11px] font-semibold tabular-nums text-[#0d9488] dark:text-[#2dd4bf]">
                  {formatDistanceCompact(km, lang)}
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
          className="h-full w-full overflow-hidden rounded-2xl border border-[#e4e7ec] z-0 dark:border-[#242a36]"
        />

        {/* Selected Place Floating Preview Card */}
        {selectedPlace && selectedText && selectedCoords ? (
          <div className="absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-2xl border border-[#e4e7ec] bg-white/95 p-4 shadow-xl backdrop-blur-md sm:left-10 sm:right-auto sm:w-full dark:border-[#242a36] dark:bg-[#141820]/95">
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              aria-label="Cerrar tarjeta"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-[#6b7280] hover:bg-[#f3f4f6] dark:text-[#9ca3af] dark:hover:bg-[#1e2430] cursor-pointer"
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
                <h3 className="font-display truncate text-base font-semibold text-[#111318] dark:text-white">
                  {selectedText.name}
                </h3>
                <p className="line-clamp-1 text-xs text-[#4b5563] dark:text-[#cbd5e1]">
                  {selectedText.description}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#0d9488] dark:text-[#2dd4bf]">
                  {selectedDistanceKm !== null
                    ? formatDistanceCompact(selectedDistanceKm, lang)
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
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] px-4 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#ebedf2] dark:border-[#242a36] dark:bg-[#1b202b] dark:text-white dark:hover:bg-[#242a38]"
              >
                <Navigation size={14} className="text-[#0d9488] dark:text-[#2dd4bf]" />
                <span>GPS</span>
              </a>
            </div>
          </div>
        ) : selectedBusiness ? (
          <div className="absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-2xl border border-[#e4e7ec] bg-white/95 p-4 shadow-xl backdrop-blur-md sm:left-10 sm:right-auto sm:w-full dark:border-[#242a36] dark:bg-[#141820]/95">
            <button
              type="button"
              onClick={() => setSelectedBusiness(null)}
              aria-label="Cerrar tarjeta"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-[#6b7280] hover:bg-[#f3f4f6] dark:text-[#9ca3af] dark:hover:bg-[#1e2430] cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-3 pr-7">
              <img
                src={selectedBusiness.imageDataUrl}
                alt={selectedBusiness.name}
                className="h-16 w-16 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-[#0d9488] dark:text-[#2dd4bf]">
                  <Store size={11} />
                  {t.tabBusinesses}
                </span>
                <h3 className="font-display truncate text-base font-semibold text-[#111318] dark:text-white">
                  {selectedBusiness.name}
                </h3>
                <p className="line-clamp-1 text-xs text-[#4b5563] dark:text-[#cbd5e1]">
                  {selectedBusiness.address}
                </p>
                {selectedBusiness.promoText && (
                  <p className="mt-0.5 line-clamp-1 text-[11px] font-semibold text-[#ef8606]">
                    {selectedBusiness.promoText}
                  </p>
                )}
                {selectedBizDistanceKm !== null && (
                  <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-[#0d9488] dark:text-[#2dd4bf]">
                    {formatDistanceCompact(selectedBizDistanceKm, lang)}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  void trackVisit({
                    screen: 'businesses',
                    placeId: `biz_view_${selectedBusiness.id}`,
                    lang,
                    user,
                  });
                  setViewerItem({
                    title: selectedBusiness.name,
                    subtitle: selectedBusiness.address,
                    description: selectedBusiness.description,
                    imageUrl: selectedBusiness.imageDataUrl,
                    is360: selectedBusiness.is360 !== false,
                    whatsapp: selectedBusiness.whatsapp,
                    address: selectedBusiness.address,
                    schedule: selectedBusiness.schedule,
                    latitude: selectedBusiness.latitude,
                    longitude: selectedBusiness.longitude,
                  });
                }}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0d9488] text-xs font-semibold text-white transition-colors hover:bg-[#0f766e] cursor-pointer"
              >
                <View size={15} />
                <span>
                  {selectedBusiness.is360 !== false ? t.view360 : t.businessesViewPhoto}
                </span>
              </button>

              {selectedBusiness.whatsapp && (
                <a
                  href={`https://wa.me/${selectedBusiness.whatsapp.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void trackVisit({
                      screen: 'businesses',
                      placeId: `biz_wa_${selectedBusiness.id}`,
                      lang,
                      user,
                    });
                  }}
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <MessageCircle size={14} />
                  <span>WhatsApp</span>
                </a>
              )}

              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedBusiness.latitude},${selectedBusiness.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] px-3.5 text-xs font-semibold text-[#111318] hover:bg-[#ebedf2] dark:border-[#242a36] dark:bg-[#1b202b] dark:text-white dark:hover:bg-[#242a38]"
              >
                <Navigation size={14} className="text-[#0d9488] dark:text-[#2dd4bf]" />
                <span>GPS</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-xl bg-[#111318]/90 px-4 py-2.5 text-center text-xs font-medium text-white backdrop-blur-xs dark:border dark:border-[#242a36] dark:bg-[#141820]/95">
            {t.mapSelectPrompt}
          </div>
        )}
      </div>

      <PanoramaModal
        item={viewerItem}
        onClose={() => setViewerItem(null)}
        lang={lang}
      />
    </div>
  );
};
