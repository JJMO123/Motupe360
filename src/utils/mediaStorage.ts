import { getApp } from 'firebase/app';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { auth } from '../firebase';
import type {
  MediaImageUploadResult,
  MediaUploadTarget,
  PanoramaUploadResult,
} from '../types/app';
import {
  compressImageFileToDataUrl,
  compressPanoramaAndThumbnail,
  renderHighResImageBlob,
  renderHighResPanoramaAndThumbBlobs,
} from './imageStitcher';

export type { MediaImageUploadResult, MediaUploadTarget, PanoramaUploadResult };

const STORAGE_UPLOAD_TIMEOUT_MS = 12000;

function sanitizePathSegment(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 48) || 'media'
  );
}

async function uploadBlobToStorage(
  storagePath: string,
  blob: Blob,
  contentType = 'image/jpeg'
): Promise<string | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }
  if (!auth.currentUser) {
    return null;
  }

  let timeoutId: number | undefined;
  try {
    const storage = getStorage(getApp());
    const storageRef = ref(storage, storagePath);

    const uploadPromise = (async () => {
      await uploadBytes(storageRef, blob, {
        contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      });
      return await getDownloadURL(storageRef);
    })();

    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutId = window.setTimeout(() => resolve(null), STORAGE_UPLOAD_TIMEOUT_MS);
    });

    const url = await Promise.race([uploadPromise, timeoutPromise]);
    return typeof url === 'string' && url.startsWith('https://') ? url : null;
  } catch (err) {
    console.warn('Firebase Storage upload fallback to compressed data URL:', err);
    return null;
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}

export async function uploadHighResPhotoWithFallback(
  file: File | Blob,
  folder: MediaUploadTarget,
  idHint: string,
  is360 = false
): Promise<MediaImageUploadResult> {
  const maxWidth = is360 ? 4096 : 2560;
  try {
    const { blob, width, height, aspectRatio } = await renderHighResImageBlob(
      file,
      maxWidth,
      0.86
    );
    const uidPart = auth.currentUser?.uid
      ? sanitizePathSegment(auth.currentUser.uid)
      : 'anon';
    const fileName = `${Date.now()}_${sanitizePathSegment(idHint)}.jpg`;
    const storagePath = `${folder}/${uidPart}/${fileName}`;
    const cloudUrl = await uploadBlobToStorage(storagePath, blob, 'image/jpeg');
    if (cloudUrl) {
      return {
        imageUrl: cloudUrl,
        width,
        height,
        is360: is360 || aspectRatio >= 1.55,
        storedInCloud: true,
      };
    }
  } catch (err) {
    console.warn('High-res photo render failed, falling back to compressed data URL:', err);
  }

  const fallback = await compressImageFileToDataUrl(file);
  const ratio = fallback.width / Math.max(1, fallback.height);
  return {
    imageUrl: fallback.dataUrl,
    width: fallback.width,
    height: fallback.height,
    is360: is360 || ratio >= 1.55,
    storedInCloud: false,
  };
}

export async function uploadPanorama4KWithFallback(
  file: File | Blob,
  placeHint: string
): Promise<PanoramaUploadResult> {
  // Always prepare a compact preview dataUrl for instant Gemini AI visual hints & offline fallback
  const compact = await compressPanoramaAndThumbnail(file);

  try {
    const hires = await renderHighResPanoramaAndThumbBlobs(file, 6144, 0.88);
    const uidPart = auth.currentUser?.uid
      ? sanitizePathSegment(auth.currentUser.uid)
      : 'admin';
    const baseName = `${Date.now()}_${sanitizePathSegment(placeHint)}`;
    const [panoCloudUrl, thumbCloudUrl] = await Promise.all([
      uploadBlobToStorage(
        `custom_places/${uidPart}/${baseName}_pano.jpg`,
        hires.panoramaBlob,
        'image/jpeg'
      ),
      uploadBlobToStorage(
        `custom_places/${uidPart}/${baseName}_thumb.jpg`,
        hires.thumbnailBlob,
        'image/jpeg'
      ),
    ]);

    if (panoCloudUrl) {
      return {
        panoramaUrl: panoCloudUrl,
        thumbnailUrl: thumbCloudUrl || compact.thumbnailDataUrl,
        previewDataUrl: compact.thumbnailDataUrl,
        width: hires.width,
        height: hires.height,
        aspectRatio: hires.aspectRatio,
        isFull360: hires.isFull360,
        storedInCloud: true,
      };
    }
  } catch (err) {
    console.warn('4K-6K panorama upload failed, using compressed Firestore fallback:', err);
  }

  return {
    panoramaUrl: compact.panoramaDataUrl,
    thumbnailUrl: compact.thumbnailDataUrl,
    previewDataUrl: compact.thumbnailDataUrl,
    width: compact.width,
    height: compact.height,
    aspectRatio: compact.aspectRatio,
    isFull360: compact.isFull360,
    storedInCloud: false,
  };
}

