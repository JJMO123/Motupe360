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
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  BusinessCategory,
  BusinessPhotoRecord,
  BusinessPlanTier,
  BusinessRecord,
} from '../types/app';

export type {
  BusinessCategory,
  BusinessPhotoRecord,
  BusinessPlanTier,
  BusinessRecord,
};

export function parseBusinessPlanTier(raw: unknown): BusinessPlanTier {
  if (raw === 'tourist') return 'tourist';
  if (raw === 'featured') return 'featured';
  return 'standard';
}

export function getPlanTierRank(tier: BusinessPlanTier): number {
  if (tier === 'tourist') return 0;
  if (tier === 'featured') return 1;
  return 2;
}

export function getBusinessShareUrl(bizId: string): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/#/businesses?biz=${encodeURIComponent(bizId)}`;
}

export function mapBusinessDoc(docSnap: {
  id: string;
  data: () => Record<string, unknown>;
}): BusinessRecord {
  const data = docSnap.data();
  const rawCategory = String(data.category ?? 'restaurant');
  const category: BusinessCategory =
    rawCategory === 'lodging' ||
    rawCategory === 'crafts' ||
    rawCategory === 'tours' ||
    rawCategory === 'services'
      ? rawCategory
      : 'restaurant';
  const planTier = parseBusinessPlanTier(data.planTier);
  const is360 = typeof data.is360 === 'boolean' ? data.is360 : planTier !== 'standard';
  const promoText = typeof data.promoText === 'string' ? data.promoText.trim() : '';
  const passportBenefit =
    typeof data.passportBenefit === 'string' ? data.passportBenefit.trim() : '';

  const cityId =
    typeof data.cityId === 'string' && data.cityId.trim() ? data.cityId.trim() : 'motupe';

  return {
    id: docSnap.id,
    cityId,
    name: String(data.name ?? ''),
    category,
    description: String(data.description ?? ''),
    address: String(data.address ?? ''),
    whatsapp: String(data.whatsapp ?? ''),
    schedule: String(data.schedule ?? ''),
    latitude: typeof data.latitude === 'number' ? data.latitude : -6.153,
    longitude: typeof data.longitude === 'number' ? data.longitude : -79.714,
    imageDataUrl: String(data.imageDataUrl ?? ''),
    planTier,
    is360,
    promoText,
    passportBenefit,
    status: data.status === 'paused' ? 'paused' : 'active',
    membershipExpiresAtMs:
      typeof data.membershipExpiresAtMs === 'number' ? data.membershipExpiresAtMs : 0,
  };
}

export function mapBusinessPhotoDoc(
  businessId: string,
  docSnap: {
    id: string;
    data: () => Record<string, unknown>;
  }
): BusinessPhotoRecord {
  const data = docSnap.data();
  const createdAt = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id: docSnap.id,
    businessId: String(data.businessId || businessId),
    imageDataUrl: String(data.imageDataUrl ?? ''),
    label: String(data.label ?? 'Vista 360°'),
    is360: typeof data.is360 === 'boolean' ? data.is360 : true,
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
    createdAtMs: typeof createdAt?.toMillis === 'function' ? createdAt.toMillis() : 0,
  };
}

function sortBusinessPhotos(items: BusinessPhotoRecord[]): BusinessPhotoRecord[] {
  return [...items].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAtMs - b.createdAtMs;
  });
}

export function subscribeBusinessPhotos(
  businessId: string,
  onUpdate: (items: BusinessPhotoRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'businesses', businessId, 'photos'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapBusinessPhotoDoc(businessId, { id: d.id, data: () => d.data() }))
        .filter((item) => item.imageDataUrl.length >= 12);
      onUpdate(sortBusinessPhotos(items));
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function fetchBusinessPhotos(businessId: string): Promise<BusinessPhotoRecord[]> {
  const snap = await getDocs(collection(db, 'businesses', businessId, 'photos'));
  const items = snap.docs
    .map((d) => mapBusinessPhotoDoc(businessId, { id: d.id, data: () => d.data() }))
    .filter((item) => item.imageDataUrl.length >= 12);
  return sortBusinessPhotos(items);
}

export async function addBusinessPhoto(
  businessId: string,
  input: {
    imageDataUrl: string;
    label: string;
    is360: boolean;
    sortOrder: number;
  }
): Promise<string> {
  const photoId = `bp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await setDoc(doc(db, 'businesses', businessId, 'photos', photoId), {
    businessId,
    imageDataUrl: input.imageDataUrl.trim(),
    label: input.label.trim().slice(0, 80) || 'Vista 360°',
    is360: Boolean(input.is360),
    sortOrder: Math.min(100, Math.max(0, Math.round(input.sortOrder))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return photoId;
}

export async function updateBusinessPhoto(
  businessId: string,
  photoId: string,
  patch: {
    imageDataUrl?: string;
    label?: string;
    is360?: boolean;
    sortOrder?: number;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.imageDataUrl === 'string') {
    payload.imageDataUrl = patch.imageDataUrl.trim();
  }
  if (typeof patch.label === 'string') {
    payload.label = patch.label.trim().slice(0, 80) || 'Vista 360°';
  }
  if (typeof patch.is360 === 'boolean') {
    payload.is360 = patch.is360;
  }
  if (typeof patch.sortOrder === 'number') {
    payload.sortOrder = Math.min(100, Math.max(0, Math.round(patch.sortOrder)));
  }
  await updateDoc(doc(db, 'businesses', businessId, 'photos', photoId), payload);
}

export async function deleteBusinessPhoto(businessId: string, photoId: string): Promise<void> {
  await deleteDoc(doc(db, 'businesses', businessId, 'photos', photoId));
}

