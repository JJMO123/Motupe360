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

export function replaceSavedAndVisitedFromCloud(
  savedIds: string[],
  visitedIds: string[]
): void {
  const validPlaceMap = new Map(places.map((p) => [p.id, p]));
  const nextSaved: SavedPlaceItem[] = [];
  for (const id of savedIds) {
    const matched = validPlaceMap.get(id);
    if (matched) {
      nextSaved.push({
        id: matched.id,
        name: matched.name,
        thumbnail: matched.thumbnail,
      });
    }
  }
  const nextVisited = visitedIds.filter((id) => validPlaceMap.has(id));
  window.localStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(nextSaved));
  window.localStorage.setItem(VISITED_PLACES_KEY, JSON.stringify(nextVisited));
  emitStorageUpdated();
}
