import { places } from '../data/places';

export type SavedPlaceItem = {
  id: string;
  name: string;
  thumbnail: string;
};

const SAVED_PLACES_KEY = 'saved_places';
const VISITED_PLACES_KEY = 'visited_places';
export const STORAGE_UPDATED_EVENT = 'motupe360:storage-updated';

function emitStorageUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(STORAGE_UPDATED_EVENT));
  }
}

export function getSavedPlaces(): SavedPlaceItem[] {
  try {
    const raw = window.localStorage.getItem(SAVED_PLACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedPlaceItem[];
    return parsed.map((item) => {
      const matched = places.find((p) => p.id === item.id);
      return {
        id: item.id,
        name: matched?.name ?? item.name,
        thumbnail: matched?.thumbnail ?? item.thumbnail,
      };
    });
  } catch {
    return [];
  }
}

export function isPlaceSaved(id: string): boolean {
  return getSavedPlaces().some((item) => item.id === id);
}

export function toggleSavedPlace(place: { id: string; name: string; thumbnail: string }): boolean {
  const current = getSavedPlaces();
  const exists = current.some((item) => item.id === place.id);
  const next = exists
    ? current.filter((item) => item.id !== place.id)
    : [...current, { id: place.id, name: place.name, thumbnail: place.thumbnail }];
  window.localStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(next));
  emitStorageUpdated();
  return !exists;
}

export function removeSavedPlace(id: string): SavedPlaceItem[] {
  const next = getSavedPlaces().filter((item) => item.id !== id);
  window.localStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(next));
  emitStorageUpdated();
  return next;
}

export function getVisitedPlaceIds(): string[] {
  try {
    const raw = window.localStorage.getItem(VISITED_PLACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function isPlaceVisited(id: string): boolean {
  return getVisitedPlaceIds().includes(id);
}

export function toggleVisitedPlace(id: string): boolean {
  const current = getVisitedPlaceIds();
  const exists = current.includes(id);
  const next = exists ? current.filter((item) => item !== id) : [...current, id];
  window.localStorage.setItem(VISITED_PLACES_KEY, JSON.stringify(next));
  emitStorageUpdated();
  return !exists;
}

const VALID_PLACE_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

export function replaceSavedAndVisitedFromCloud(
  savedIds: string[],
  visitedIds: string[]
): void {
  const validPlaceMap = new Map(places.map((p) => [p.id, p]));
  const existingSavedMap = new Map(getSavedPlaces().map((s) => [s.id, s]));
  const nextSaved: SavedPlaceItem[] = [];
  const seenSaved = new Set<string>();

  for (const id of savedIds) {
    if (typeof id !== 'string' || !VALID_PLACE_ID_REGEX.test(id) || seenSaved.has(id)) {
      continue;
    }
    seenSaved.add(id);
    const matched = validPlaceMap.get(id);
    if (matched) {
      nextSaved.push({
        id: matched.id,
        name: matched.name,
        thumbnail: matched.thumbnail,
      });
      continue;
    }
    const existing = existingSavedMap.get(id);
    if (existing) {
      nextSaved.push(existing);
      continue;
    }
    nextSaved.push({
      id,
      name: id,
      thumbnail: '/pwa-192x192.png',
    });
  }

  const nextVisited = Array.from(
    new Set(visitedIds.filter((id) => typeof id === 'string' && VALID_PLACE_ID_REGEX.test(id)))
  );
  window.localStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(nextSaved));
  window.localStorage.setItem(VISITED_PLACES_KEY, JSON.stringify(nextVisited));
  emitStorageUpdated();
}
