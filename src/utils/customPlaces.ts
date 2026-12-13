import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { getCoordinates, Place, PlaceCategory, places } from '../data/places';
import { db } from '../firebase';
import type { CustomPlaceRecord, GeoCoords, PlaceHotspot } from '../types/app';
import {
  loadCustomPlacesCache,
  saveCustomPlacesCache,
} from './offlineCache';

export type { CustomPlaceRecord, GeoCoords };

export function mapCustomPlaceDoc(docSnap: {
  id: string;
  data: () => Record<string, unknown>;
}): CustomPlaceRecord {
  const data = docSnap.data();
  const rawCat = String(data.category ?? 'nature');
  const category: PlaceCategory =
    rawCat === 'culture' || rawCat === 'religious' ? rawCat : 'nature';
  const createdAt = data.createdAt as { toMillis?: () => number } | undefined;

  const rawCityId = typeof data.cityId === 'string' && data.cityId.trim() ? data.cityId.trim() : 'motupe';
  const sourceType: 'local' | 'google_maps' =
    data.sourceType === 'google_maps' ? 'google_maps' : 'local';
  const rawAuthor = typeof data.author === 'string' ? data.author.trim() : '';

  return {
    id: docSnap.id,
    cityId: rawCityId,
    name: String(data.name ?? ''),
    nameEn: String(data.nameEn ?? data.name ?? ''),
    category,
    description: String(data.description ?? ''),
    descriptionEn: String(data.descriptionEn ?? data.description ?? ''),
    descriptionLong: String(data.descriptionLong ?? data.description ?? ''),
    descriptionLongEn: String(data.descriptionLongEn ?? data.descriptionLong ?? ''),
    bestTime: String(data.bestTime ?? 'Todo el día'),
    duration: String(data.duration ?? '20–40 min'),
    access: String(data.access ?? 'Acceso libre'),
    distance: String(data.distance ?? 'Motupe, Lambayeque'),
    latitude: typeof data.latitude === 'number' ? data.latitude : -6.153,
    longitude: typeof data.longitude === 'number' ? data.longitude : -79.714,
    panoramaDataUrl: String(data.panoramaDataUrl ?? ''),
    thumbnailDataUrl: String(data.thumbnailDataUrl ?? ''),
    sourceType,
    googleMapsEmbedUrl:
      typeof data.googleMapsEmbedUrl === 'string' ? data.googleMapsEmbedUrl : undefined,
    author: rawAuthor,
    authorUrl: typeof data.authorUrl === 'string' ? data.authorUrl : undefined,
    status: data.status === 'paused' ? 'paused' : 'active',
    createdAtMs: createdAt?.toMillis ? createdAt.toMillis() : 0,
  };
}

export function customPlaceToPlace(
  rec: CustomPlaceRecord,
  baseHotspots?: PlaceHotspot[]
): Place {
  const lat = rec.latitude.toFixed(6);
  const lng = rec.longitude.toFixed(6);
  const link =
    rec.sourceType === 'google_maps' && rec.googleMapsEmbedUrl
      ? rec.googleMapsEmbedUrl
      : `https://www.google.com/maps?q=${lat},${lng}&ll=!1d${lat}!2d${lng}`;

  return {
    id: rec.id,
    cityId: rec.cityId || 'motupe',
    name: rec.name,
    nameEn: rec.nameEn || rec.name,
    category: rec.category,
    description: rec.description,
    descriptionEn: rec.descriptionEn || rec.description,
    description_long: rec.descriptionLong || rec.description,
    description_longEn: rec.descriptionLongEn || rec.descriptionLong || rec.description,
    thumbnail: rec.thumbnailDataUrl || rec.panoramaDataUrl,
    link,
    panoramaImage: rec.panoramaDataUrl,
    originalPanoramaImage: rec.panoramaDataUrl,
    previewImage: rec.panoramaDataUrl,
    sourceType: rec.sourceType || 'local',
    googleMapsEmbedUrl: rec.googleMapsEmbedUrl,
    author: rec.author && rec.author !== 'Junior Mattos' ? rec.author : undefined,
    authorUrl: rec.authorUrl,
    practicalInfo: {
      bestTime: { es: rec.bestTime || 'Todo el día', en: rec.bestTime || 'All day' },
      duration: { es: rec.duration || '20–40 min', en: rec.duration || '20–40 min' },
      access: { es: rec.access || 'Acceso libre', en: rec.access || 'Open access' },
      distance: { es: rec.distance || 'Motupe, Lambayeque', en: rec.distance || 'Motupe, Lambayeque' },
    },
    hotspots: baseHotspots ?? [],
  };
}

