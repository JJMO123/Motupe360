export type Language = 'es' | 'en';

export type ThemeMode = 'auto' | 'light' | 'dark';

export type TabKey =
  | 'explore'
  | 'map'
  | 'community'
  | 'businesses'
  | 'about'
  | 'gallery';

export type LocalizedText = {
  es: string;
  en: string;
};

export type GeoCoords = {
  latitude: number;
  longitude: number;
};

export type Coordinates = GeoCoords;

export type MediaUploadTarget = 'community' | 'businesses' | 'cities' | 'music_covers';

export type MediaImageUploadResult = {
  imageUrl: string;
  width: number;
  height: number;
  is360: boolean;
  storedInCloud: boolean;
};

export type PanoramaUploadResult = {
  panoramaUrl: string;
  thumbnailUrl: string;
  previewDataUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  isFull360: boolean;
  storedInCloud: boolean;
};

export type PlaceCategory = 'culture' | 'nature' | 'religious';

export type PlaceHotspot = {
  id: string;
  pitch: number;
  yaw: number;
  title: string;
  titleEn: string;
  detail: string;
  detailEn: string;
};

export type PracticalInfo = {
  bestTime: LocalizedText;
  duration: LocalizedText;
  access: LocalizedText;
  distance: LocalizedText;
};

export type Place = {
  id: string;
  cityId?: string;
  name: string;
  nameEn: string;
  category: PlaceCategory;
  description: string;
  descriptionEn: string;
  description_long: string;
  description_longEn: string;
  thumbnail: string;
  link: string;
  panoramaImage: string;
  originalPanoramaImage: string;
  previewImage: string;
  sourceType?: 'local' | 'google_maps';
  googleMapsEmbedUrl?: string;
  author?: string;
  authorUrl?: string;
  practicalInfo: PracticalInfo;
  hotspots: PlaceHotspot[];
};

export type SuggestedRoute = {
  id: string;
  title: LocalizedText;
  duration: LocalizedText;
  placeIds: string[];
};

export type CachedCustomPlace = {
  id: string;
  cityId?: string;
  name: string;
  nameEn: string;
  category: PlaceCategory;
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

export type CustomPlaceRecord = CachedCustomPlace & {
  createdAtMs: number;
};

export type CityEvent = {
  id: string;
  month: number; // 1-12
  day: number;
  dateLabel: LocalizedText;
  title: LocalizedText;
  detail: LocalizedText;
};

export type CityPreviewSpot = {
  id: string;
  name: LocalizedText;
  category: LocalizedText;
  summary: LocalizedText;
  latitude: number;
  longitude: number;
};

export type CityGuideConfig = {
  id: string;
  name: string;
  shortName: string;
  department: string;
  country: string;
  regionLabel: string;
  center: GeoCoords;
  radiusKm: number;
  defaultZoom: number;
  heroImage: string;
  heroCredit?: string;
  tagline: LocalizedText;
  heroSubtitle: LocalizedText;
  intro: LocalizedText;
  statPlacesFallback: LocalizedText;
  statRoutes: LocalizedText;
  statDistance: LocalizedText;
  transitTitle: LocalizedText;
  transitText: LocalizedText;
  festivitiesTitle: LocalizedText;
  festivitiesText: LocalizedText;
  climateTitle: LocalizedText;
  climateText: LocalizedText;
  foodTitle: LocalizedText;
  foodText: LocalizedText;
  events: CityEvent[];
  previewSpots: CityPreviewSpot[];
};

export type CityList = CityGuideConfig[];

export type CustomCityRecord = {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  department: string;
  country: string;
  regionLabel: string;
  center: GeoCoords;
  radiusKm: number;
  defaultZoom: number;
  heroImage: string;
  heroCredit?: string;
  taglineEs: string;
  taglineEn: string;
  heroSubtitleEs: string;
  heroSubtitleEn: string;
  introEs: string;
  introEn: string;
  statDistanceEs?: string;
  statDistanceEn?: string;
  transitEs: string;
  transitEn: string;
  festivitiesEs: string;
  festivitiesEn: string;
  climateEs: string;
  climateEn: string;
  foodEs: string;
  foodEn: string;
  events: CityEvent[];
  previewSpots: CityPreviewSpot[];
  status: 'active' | 'paused';
  createdAtMs?: number;
};

export type CustomCityInput = {
  slug: string;
  name: string;
  shortName: string;
  department: string;
  country: string;
  regionLabel: string;
  latitude: number;
  longitude: number;
  radiusKm: number;
  defaultZoom: number;
  heroImage: string;
  heroCredit?: string;
  taglineEs: string;
  taglineEn: string;
  heroSubtitleEs: string;
  heroSubtitleEn: string;
  introEs: string;
  introEn: string;
  statDistanceEs?: string;
  statDistanceEn?: string;
  transitEs: string;
  transitEn: string;
  festivitiesEs: string;
  festivitiesEn: string;
  climateEs: string;
  climateEn: string;
  foodEs: string;
  foodEn: string;
  events: CityEvent[];
  previewSpots: CityPreviewSpot[];
  status: 'active' | 'paused';
};

export type PeruLandmarkPreset = {
  id: string;
  name: string;
  subtitle: string;
  cityId: string;
  latitude: number;
  longitude: number;
};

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

export type CachedBusinessListing = BusinessRecord;

export type BusinessPhotoRecord = {
  id: string;
  businessId: string;
  imageDataUrl: string;
  label: string;
  is360: boolean;
  sortOrder: number;
  createdAtMs: number;
};

export type CommunityCategory = 'nature' | 'culture' | 'religious' | 'viewpoint';

export type CommunityPhotoRecord = {
  id: string;
  cityId?: string;
  title: string;
  description: string;
  locationName: string;
  latitude?: number;
  longitude?: number;
  category: CommunityCategory;
  imageDataUrl: string;
  is360: boolean;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason: string;
  createdAtMs: number;
};

export type CachedCommunityPhoto = CommunityPhotoRecord;

export type QueuedCommunitySubmission = {
  id: string;
  cityId?: string;
  title: string;
  description: string;
  locationName: string;
  latitude?: number;
  longitude?: number;
  category: CommunityCategory;
  imageDataUrl: string;
  is360: boolean;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  createdAtMs: number;
};

export type PanoramaModalItem = {
  title: string;
  subtitle?: string;
  description: string;
  imageUrl: string;
  previewUrl?: string;
  thumbnailUrl?: string;
  is360?: boolean;
  authorName?: string;
  authorPhoto?: string;
  whatsapp?: string;
  address?: string;
  schedule?: string;
  latitude?: number;
  longitude?: number;
};

export type PlaceEngagementSummary = {
  commentCount: number;
  averageRating: number;
  ratingCount: number;
};

export type MusicTrackRecord = {
  id: string;
  cityId: string;
  title: string;
  artist: string;
  audioUrl: string;
  coverUrl?: string;
  lyrics?: string;
  durationSec: number;
  sortOrder: number;
  status: 'active' | 'paused';
  createdAtMs: number;
};

export type MusicTrackInput = {
  cityId: string;
  title: string;
  artist: string;
  audioUrl: string;
  coverUrl?: string;
  lyrics?: string;
  durationSec: number;
  sortOrder: number;
  status: 'active' | 'paused';
};

export type CachedMusicTrack = MusicTrackRecord;