export type AudioUploadResult = {
  audioUrl: string;
  durationSec: number;
};

const MAX_AUDIO_SIZE_BYTES = 20 * 1024 * 1024;
const ALLOWED_AUDIO_EXT_RE = /\.(mp3|m4a|wav|ogg|aac|webm)$/i;

export async function extractAudioFileDurationSec(source: File | Blob | string): Promise<number> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return 0;
  const isString = typeof source === 'string';
  const objectUrl = isString ? source : URL.createObjectURL(source);
  return await new Promise<number>((resolve) => {
    const audio = new Audio();
    audio.preload = 'metadata';
    let settled = false;
    const finish = (secs: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      if (!isString) {
        URL.revokeObjectURL(objectUrl);
      }
      resolve(Number.isFinite(secs) && secs > 0 ? Math.min(3600, Math.round(secs)) : 0);
    };
    const timer = window.setTimeout(() => finish(0), 6000);
    audio.onloadedmetadata = () => finish(audio.duration);
    audio.onerror = () => finish(0);
    audio.src = objectUrl;
  });
}

export async function uploadAudioFileToStorage(
  file: File,
  idHint: string,
  onProgress?: (pct: number) => void
): Promise<AudioUploadResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Sin conexión a internet. Conéctate para subir la canción.');
  }
  if (!auth.currentUser) {
    throw new Error('Inicia sesión como administrador para subir canciones.');
  }
  const looksLikeAudio =
    file.type.startsWith('audio/') || ALLOWED_AUDIO_EXT_RE.test(file.name);
  if (!looksLikeAudio) {
    throw new Error('Selecciona un archivo de audio válido (.mp3, .m4a, .wav, .ogg o .aac).');
  }
  if (file.size > MAX_AUDIO_SIZE_BYTES) {
    throw new Error('El archivo de audio supera el límite de 20 MB.');
  }

  const durationSec = await extractAudioFileDurationSec(file);
  const { uploadBytesResumable } = await import('firebase/storage');
  const storage = getStorage(getApp());
  const uidPart = sanitizePathSegment(auth.currentUser.uid);
  const extMatch = file.name.match(ALLOWED_AUDIO_EXT_RE);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'mp3';
  const safeBase = sanitizePathSegment(idHint || file.name.replace(/\.[^.]+$/, ''));
  const storagePath = `music_tracks/${uidPart}/${Date.now()}_${safeBase}.${ext}`;
  const storageRef = ref(storage, storagePath);

  const audioUrl = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type || 'audio/mpeg',
      cacheControl: 'public, max-age=31536000, immutable',
    });

    let lastBytes = 0;
    const stallTimer = window.setInterval(() => {
      if (task.snapshot.bytesTransferred === lastBytes && task.snapshot.bytesTransferred === 0) {
        window.clearInterval(stallTimer);
        task.cancel();
        reject(
          new Error(
            'Firebase Storage no respondió a tiempo. Verifica las reglas de Storage o pega el enlace HTTPS directo de la canción.'
          )
        );
      }
      lastBytes = task.snapshot.bytesTransferred;
    }, 15000);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0) {
          onProgress?.(Math.min(99, Math.round((snap.bytesTransferred / snap.totalBytes) * 100)));
        }
      },
      (err) => {
        window.clearInterval(stallTimer);
        reject(
          new Error(
            err?.message?.includes('unauthorized') || err?.code === 'storage/unauthorized'
              ? 'No tienes permisos en Firebase Storage para subir audio. Puedes pegar una URL HTTPS directa de la canción.'
              : 'No se pudo subir el audio a Firebase Storage. También puedes pegar una URL HTTPS directa.'
          )
        );
      },
      async () => {
        window.clearInterval(stallTimer);
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve(url);
        } catch {
          reject(new Error('No se pudo obtener el enlace público del audio subido.'));
        }
      }
    );
  });

  return { audioUrl, durationSec };
}
