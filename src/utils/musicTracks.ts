import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { MusicTrackInput, MusicTrackRecord } from '../types/app';
import { resolveAudioMimeType } from './mediaStorage';
import {
  getCachedAudioBlob,
  loadMusicTracksCache,
  saveCachedAudioBlob,
  saveMusicTracksCache,
} from './offlineCache';

export type { MusicTrackInput, MusicTrackRecord };

export const FIRESTORE_AUDIO_PREFIX = 'firestore-audio://';
const CHUNK_RAW_BYTES = 330_000; // Divisible by 3 -> ~440k base64 chars per doc (< 1 MiB limit)
const FIRESTORE_AUDIO_URL_RE = /^firestore-audio:\/\/[a-zA-Z0-9_-]+$/;

export function isFirestoreAudioUrl(url: string): boolean {
  return FIRESTORE_AUDIO_URL_RE.test(url.trim());
}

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
  if (isFirestoreAudioUrl(clean)) return true;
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

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, Math.min(i + step, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  return btoa(binary);
}

function base64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function deleteTrackChunksFromFirestore(trackId: string): Promise<void> {
  try {
    const snap = await getDocs(collection(db, 'music_tracks', trackId, 'chunks'));
    if (snap.empty) return;
    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 10) {
      await Promise.all(docs.slice(i, i + 10).map((d) => deleteDoc(d.ref)));
    }
  } catch (err) {
    console.warn('Could not clean old audio chunks:', err);
  }
}

export async function uploadTrackChunksToFirestore(
  trackId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<void> {
  const mimeType = resolveAudioMimeType(file);
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const totalChunks = Math.max(1, Math.ceil(bytes.length / CHUNK_RAW_BYTES));
  if (totalChunks > 41) {
    throw new Error('El archivo de audio supera el límite admitido para guardado en la nube.');
  }

  await deleteTrackChunksFromFirestore(trackId);

  let uploaded = 0;
  const tasks: Array<() => Promise<void>> = [];

  for (let index = 0; index < totalChunks; index += 1) {
    const start = index * CHUNK_RAW_BYTES;
    const end = Math.min(start + CHUNK_RAW_BYTES, bytes.length);
    const slice = bytes.subarray(start, end);
    const base64 = uint8ArrayToBase64(slice);
    const chunkId = `chunk_${String(index).padStart(3, '0')}`;
    const path = `music_tracks/${trackId}/chunks/${chunkId}`;

    tasks.push(async () => {
      try {
        await setDoc(doc(db, 'music_tracks', trackId, 'chunks', chunkId), {
          trackId,
          index,
          mimeType,
          data: base64,
          createdAt: serverTimestamp(),
        });
        uploaded += 1;
        onProgress?.(Math.min(99, Math.round((uploaded / totalChunks) * 100)));
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    });
  }

  for (let i = 0; i < tasks.length; i += 4) {
    await Promise.all(tasks.slice(i, i + 4).map((fn) => fn()));
  }

  await saveCachedAudioBlob(trackId, file);
  onProgress?.(100);
}

export async function createMusicTrackWithAudio(
  input: MusicTrackInput,
  audioFile?: File | null,
  onProgress?: (pct: number) => void
): Promise<string> {
  if (!audioFile) {
    return await createMusicTrack(input);
  }

  const id = `track_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `music_tracks/${id}`;
  const firestoreUrl = `${FIRESTORE_AUDIO_PREFIX}${id}`;

  try {
    await setDoc(doc(db, 'music_tracks', id), {
      ...sanitizeTrackPayload({
        ...input,
        audioUrl: firestoreUrl,
        status: 'paused',
      }),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  try {
    await uploadTrackChunksToFirestore(id, audioFile, onProgress);
    if (input.status === 'active') {
      await setMusicTrackStatus(id, 'active');
    }
    return id;
  } catch (err) {
    await deleteTrackChunksFromFirestore(id);
    await deleteDoc(doc(db, 'music_tracks', id)).catch(() => undefined);
    throw err;
  }
}

export async function updateMusicTrackWithAudio(
  id: string,
  input: MusicTrackInput,
  audioFile?: File | null,
  onProgress?: (pct: number) => void
): Promise<void> {
  const path = `music_tracks/${id}`;
  if (!audioFile) {
    await updateMusicTrack(id, input);
    if (!isFirestoreAudioUrl(input.audioUrl)) {
      await deleteTrackChunksFromFirestore(id);
    }
    return;
  }

  const firestoreUrl = `${FIRESTORE_AUDIO_PREFIX}${id}`;
  try {
    await updateDoc(
      doc(db, 'music_tracks', id),
      sanitizeTrackPayload({
        ...input,
        audioUrl: firestoreUrl,
        status: 'paused',
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await uploadTrackChunksToFirestore(id, audioFile, onProgress);
  if (input.status === 'active') {
    await setMusicTrackStatus(id, 'active');
  }
}

export async function resolveMusicTrackPlayableUrl(
  audioUrl: string
): Promise<{ src: string; isObjectUrl: boolean }> {
  const clean = normalizeAudioUrl(audioUrl);
  if (!isFirestoreAudioUrl(clean)) {
    return { src: clean, isObjectUrl: false };
  }

  const trackId = clean.slice(FIRESTORE_AUDIO_PREFIX.length);
  const cachedBlob = await getCachedAudioBlob(trackId);
  if (cachedBlob) {
    return { src: URL.createObjectURL(cachedBlob), isObjectUrl: true };
  }

  const snap = await getDocs(
    query(collection(db, 'music_tracks', trackId, 'chunks'), orderBy('index', 'asc'))
  );
  if (snap.empty) {
    throw new Error('No se encontraron los fragmentos del audio en Firestore.');
  }

  let mimeType = 'audio/mpeg';
  const parts: Uint8Array<ArrayBuffer>[] = [];
  snap.docs.forEach((d) => {
    const data = d.data() as { mimeType?: unknown; data?: unknown };
    if (typeof data.mimeType === 'string' && data.mimeType.startsWith('audio/')) {
      mimeType = data.mimeType;
    }
    if (typeof data.data === 'string' && data.data.length > 0) {
      parts.push(base64ToUint8Array(data.data));
    }
  });

  if (parts.length === 0) {
    throw new Error('El audio guardado no contiene datos reproducibles.');
  }

  const blob = new Blob(parts, { type: mimeType });
  await saveCachedAudioBlob(trackId, blob);
  return { src: URL.createObjectURL(blob), isObjectUrl: true };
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
    await deleteTrackChunksFromFirestore(id);
    await deleteDoc(doc(db, 'music_tracks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
