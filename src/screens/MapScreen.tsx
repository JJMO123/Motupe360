import L from 'leaflet';
import { Navigation, View, X } from 'lucide-react';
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

export const MapScreen: React.FC<MapScreenProps> = ({ onSelectPlace, lang }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(places[0]);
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

    if (bounds.length > 0 && !selectedPlace) {
      map.fitBounds(bounds, { padding: [36, 36] });
    }
  }, [visiblePlaces, selectedPlace]);

  const selectedText = selectedPlace ? getPlaceText(selectedPlace, lang) : null;
  const selectedCoords = selectedPlace ? getCoordinates(selectedPlace.link) : null;

  return (
    <div className="relative flex h-[calc(100vh-122px)] min-h-[460px] flex-col bg-[#faf9f8]">
      {/* Category Pills Overlay */}
      <div className="z-10 mx-auto flex w-full max-w-2xl gap-2 overflow-x-auto px-4 py-2">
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
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors cursor-pointer ${
                active
                  ? 'bg-[#ef8606] text-white'
                  : 'border border-[#e6e2dc] bg-white text-[#555555] hover:bg-neutral-50'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Interactive Overview Map */}
      <div className="relative mx-auto w-full max-w-2xl flex-1 px-4 pb-3">
        <div
          ref={mapContainerRef}
          className="h-full w-full overflow-hidden rounded-2xl shadow-sm z-0"
        />

        {/* Selected Place Floating Preview Card */}
        {selectedPlace && selectedText && selectedCoords ? (
          <div className="absolute right-7 bottom-6 left-7 z-20 rounded-2xl bg-white p-3.5 shadow-xl">
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              aria-label="Cerrar tarjeta"
              className="absolute top-2.5 right-2.5 rounded-full p-1 text-[#888888] hover:bg-neutral-100 cursor-pointer"
            >
              <X size={16} />
            </button>

            <div className="flex items-center gap-3 pr-6">
              <img
                src={selectedPlace.thumbnail}
                alt={selectedText.name}
                className="h-16 w-16 shrink-0 rounded-xl object-cover"
              />
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-bold text-[#1d1d1d]">
                  {selectedText.name}
                </h3>
                <p className="line-clamp-1 text-xs text-[#666666]">
                  {selectedText.description}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-[#ef8606]">
                  {selectedText.distance}
                </p>
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => onSelectPlace(selectedPlace)}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#ef8606] py-2 text-xs font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
              >
                <View size={15} />
                <span>{t.view360}</span>
              </button>

              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${selectedCoords.latitude},${selectedCoords.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-full border border-[#ef8606] px-3.5 py-2 text-xs font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed]"
              >
                <Navigation size={14} />
                <span>GPS</span>
              </a>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute right-7 bottom-6 left-7 z-20 rounded-full bg-[#231a0f]/85 px-4 py-2 text-center text-xs font-medium text-white backdrop-blur-xs">
            {t.mapSelectPrompt}
          </div>
        )}
      </div>
    </div>
  );
};
