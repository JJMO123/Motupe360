import { getApp } from 'firebase/app';
import { getDownloadURL, getStorage, ref, uploadBytes } from 'firebase/storage';
import { auth } from '../firebase';
import {
  compressImageFileToDataUrl,
  compressPanoramaAndThumbnail,
  renderHighResImageBlob,
  renderHighResPanoramaAndThumbBlobs,
} from './imageStitcher';

export type MediaUploadTarget = 'community' | 'businesses' | 'cities';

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
): Promise<{
  imageUrl: string;
  width: number;
  height: number;
  is360: boolean;
  storedInCloud: boolean;
}> {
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
): Promise<{
  panoramaUrl: string;
  thumbnailUrl: string;
  previewDataUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  isFull360: boolean;
  storedInCloud: boolean;
}> {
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
