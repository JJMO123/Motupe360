import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MusicTrackInput, MusicTrackRecord } from '../types/app';
import { loadMusicTracksCache, saveMusicTracksCache } from './offlineCache';

export type { MusicTrackInput, MusicTrackRecord };

export function normalizeAudioUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Convert standard Dropbox share links (?dl=0 or ?dl=1) to direct streaming (?raw=1)
  if (/^https:\/\/(www\.)?dropbox\.com\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      url.searchParams.delete('dl');
      url.searchParams.set('raw', '1');
      return url.toString();
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function isValidMusicAudioUrl(url: string): boolean {
  const clean = normalizeAudioUrl(url);
  if (clean.length < 8 || clean.length > 1000) return false;
  if (/^https:\/\/[^\s]+$/i.test(clean)) return true;
  if (clean.startsWith('/assets/') && clean.length >= 9) return true;
  return false;
}

export function formatDurationLabel(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
  const rounded = Math.floor(totalSeconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function mapMusicTrackDoc(docSnap: {
  id: string;
  data: () => Record<string, unknown>;
}): MusicTrackRecord {
  const data = docSnap.data();
  const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
  const rawCityId =
    typeof data.cityId === 'string' && /^[a-z0-9_-]{2,40}$/.test(data.cityId.trim())
      ? data.cityId.trim()
      : 'motupe';
  const durationSec =
    typeof data.durationSec === 'number' && Number.isFinite(data.durationSec)
      ? Math.max(0, Math.min(3600, Math.round(data.durationSec)))
      : 0;
  const sortOrder =
    typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder)
      ? Math.max(0, Math.min(500, Math.round(data.sortOrder)))
      : 10;

  return {
    id: docSnap.id,
    cityId: rawCityId,
    title: String(data.title ?? '').trim(),
    artist: String(data.artist ?? 'Junior Mattos · IA').trim() || 'Junior Mattos · IA',
    audioUrl: String(data.audioUrl ?? '').trim(),
    coverUrl: typeof data.coverUrl === 'string' && data.coverUrl.trim() ? data.coverUrl.trim() : undefined,
    lyrics: typeof data.lyrics === 'string' && data.lyrics.trim() ? data.lyrics.trim() : undefined,
    durationSec,
    sortOrder,
    status: data.status === 'paused' ? 'paused' : 'active',
    createdAtMs: createdAt?.toMillis ? createdAt.toMillis() : 0,
  };
}

function sortTracks(list: MusicTrackRecord[]): MusicTrackRecord[] {
  return [...list].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return b.createdAtMs - a.createdAtMs;
  });
}

export function subscribeActiveMusicTracks(
  onUpdate: (tracks: MusicTrackRecord[]) => void
): () => void {
  let active = true;

  void loadMusicTracksCache().then((cached) => {
    if (active && cached.length > 0) {
      onUpdate(sortTracks(cached.filter((t) => t.status === 'active')));
    }
  });

  const q = query(collection(db, 'music_tracks'), where('status', '==', 'active'));
  const unsub = onSnapshot(
    q,
    (snap) => {
      const items = sortTracks(
        snap.docs.map((d) => mapMusicTrackDoc({ id: d.id, data: () => d.data() }))
      );
      onUpdate(items);
      void saveMusicTracksCache(items);
    },
    (err) => {
      console.warn('Could not listen to music_tracks:', err);
    }
  );

  return () => {
    active = false;
    unsub();
  };
}

export async function fetchAllMusicTracksAdmin(): Promise<MusicTrackRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'music_tracks'));
    return sortTracks(snap.docs.map((d) => mapMusicTrackDoc({ id: d.id, data: () => d.data() })));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'music_tracks');
  }
}

function sanitizeTrackPayload(input: MusicTrackInput) {
  const cleanCityId = /^[a-z0-9_-]{2,40}$/.test(input.cityId.trim())
    ? input.cityId.trim()
    : 'motupe';
  const cleanTitle = input.title.trim().slice(0, 100);
  const cleanArtist = (input.artist.trim() || 'Junior Mattos · IA').slice(0, 80);
  const cleanAudioUrl = normalizeAudioUrl(input.audioUrl).slice(0, 1000);
  const cleanCoverUrl = (input.coverUrl || '').trim();
  const cleanLyrics = (input.lyrics || '').trim().slice(0, 2000);
  const durationSec = Math.max(0, Math.min(3600, Math.round(input.durationSec || 0)));
  const sortOrder = Math.max(0, Math.min(500, Math.round(input.sortOrder ?? 10)));
  const status: 'active' | 'paused' = input.status === 'paused' ? 'paused' : 'active';

  const payload: Record<string, unknown> = {
    cityId: cleanCityId,
    title: cleanTitle,
    artist: cleanArtist,
    audioUrl: cleanAudioUrl,
    durationSec,
    sortOrder,
    status,
    updatedAt: serverTimestamp(),
  };

  if (cleanCoverUrl) {
    payload.coverUrl = cleanCoverUrl;
  } else {
    payload.coverUrl = '';
  }

  payload.lyrics = cleanLyrics;
  return payload;
}

export async function createMusicTrack(input: MusicTrackInput): Promise<string> {
  const id = `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `music_tracks/${id}`;
  try {
    await setDoc(doc(db, 'music_tracks', id), {
      ...sanitizeTrackPayload(input),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMusicTrack(
  id: string,
  input: MusicTrackInput
): Promise<void> {
  const path = `music_tracks/${id}`;
  try {
    await updateDoc(doc(db, 'music_tracks', id), sanitizeTrackPayload(input));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setMusicTrackStatus(
  id: string,
  status: 'active' | 'paused'
): Promise<void> {
  const path = `music_tracks/${id}`;
  try {
    await updateDoc(doc(db, 'music_tracks', id), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMusicTrack(id: string): Promise<void> {
  const path = `music_tracks/${id}`;
  try {
    await deleteDoc(doc(db, 'music_tracks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
