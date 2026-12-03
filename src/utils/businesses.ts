export type BusinessCategory =
  | 'restaurant'
  | 'lodging'
  | 'crafts'
  | 'tours'
  | 'services';

export type BusinessPlanTier = 'standard' | 'featured' | 'tourist';

export type BusinessRecord = {
  id: string;
  cityId?: string;
  name: string;
  category: BusinessCategory;
  description: string;
  address: string;
  whatsapp: string;
  schedule: string;
  latitude: number;
  longitude: number;
  imageDataUrl: string;
  planTier: BusinessPlanTier;
  is360?: boolean;
  promoText?: string;
  passportBenefit?: string;
  status: 'active' | 'paused';
  membershipExpiresAtMs: number;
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
