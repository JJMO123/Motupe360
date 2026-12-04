import { places } from '../data/places';

const IDB_NAME = 'motupe360_offline_db';
const IDB_VERSION = 2;
const STORE_KV = 'kv_store';
const STORE_QUEUE = 'community_queue';
const STORE_AUDIO = 'audio_store';

const KEY_COMMUNITY_CACHE = 'approved_community_photos_v1';
const KEY_BUSINESSES_CACHE = 'active_businesses_v1';
const KEY_CUSTOM_PLACES_CACHE = 'active_custom_places_v1';
const KEY_CUSTOM_CITIES_CACHE = 'active_custom_cities_v1';
const KEY_OFFLINE_PACK_READY = 'motupe360_offline_pack_ready_v1';
const OFFLINE_CACHE_NAME = 'motupe360-panoramas-cache';

export type CachedCommunityPhoto = {
  id: string;
  cityId?: string;
  title: string;
  description: string;
  locationName: string;
  latitude?: number;
  longitude?: number;
  category: 'nature' | 'culture' | 'religious' | 'viewpoint';
  imageDataUrl: string;
  is360: boolean;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string;
  createdAtMs: number;
};

export type CachedBusinessListing = {
  id: string;
  cityId?: string;
  name: string;
  category: 'restaurant' | 'lodging' | 'crafts' | 'tours' | 'services';
  description: string;
  address: string;
  whatsapp: string;
  schedule: string;
  latitude: number;
  longitude: number;
  imageDataUrl: string;
  planTier: 'standard' | 'featured' | 'tourist';
  is360?: boolean;
  promoText?: string;
  passportBenefit?: string;
  status: 'active' | 'paused';
  membershipExpiresAtMs: number;
};

export type CachedCustomPlace = {
  id: string;
  cityId?: string;
  name: string;
  nameEn: string;
  category: 'culture' | 'nature' | 'religious';
  description: string;
  descriptionEn: string;
  descriptionLong: string;
  descriptionLongEn: string;
  bestTime: string;
  duration: string;
  access: string;
  distance: string;
  latitude: number;
  longitude: number;
  panoramaDataUrl: string;
  thumbnailDataUrl: string;
  sourceType?: 'local' | 'google_maps';
  googleMapsEmbedUrl?: string;
  author: string;
  authorUrl?: string;
  status: 'active' | 'paused';
};

export type QueuedCommunitySubmission = {
  id: string;
  cityId?: string;
  title: string;
  description: string;
  locationName: string;
  latitude?: number;
  longitude?: number;
  category: 'nature' | 'culture' | 'religious' | 'viewpoint';
  imageDataUrl: string;
  is360: boolean;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  createdAtMs: number;
};

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_AUDIO)) {
          db.createObjectStore(STORE_AUDIO);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveCommunityPhotosCache(
  items: CachedCommunityPhoto[]
): Promise<void> {
  await idbSet(KEY_COMMUNITY_CACHE, items.slice(0, 40));
}

export async function loadCommunityPhotosCache(): Promise<CachedCommunityPhoto[]> {
  const cached = await idbGet<CachedCommunityPhoto[]>(KEY_COMMUNITY_CACHE);
  return Array.isArray(cached) ? cached : [];
}

export async function saveBusinessesCache(
  items: CachedBusinessListing[]
): Promise<void> {
  await idbSet(KEY_BUSINESSES_CACHE, items.slice(0, 40));
}

export async function loadBusinessesCache(): Promise<CachedBusinessListing[]> {
  const cached = await idbGet<CachedBusinessListing[]>(KEY_BUSINESSES_CACHE);
  return Array.isArray(cached) ? cached : [];
}

export async function saveCustomPlacesCache(
  items: CachedCustomPlace[]
): Promise<void> {
  await idbSet(KEY_CUSTOM_PLACES_CACHE, items.slice(0, 40));
}

export async function loadCustomPlacesCache(): Promise<CachedCustomPlace[]> {
  const cached = await idbGet<CachedCustomPlace[]>(KEY_CUSTOM_PLACES_CACHE);
  return Array.isArray(cached) ? cached : [];
}

export async function saveCustomCitiesCache<T>(items: T[]): Promise<void> {
  await idbSet(KEY_CUSTOM_CITIES_CACHE, items.slice(0, 60));
}

export async function loadCustomCitiesCache<T>(): Promise<T[]> {
  const cached = await idbGet<T[]>(KEY_CUSTOM_CITIES_CACHE);
  return Array.isArray(cached) ? cached : [];
}

export async function getCachedAudioBlob(cacheKey: string): Promise<Blob | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).get(cacheKey);
      req.onsuccess = () => {
        const res = req.result;
        resolve(res instanceof Blob ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCachedAudioBlob(cacheKey: string, blob: Blob): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      tx.objectStore(STORE_AUDIO).put(blob, cacheKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function enqueueCommunitySubmission(
  item: QueuedCommunitySubmission
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
    } catch (error) {
      reject(error);
    }
  });
}

