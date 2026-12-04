import { collection, onSnapshot, query, where } from 'firebase/firestore';
import L from 'leaflet';
import { Compass, LocateFixed, MessageCircle, Navigation, Store, View, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { CityPreviewSpot, getCityById, useAllCities } from '../data/cities';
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
  activeCityId: string;
  onDetectedLocation?: (coords: GeoCoords) => void;
};

type CategoryFilter = 'all' | PlaceCategory | 'businesses';

function createPinIcon(indexLabel: string, selected: boolean, isBusiness = false, isPreview = false) {
  const fill = selected
    ? '#f3cf1f'
    : isBusiness
      ? '#1F1E22'
      : isPreview
        ? '#55505E'
        : 'linear-gradient(135deg, #FF5412 0%, #F42B6E 100%)';
  const textColor = selected ? '#161517' : '#ffffff';
  const ring = selected
    ? '0 0 0 4px rgba(243,207,31,0.42), 0 6px 16px rgba(0,0,0,0.45)'
    : '0 4px 12px rgba(0,0,0,0.42)';
  const size = selected ? 38 : 32;
  const borderColor = selected ? '#161517' : '#ffffff';
  return L.divIcon({
    className: 'motupe-overview-pin',
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${fill};
      color:${textColor};
      border:2.5px solid ${borderColor};
      box-shadow:${ring};
      display:flex;
      align-items:center;
      justify-content:center;
      font-weight:800;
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
      background:#f3cf1f;
      border:3px solid #161517;
      box-shadow:0 0 0 6px rgba(244,43,110,0.38);
    "></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

export const MapScreen: React.FC<MapScreenProps> = ({
  onSelectPlace,
  lang,
  activeCityId,
  onDetectedLocation,
}) => {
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
  const [selectedPreviewSpot, setSelectedPreviewSpot] = useState<CityPreviewSpot | null>(null);
  const [viewerItem, setViewerItem] = useState<PanoramaModalItem | null>(null);
  const [userLocation, setUserLocation] = useState<GeoCoords | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const t = uiText[lang];
  const allCities = useAllCities();
  const activeCity = useMemo(
    () => allCities.find((c) => c.id === activeCityId) ?? getCityById(activeCityId),
    [allCities, activeCityId]
  );

  const cityPlaces = useMemo(
    () => allPlaces.filter((p) => (p.cityId || 'motupe') === activeCityId),
    [allPlaces, activeCityId]
  );

  const cityBusinesses = useMemo(
    () => businesses.filter((b) => (b.cityId || 'motupe') === activeCityId),
    [businesses, activeCityId]
  );

  useEffect(() => {
    setSelectedPlace(null);
    setSelectedBusiness(null);
    setSelectedPreviewSpot(null);
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView(
        [activeCity.center.latitude, activeCity.center.longitude],
        activeCity.defaultZoom
      );
    }
  }, [activeCity]);

  useEffect(() => {
    if (!selectedPlace && !selectedBusiness && !selectedPreviewSpot) {
      if (cityPlaces.length > 0) {
        setSelectedPlace(cityPlaces[0]);
      } else if (activeCity.previewSpots.length > 0) {
        setSelectedPreviewSpot(activeCity.previewSpots[0]);
      }
    }
  }, [cityPlaces, activeCity.previewSpots, selectedPlace, selectedBusiness, selectedPreviewSpot]);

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
    return cityPlaces.filter(
      (p) => selectedCategory === 'all' || p.category === selectedCategory
    );
  }, [cityPlaces, selectedCategory]);

  const visibleBusinesses = useMemo(() => {
    if (selectedCategory !== 'all' && selectedCategory !== 'businesses') return [];
    return cityBusinesses;
  }, [cityBusinesses, selectedCategory]);

  const visiblePreviewSpots = useMemo(() => {
    if (cityPlaces.length > 0 || selectedCategory === 'businesses') return [];
    return activeCity.previewSpots;
  }, [cityPlaces.length, selectedCategory, activeCity.previewSpots]);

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
    }).setView([activeCity.center.latitude, activeCity.center.longitude], activeCity.defaultZoom);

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
  }, [activeCity.center.latitude, activeCity.center.longitude, activeCity.defaultZoom]);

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
        icon: createPinIcon(pinText, isSelected, false, false),
      });

      marker.on('click', () => {
        setSelectedBusiness(null);
        setSelectedPreviewSpot(null);
        setSelectedPlace(place);
      });

      marker.addTo(layerGroup);
    });

    visiblePreviewSpots.forEach((spot, idx) => {
      bounds.push([spot.latitude, spot.longitude]);
      const isSelected = selectedPreviewSpot?.id === spot.id;
      const marker = L.marker([spot.latitude, spot.longitude], {
        icon: createPinIcon(`•${idx + 1}`, isSelected, false, true),
      });

      marker.on('click', () => {
        setSelectedPlace(null);
        setSelectedBusiness(null);
        setSelectedPreviewSpot(spot);
      });

      marker.addTo(layerGroup);
    });

    visibleBusinesses.forEach((biz) => {
      bounds.push([biz.latitude, biz.longitude]);
      const isSelected = selectedBusiness?.id === biz.id;
      const marker = L.marker([biz.latitude, biz.longitude], {
        icon: createPinIcon('★', isSelected, true, false),
      });

      marker.on('click', () => {
        setSelectedPlace(null);
        setSelectedPreviewSpot(null);
        setSelectedBusiness(biz);
      });

      marker.addTo(layerGroup);
    });

    if (
      bounds.length > 0 &&
      !selectedPlace &&
      !selectedBusiness &&
      !selectedPreviewSpot &&
      !userLocation
    ) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: activeCity.defaultZoom + 1 });
    }
  }, [
    visiblePlaces,
    visibleBusinesses,
    visiblePreviewSpots,
    selectedPlace,
    selectedBusiness,
    selectedPreviewSpot,
    userLocation,
    activeCity.defaultZoom,
  ]);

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
        onDetectedLocation?.(nextLoc);

        const closest = visiblePlaces
          .map((p) => {
            const c = getCoordinates(p.link);
            return c ? { place: p, km: haversineKm(nextLoc, c) } : null;
          })
          .filter((item): item is { place: Place; km: number } => Boolean(item))
          .sort((a, b) => a.km - b.km)[0];

        if (closest) {
          setSelectedBusiness(null);
          setSelectedPreviewSpot(null);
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
        } else if (mapInstanceRef.current) {
          mapInstanceRef.current.setView([nextLoc.latitude, nextLoc.longitude], 13);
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
    <div className="relative flex h-[calc(100vh-124px)] min-h-[480px] flex-col bg-[#F7F6F2] text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2]">
      {/* Category Filters + Near Me Controls */}
      <div className="no-scrollbar z-10 mx-auto flex w-full max-w-5xl items-center gap-2 overflow-x-auto px-4 py-2.5 sm:px-6">
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            userLocation
              ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-[0_6px_18px_rgba(244,43,110,0.3)] hover:brightness-110'
              : 'border border-[#E2DFE7] bg-white text-[#161517] hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C]'
          }`}
        >
          <LocateFixed
            size={14}
            className={
              locating
                ? 'animate-spin text-[#FF5412] dark:text-[#f3cf1f]'
                : userLocation
                  ? 'text-white'
                  : 'text-[#FF5412] dark:text-[#f3cf1f]'
            }
          />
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
                setSelectedPreviewSpot(null);
              }}
              className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-[#f3cf1f] font-bold text-[#161517]'
                  : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {geoError && (
        <div className="mx-auto mb-2 w-full max-w-5xl px-4 sm:px-6">
          <div className="flex items-center justify-between rounded-xl border border-[#FF5412]/40 bg-[#FFEBE8] px-3.5 py-2 text-xs font-medium text-[#B32812] dark:bg-[#FF5412]/10 dark:text-[#FFD0BE]">
            <span>{geoError}</span>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              className="ml-2 rounded-full p-0.5 text-[#B32812] transition-colors hover:bg-[#FF5412]/15 dark:text-[#FFD0BE] dark:hover:bg-[#FF5412]/20 cursor-pointer"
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
                  setSelectedPreviewSpot(null);
                  setSelectedPlace(place);
                  const c = getCoordinates(place.link);
                  if (c && mapInstanceRef.current) {
                    mapInstanceRef.current.panTo([c.latitude, c.longitude]);
                  }
                }}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#E5BD0F] bg-[#FFF7DF] dark:border-[#f3cf1f] dark:bg-[#f3cf1f]/15'
                    : 'border-[#E2DFE7] bg-white hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#1F1E22] dark:hover:border-[#f3cf1f]/60'
                }`}
              >
                <div className="max-w-[150px] truncate font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {getPlaceText(place, lang).name}
                </div>
                <div className="text-[11px] font-semibold tabular-nums text-[#9E7B00] dark:text-[#f3cf1f]">
                  {formatDistanceCompact(km, lang)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Subtle expansion notice when a city has preview reference pins */}
      {visiblePreviewSpots.length > 0 && (
        <div className="mx-auto mb-2 w-full max-w-5xl px-4 sm:px-6">
          <div className="rounded-xl border border-[#E2DFE7] bg-white px-3.5 py-2 text-[11px] font-medium text-[#4A4752] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE]">
            {t.cityMapPreviewNotice}
          </div>
        </div>
      )}

      {/* Interactive Overview Map */}
      <div className="relative mx-auto w-full max-w-5xl flex-1 px-4 pb-3 sm:px-6">
        <div
          ref={mapContainerRef}
          className="h-full w-full overflow-hidden rounded-2xl border border-[#E2DFE7] z-0 shadow-[0_10px_28px_rgba(22,21,23,0.1)] dark:border-[#34313A] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
        />

        {/* Selected Place Floating Preview Card */}
        {selectedPlace && selectedText && selectedCoords ? (
          <div className="absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-2xl border border-[#E2DFE7] bg-white/95 p-4 shadow-[0_14px_34px_rgba(22,21,23,0.16)] backdrop-blur-md dark:border-[#34313A] dark:bg-[#1F1E22]/95 dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)] sm:left-10 sm:right-auto sm:w-full">
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              aria-label="Cerrar tarjeta"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-[#6F6A7A] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] cursor-pointer"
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
                <h3 className="font-display truncate text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {selectedText.name}
                </h3>
                <p className="line-clamp-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                  {selectedText.description}
                </p>
                <p className="mt-0.5 text-[11px] font-bold tabular-nums text-[#9E7B00] dark:text-[#f3cf1f]">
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
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-xs font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.3)] transition-all hover:brightness-110 cursor-pointer"
              >
                <View size={15} />
                <span>{t.view360}</span>
              </button>

              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedCoords.latitude},${selectedCoords.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#f3cf1f]"
              >
                <Navigation size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                <span>GPS</span>
              </a>
            </div>
          </div>
        ) : selectedBusiness ? (
          <div className="absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-2xl border border-[#E2DFE7] bg-white/95 p-4 shadow-[0_14px_34px_rgba(22,21,23,0.16)] backdrop-blur-md dark:border-[#34313A] dark:bg-[#1F1E22]/95 dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)] sm:left-10 sm:right-auto sm:w-full">
            <button
              type="button"
              onClick={() => setSelectedBusiness(null)}
              aria-label="Cerrar tarjeta"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-[#6F6A7A] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] cursor-pointer"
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
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#D92D4C] dark:text-[#f3cf1f]">
                  <Store size={11} />
                  {t.tabBusinesses}
                </span>
                <h3 className="font-display truncate text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {selectedBusiness.name}
                </h3>
                <p className="line-clamp-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                  {selectedBusiness.address}
                </p>
                {selectedBusiness.promoText && (
                  <p className="mt-0.5 line-clamp-1 text-[11px] font-semibold text-[#9E7B00] dark:text-[#f3cf1f]">
                    {selectedBusiness.promoText}
                  </p>
                )}
                {selectedBizDistanceKm !== null && (
                  <p className="mt-0.5 text-[11px] font-bold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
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
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-xs font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.3)] transition-all hover:brightness-110 cursor-pointer"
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
                  className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#f3cf1f] px-3.5 text-xs font-bold text-[#161517] transition-colors hover:bg-[#DFBC12]"
                >
                  <MessageCircle size={14} className="text-[#161517]" />
                  <span>WhatsApp</span>
                </a>
              )}

              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedBusiness.latitude},${selectedBusiness.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3.5 text-xs font-bold text-[#161517] hover:border-[#FF5412]/50 hover:text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#f3cf1f]"
              >
                <Navigation size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                <span>GPS</span>
              </a>
            </div>
          </div>
        ) : selectedPreviewSpot ? (
          <div className="absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-2xl border border-[#E2DFE7] bg-white/95 p-4 shadow-[0_14px_34px_rgba(22,21,23,0.16)] backdrop-blur-md dark:border-[#34313A] dark:bg-[#1F1E22]/95 dark:shadow-[0_14px_34px_rgba(0,0,0,0.55)] sm:left-10 sm:right-auto sm:w-full">
            <button
              type="button"
              onClick={() => setSelectedPreviewSpot(null)}
              aria-label="Cerrar tarjeta"
              className="absolute top-3 right-3 rounded-lg p-1.5 text-[#6F6A7A] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="pr-7">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-[#D92D4C] dark:text-[#f3cf1f] uppercase">
                <Compass size={11} />
                {t.cityPreviewBadge} · {selectedPreviewSpot.category[lang]}
              </span>
              <h3 className="font-display mt-1 truncate text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                {selectedPreviewSpot.name[lang]}
              </h3>
              <p className="mt-1 line-clamp-2 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                {selectedPreviewSpot.summary[lang]}
              </p>
            </div>

            <div className="mt-3">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedPreviewSpot.latitude},${selectedPreviewSpot.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white transition-all hover:brightness-110"
              >
                <Navigation size={14} />
                <span>{t.directions}</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute right-7 bottom-6 left-7 z-20 mx-auto max-w-md rounded-xl border border-[#E2DFE7] bg-white/95 px-4 py-2.5 text-center text-xs font-medium text-[#161517] shadow-md backdrop-blur-md dark:border-[#34313A] dark:bg-[#1F1E22]/90 dark:text-[#F7F6F2]">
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
