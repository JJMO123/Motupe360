import { places } from '../data/places';

export type SavedPlaceItem = {
  id: string;
  name: string;
  thumbnail: string;
};

const SAVED_PLACES_KEY = 'saved_places';
const VISITED_PLACES_KEY = 'visited_places';
const NOTE_KEY_PREFIX = '@MyNote:place_';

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
  return !exists;
}

export function removeSavedPlace(id: string): SavedPlaceItem[] {
  const next = getSavedPlaces().filter((item) => item.id !== id);
  window.localStorage.setItem(SAVED_PLACES_KEY, JSON.stringify(next));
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
  return !exists;
}

export function getPlaceNote(placeId: string): string {
  try {
    return window.localStorage.getItem(`${NOTE_KEY_PREFIX}${placeId}`) ?? '';
  } catch {
    return '';
  }
}

export function savePlaceNote(placeId: string, note: string): void {
  window.localStorage.setItem(`${NOTE_KEY_PREFIX}${placeId}`, note);
}
