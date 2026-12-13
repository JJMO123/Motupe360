import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { places } from '../data/places';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { PlaceEngagementSummary } from '../types/app';
import {
  getSavedPlaces,
  getVisitedPlaceIds,
  replaceSavedAndVisitedFromCloud,
} from './storage';

export type { PlaceEngagementSummary };

let cachedSummaries: Record<string, PlaceEngagementSummary> | null = null;
let cachedAtMs = 0;
const CACHE_TTL_MS = 45_000;

export function invalidatePlaceSummaryCache(): void {
  cachedSummaries = null;
  cachedAtMs = 0;
}

export async function fetchPlaceEngagementSummaries(
  placeIds?: string[]
): Promise<Record<string, PlaceEngagementSummary>> {
  const targetIds = Array.from(
    new Set([...places.map((p) => p.id), ...(placeIds ?? [])])
  ).filter((id) => typeof id === 'string' && VALID_PLACE_ID_REGEX.test(id));

  if (
    cachedSummaries &&
    Date.now() - cachedAtMs < CACHE_TTL_MS &&
    targetIds.every((id) => Object.prototype.hasOwnProperty.call(cachedSummaries, id))
  ) {
    return cachedSummaries;
  }

  const summaries: Record<string, PlaceEngagementSummary> = {};
  for (const id of targetIds) {
    summaries[id] = { commentCount: 0, averageRating: 0, ratingCount: 0 };
  }

  try {
    await Promise.all(
      targetIds.map(async (placeId) => {
        const [commentsSnap, ratingsSnap] = await Promise.all([
          getDocs(query(collection(db, 'comments'), where('placeId', '==', placeId))),
          getDocs(query(collection(db, 'ratings'), where('placeId', '==', placeId))),
        ]);

        let starTotal = 0;
        let starCount = 0;
        ratingsSnap.forEach((docSnap) => {
          const stars = docSnap.data()?.stars;
          if (typeof stars === 'number' && stars >= 1 && stars <= 5) {
            starTotal += stars;
            starCount += 1;
          }
        });

        summaries[placeId] = {
          commentCount: commentsSnap.size,
          averageRating: starCount > 0 ? Math.round((starTotal / starCount) * 10) / 10 : 0,
          ratingCount: starCount,
        };
      })
    );

    cachedSummaries = summaries;
    cachedAtMs = Date.now();
    return summaries;
  } catch (error) {
    console.warn('Could not load place engagement summaries:', error);
    return summaries;
  }
}

const VALID_PLACE_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

function sanitizeIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (
      typeof id === 'string' &&
      VALID_PLACE_ID_REGEX.test(id) &&
      !seen.has(id) &&
      out.length < 80
    ) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

export async function syncUserProgressOnLogin(uid: string): Promise<void> {
  const path = `user_progress/${uid}`;
  const ref = doc(db, 'user_progress', uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const localSavedIds = getSavedPlaces().map((s) => s.id);
  const localVisitedIds = getVisitedPlaceIds();

  if (!snap.exists()) {
    const mergedSaved = sanitizeIds(localSavedIds);
    const mergedVisited = sanitizeIds(localVisitedIds);
    try {
      await setDoc(ref, {
        uid,
        savedIds: mergedSaved,
        visitedIds: mergedVisited,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
    return;
  }

  const remoteSaved = sanitizeIds(snap.data()?.savedIds);
  const remoteVisited = sanitizeIds(snap.data()?.visitedIds);
  const mergedSaved = sanitizeIds([...remoteSaved, ...localSavedIds]);
  const mergedVisited = sanitizeIds([...remoteVisited, ...localVisitedIds]);

  replaceSavedAndVisitedFromCloud(mergedSaved, mergedVisited);

  const changedRemote =
    mergedSaved.length !== remoteSaved.length ||
    mergedVisited.length !== remoteVisited.length;

  if (changedRemote) {
    try {
      await updateDoc(ref, {
        savedIds: mergedSaved,
        visitedIds: mergedVisited,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function pushUserProgressToCloud(uid: string): Promise<void> {
  const path = `user_progress/${uid}`;
  const ref = doc(db, 'user_progress', uid);
  const savedIds = sanitizeIds(getSavedPlaces().map((s) => s.id));
  const visitedIds = sanitizeIds(getVisitedPlaceIds());

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        savedIds,
        visitedIds,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        savedIds,
        visitedIds,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