export function placeToCustomPlaceRecord(place: Place): CustomPlaceRecord {
  const coords = getCoordinates(place.link) ?? {
    latitude: -6.153,
    longitude: -79.714,
  };
  return {
    id: place.id,
    cityId: place.cityId || 'motupe',
    name: place.name,
    nameEn: place.nameEn || place.name,
    category: place.category,
    description: place.description,
    descriptionEn: place.descriptionEn || place.description,
    descriptionLong: place.description_long || place.description,
    descriptionLongEn: place.description_longEn || place.description_long || place.description,
    bestTime: place.practicalInfo.bestTime.es || 'Todo el día',
    duration: place.practicalInfo.duration.es || '25–40 min',
    access: place.practicalInfo.access.es || 'Acceso libre',
    distance: place.practicalInfo.distance.es || 'Motupe, Lambayeque',
    latitude: coords.latitude,
    longitude: coords.longitude,
    panoramaDataUrl: place.originalPanoramaImage || place.panoramaImage,
    thumbnailDataUrl: place.thumbnail,
    sourceType: place.sourceType || 'local',
    googleMapsEmbedUrl: place.googleMapsEmbedUrl,
    author: place.author || 'Perú en 360°',
    authorUrl: place.authorUrl,
    status: 'active',
    createdAtMs: 0,
  };
}

export function useAllPlaces(): {
  allPlaces: Place[];
  customPlaces: CustomPlaceRecord[];
  loadingCustom: boolean;
} {
  const [customPlaces, setCustomPlaces] = useState<CustomPlaceRecord[]>([]);
  const [loadingCustom, setLoadingCustom] = useState(true);

  useEffect(() => {
    let active = true;

    void loadCustomPlacesCache().then((cached) => {
      if (active && cached.length > 0) {
        setCustomPlaces((prev) =>
          prev.length > 0
            ? prev
            : cached.map((item) => ({ ...item, createdAtMs: 0 }))
        );
        setLoadingCustom(false);
      }
    });

    const q = query(
      collection(db, 'custom_places'),
      where('status', '==', 'active')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map(mapCustomPlaceDoc)
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setCustomPlaces(list);
        setLoadingCustom(false);
        void saveCustomPlacesCache(list);
      },
      (err) => {
        console.warn('Could not listen to custom_places:', err);
        setLoadingCustom(false);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const allPlaces = useMemo(() => {
    const overrideMap = new Map(customPlaces.map((cp) => [cp.id, cp]));
    const builtInIds = new Set(places.map((p) => p.id));
    const mergedBuiltIns = places.map((base) => {
      const override = overrideMap.get(base.id);
      return override ? customPlaceToPlace(override, base.hotspots) : base;
    });
    const extraCustom = customPlaces
      .filter((cp) => !builtInIds.has(cp.id))
      .map((cp) => customPlaceToPlace(cp));
    return [...mergedBuiltIns, ...extraCustom];
  }, [customPlaces]);

  return { allPlaces, customPlaces, loadingCustom };
}

export function haversineKm(a: GeoCoords, b: GeoCoords): number {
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

export function formatDistanceCompact(km: number, lang: 'es' | 'en'): string {
  if (km < 1) {
    const meters = Math.round(km * 1000);
    const walkMins = Math.max(1, Math.round(km * 12));
    return lang === 'en'
      ? `${meters} m · ~${walkMins} min walk`
      : `${meters} m · ~${walkMins} min a pie`;
  }
  const driveMins = Math.max(2, Math.round(km * 2.5));
  return lang === 'en'
    ? `${km.toFixed(1)} km · ~${driveMins} min`
    : `${km.toFixed(1)} km · ~${driveMins} min en mototaxi`;
}

export function countCity360Views(placesList: Place[], cityId: string): number {
  return placesList.filter(
    (p) =>
      (p.cityId || 'motupe') === cityId &&
      (Boolean(p.panoramaImage?.trim()) || Boolean(p.googleMapsEmbedUrl?.trim()))
  ).length;
}

export function hasCity360Views(placesList: Place[], cityId: string): boolean {
  return countCity360Views(placesList, cityId) > 0;
}