export async function listQueuedCommunitySubmissions(
  authorUid: string
): Promise<QueuedCommunitySubmission[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const all = (req.result as QueuedCommunitySubmission[] | undefined) ?? [];
        resolve(
          all
            .filter((item) => item.authorUid === authorUid)
            .sort((a, b) => b.createdAtMs - a.createdAtMs)
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function removeQueuedCommunitySubmission(id: string): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getOfflineAssetUrls(): string[] {
  const urls = new Set<string>([
    '/vendor/pannellum.css',
    '/vendor/pannellum.js',
    '/assets/aistudio/1796369095407_0b722a82.jpg',
    '/assets/aistudio/gemini_generated_video_8ded94e3_a06bf6d5.mp4',
    '/assets/logo_junior_mattos.png',
    '/assets/favicon.png',
  ]);
  for (const place of places) {
    urls.add(place.previewImage);
    urls.add(place.panoramaImage);
    urls.add(place.thumbnail);
  }
  return Array.from(urls);
}

export async function getOfflinePackStatus(): Promise<{
  cachedCount: number;
  totalPanoramas: number;
  isComplete: boolean;
}> {
  const totalPanoramas = places.length;
  if (typeof caches === 'undefined') {
    return { cachedCount: 0, totalPanoramas, isComplete: false };
  }
  try {
    let cachedCount = 0;
    for (const place of places) {
      const match = await caches.match(place.panoramaImage, { ignoreSearch: true });
      if (match) {
        cachedCount += 1;
      }
    }
    const flagged =
      typeof localStorage !== 'undefined' &&
      localStorage.getItem(KEY_OFFLINE_PACK_READY) === '1';
    return {
      cachedCount,
      totalPanoramas,
      isComplete: cachedCount === totalPanoramas || (flagged && cachedCount > 0),
    };
  } catch {
    return { cachedCount: 0, totalPanoramas, isComplete: false };
  }
}

function getMotupeMapTileUrls(): string[] {
  const lat = -6.165;
  const lon = -79.735;
  const latRad = (lat * Math.PI) / 180;
  const urls: string[] = [];

  for (const z of [12, 13]) {
    const n = Math.pow(2, z);
    const cx = Math.floor(((lon + 180) / 360) * n);
    const cy = Math.floor(
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
    );
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        urls.push(`https://a.tile.openstreetmap.org/${z}/${cx + dx}/${cy + dy}.png`);
        urls.push(`https://b.tile.openstreetmap.org/${z}/${cx + dx}/${cy + dy}.png`);
        urls.push(`https://c.tile.openstreetmap.org/${z}/${cx + dx}/${cy + dy}.png`);
      }
    }
  }
  return urls;
}

export async function downloadAllOfflineAssets(
  onProgress?: (completed: number, total: number) => void
): Promise<{ cachedCount: number; totalCount: number }> {
  const urls = getOfflineAssetUrls();
  const totalCount = urls.length;
  let completed = 0;
  let cachedCount = 0;

  const cache =
    typeof caches !== 'undefined'
      ? await caches.open(OFFLINE_CACHE_NAME).catch(() => null)
      : null;

  for (const url of urls) {
    try {
      const already = cache ? await cache.match(url, { ignoreSearch: true }) : null;
      if (already) {
        cachedCount += 1;
      } else {
        const response = await fetch(url, { cache: 'reload' });
        if (response.ok) {
          if (cache) {
            await cache.put(url, response.clone());
          }
          cachedCount += 1;
        }
      }
    } catch {
      // ignore individual network failures
    } finally {
      completed += 1;
      onProgress?.(completed, totalCount);
    }
  }

  // Best-effort pre-warm of central Motupe OSM tiles for offline Map tab
  if (typeof caches !== 'undefined') {
    try {
      const tileCache = await caches.open('motupe360-osm-tiles-cache');
      const tileUrls = getMotupeMapTileUrls();
      await Promise.all(
        tileUrls.map(async (tileUrl) => {
          const hit = await tileCache.match(tileUrl);
          if (hit) return;
          try {
            const resp = await fetch(tileUrl, { mode: 'no-cors' });
            await tileCache.put(tileUrl, resp);
          } catch {
            // ignore tile fetch failures
          }
        })
      );
    } catch {
      // ignore tile cache error
    }
  }

  if (typeof localStorage !== 'undefined' && cachedCount >= places.length) {
    try {
      localStorage.setItem(KEY_OFFLINE_PACK_READY, '1');
    } catch {
      // ignore storage errors
    }
  }

  return { cachedCount, totalCount };
}
