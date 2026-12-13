import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Eye,
  FileBarChart2,
  FileDown,
  Flag,
  Globe2,
  ImagePlus,
  Loader2,
  LocateFixed,
  Monitor,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Store,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useMusic } from '../context/MusicContext';
import {
  cityConfigToCustomCityRecord,
  CityEvent,
  CityGuideConfig,
  CityPreviewSpot,
  createCustomCity,
  CustomCityRecord,
  DEFAULT_CITY_ID,
  deleteCustomCity,
  getCityById,
  mapCustomCityRecordToConfig,
  PERU_CITIES,
  setCustomCityStatus,
  subscribeAllCustomCitiesAdmin,
  updateCustomCity,
  useAllCities,
} from '../data/cities';
import {
  extractCoordinatesFromMapsUrl,
  extractGoogleMapsEmbedSrc,
  getPlaceText,
  Place,
  PlaceCategory,
  places,
} from '../data/places';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import {
  addBusinessPhoto,
  BusinessCategory,
  BusinessPhotoRecord,
  BusinessPlanTier,
  BusinessRecord,
  deleteBusinessPhoto,
  fetchBusinessPhotos,
  getBusinessShareUrl,
  mapBusinessDoc,
  updateBusinessPhoto,
} from '../utils/businesses';
import { CommunityCategory, CommunityPhotoRecord } from '../screens/CommunityScreen';
import { invalidatePlaceSummaryCache } from '../utils/cloudSync';
import {
  CustomPlaceRecord,
  customPlaceToPlace,
  mapCustomPlaceDoc,
  placeToCustomPlaceRecord,
} from '../utils/customPlaces';
import {
  buildAssetLinksJson,
  DEFAULT_ANDROID_APK_CONFIG,
  fetchAndroidApkConfig,
  isValidHttpsApkUrl,
  saveAndroidApkConfig,
} from '../utils/androidApk';
import { APP_VERSION } from '../utils/pwaUpdates';
import {
  extractAudioFileDurationSec,
  uploadAudioFileWithFallback,
  uploadHighResPhotoWithFallback,
  uploadPanorama4KWithFallback,
} from '../utils/mediaStorage';
import {
  createMusicTrackWithAudio,
  deleteMusicTrack,
  fetchAllMusicTracksAdmin,
  formatDurationLabel,
  isFirestoreAudioUrl,
  isValidMusicAudioUrl,
  MusicTrackRecord,
  normalizeAudioUrl,
  resolveMusicTrackPlayableUrl,
  setMusicTrackStatus,
  updateMusicTrackWithAudio,
} from '../utils/musicTracks';
import { PanoramaModal, PanoramaModalItem } from './PanoramaModal';
import { QRCodeModal } from './QRCodeModal';

type AdminUserRecord = {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  visitCount: number;
  lastPlaceId: string;
  deviceType: string;
  lastSeenAtMs: number;
};

type AdminVisitRecord = {
  id: string;
  visitorId: string;
  uid: string;
  visitorName: string;
  screen: string;
  placeId: string;
  deviceType: string;
  lang: string;
  referrer: string;
  createdAtMs: number;
};

type AdminCommentRecord = {
  id: string;
  placeId: string;
  placeName: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAtMs: number;
};

type AdminReportRecord = {
  id: string;
  commentId: string;
  placeName: string;
  commentText: string;
  commentAuthorName: string;
  reporterName: string;
  reason: string;
  createdAtMs: number;
};

type AdminInquiryRecord = {
  id: string;
  planTier: BusinessPlanTier;
  businessName: string;
  category: BusinessCategory;
  contactName: string;
  whatsapp: string;
  notes: string;
  createdAtMs: number;
};

type AnalyticsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  activeCityId?: string;
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function formatDateTime(ms: number, lang: Language): string {
  if (!ms) return '-';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-PE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '-';
  }
}

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  isOpen,
  onClose,
  lang,
  activeCityId = DEFAULT_CITY_ID,
}) => {
  const { isAdmin } = useAuth();
  const { currentTrack, isPlaying, playTrack, togglePlay } = useMusic();
  const allCities = useAllCities();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'places'
    | 'cities'
    | 'community'
    | 'businesses'
    | 'android'
    | 'music'
    | 'users'
    | 'comments'
    | 'reports'
  >('overview');

  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [visits, setVisits] = useState<AdminVisitRecord[]>([]);
  const [comments, setComments] = useState<AdminCommentRecord[]>([]);
  const [reports, setReports] = useState<AdminReportRecord[]>([]);
  const [communityPhotos, setCommunityPhotos] = useState<CommunityPhotoRecord[]>([]);
  const [businesses, setBusinesses] = useState<BusinessRecord[]>([]);
  const [businessInquiries, setBusinessInquiries] = useState<AdminInquiryRecord[]>([]);
  const [customPlaces, setCustomPlaces] = useState<CustomPlaceRecord[]>([]);
  const [customCities, setCustomCities] = useState<CustomCityRecord[]>([]);
  const [previewItem, setPreviewItem] = useState<PanoramaModalItem | null>(null);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});

  // Admin Community photo edit state
  const [editingCommId, setEditingCommId] = useState<string | null>(null);
  const [editCommTitle, setEditCommTitle] = useState('');
  const [editCommLocation, setEditCommLocation] = useState('');
  const [editCommCityId, setEditCommCityId] = useState(activeCityId || DEFAULT_CITY_ID);
  const [editCommCategory, setEditCommCategory] = useState<CommunityCategory>('viewpoint');
  const [editCommDescription, setEditCommDescription] = useState('');
  const [editCommImageDataUrl, setEditCommImageDataUrl] = useState('');
  const [editCommIs360, setEditCommIs360] = useState(true);
  const [editCommError, setEditCommError] = useState<string | null>(null);
  const [savingCommEdit, setSavingCommEdit] = useState(false);
  const editCommFileRef = useRef<HTMLInputElement | null>(null);

  // Custom 360° place form state
  const [placeCityFilter, setPlaceCityFilter] = useState<string>('all');
  const [showPlaceForm, setShowPlaceForm] = useState(false);
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [placeCityId, setPlaceCityId] = useState(activeCityId || DEFAULT_CITY_ID);
  const [placeName, setPlaceName] = useState('');
  const [placeNameEn, setPlaceNameEn] = useState('');
  const [placeCategory, setPlaceCategory] = useState<PlaceCategory>('nature');
  const [placeDesc, setPlaceDesc] = useState('');
  const [placeDescEn, setPlaceDescEn] = useState('');
  const [placeDescLong, setPlaceDescLong] = useState('');
  const [placeDescLongEn, setPlaceDescLongEn] = useState('');
  const [placeBestTime, setPlaceBestTime] = useState('Mañanas y atardeceres');
  const [placeDuration, setPlaceDuration] = useState('25–40 min');
  const [placeAccess, setPlaceAccess] = useState('Acceso libre · Mototaxi o a pie');
  const [placeDistance, setPlaceDistance] = useState('A 5 min de la Plaza de Armas');
  const [placeLatitude, setPlaceLatitude] = useState('-6.1530');
  const [placeLongitude, setPlaceLongitude] = useState('-79.7140');
  const [placeSourceType, setPlaceSourceType] = useState<'local' | 'google_maps'>('local');
  const [placeGoogleMapsEmbed, setPlaceGoogleMapsEmbed] = useState('');
  const [placeMapsCoordsLink, setPlaceMapsCoordsLink] = useState('');
  const [placeAuthor, setPlaceAuthor] = useState('');
  const [placeAuthorUrl, setPlaceAuthorUrl] = useState('');
  const [placeStatus, setPlaceStatus] = useState<'active' | 'paused'>('active');
  const [placePanoramaDataUrl, setPlacePanoramaDataUrl] = useState('');
  const [placeThumbnailDataUrl, setPlaceThumbnailDataUrl] = useState('');
  const [placeImageDims, setPlaceImageDims] = useState<{ width: number; height: number } | null>(null);
  const [placeIsFull360, setPlaceIsFull360] = useState<boolean | null>(null);
  const [uploadingPlaceImage, setUploadingPlaceImage] = useState(false);
  const [placeStorageUploaded, setPlaceStorageUploaded] = useState(false);
  const [placeFormError, setPlaceFormError] = useState<string | null>(null);
  const [savingPlace, setSavingPlace] = useState(false);
  const placeFileRef = useRef<HTMLInputElement | null>(null);

  // Business form, multi-photo gallery & report/QR state
  const [showBizForm, setShowBizForm] = useState(false);
  const [editingBizId, setEditingBizId] = useState<string | null>(null);
  const [bizCityId, setBizCityId] = useState(activeCityId || DEFAULT_CITY_ID);
  const [bizName, setBizName] = useState('');
  const [bizCategory, setBizCategory] = useState<BusinessCategory>('restaurant');
  const [bizDescription, setBizDescription] = useState('');
  const [bizAddress, setBizAddress] = useState('');
  const [bizWhatsapp, setBizWhatsapp] = useState('51');
  const [bizSchedule, setBizSchedule] = useState('');
  const [bizLatitude, setBizLatitude] = useState('-6.1530');
  const [bizLongitude, setBizLongitude] = useState('-79.7140');
  const [bizPlanTier, setBizPlanTier] = useState<BusinessPlanTier>('featured');
  const [bizIs360, setBizIs360] = useState(true);
  const [bizPromoText, setBizPromoText] = useState('');
  const [bizPassportBenefit, setBizPassportBenefit] = useState('');
  const [bizStatus, setBizStatus] = useState<'active' | 'paused'>('active');
  const [bizMonths, setBizMonths] = useState(1);
  const [bizImageDataUrl, setBizImageDataUrl] = useState('');
  const [bizExtraPhotos, setBizExtraPhotos] = useState<BusinessPhotoRecord[]>([]);
  const [stagedBizPhotos, setStagedBizPhotos] = useState<
    Array<{ tempId: string; imageDataUrl: string; label: string; is360: boolean }>
  >([]);
  const [loadingBizPhotos, setLoadingBizPhotos] = useState(false);
  const [uploadingBizExtraPhotos, setUploadingBizExtraPhotos] = useState(false);
  const [bizFormError, setBizFormError] = useState<string | null>(null);
  const [savingBiz, setSavingBiz] = useState(false);
  const bizFileRef = useRef<HTMLInputElement | null>(null);
  const bizExtraFileRef = useRef<HTMLInputElement | null>(null);
  const [bizReportTarget, setBizReportTarget] = useState<BusinessRecord | null>(null);
  const [copiedBizReport, setCopiedBizReport] = useState(false);
  const [bizQrTarget, setBizQrTarget] = useState<BusinessRecord | null>(null);

  // Dynamic Cities CMS form state
  const [showCityForm, setShowCityForm] = useState(false);
  const [editingCitySlug, setEditingCitySlug] = useState<string | null>(null);
  const [citySlug, setCitySlug] = useState('');
  const [cityName, setCityName] = useState('');
  const [cityShortName, setCityShortName] = useState('');
  const [cityDepartment, setCityDepartment] = useState('');
  const [cityLat, setCityLat] = useState('-12.0464');
  const [cityLng, setCityLng] = useState('-77.0428');
  const [cityRadiusKm, setCityRadiusKm] = useState('15');
  const [cityZoom, setCityZoom] = useState('13');
  const [cityHeroImage, setCityHeroImage] = useState('');
  const [cityHeroCredit, setCityHeroCredit] = useState('');
  const [cityTaglineEs, setCityTaglineEs] = useState('');
  const [cityTaglineEn, setCityTaglineEn] = useState('');
  const [cityHeroSubtitleEs, setCityHeroSubtitleEs] = useState('');
  const [cityHeroSubtitleEn, setCityHeroSubtitleEn] = useState('');
  const [cityDistanceEs, setCityDistanceEs] = useState('');
  const [cityDistanceEn, setCityDistanceEn] = useState('');
  const [cityIntroEs, setCityIntroEs] = useState('');
  const [cityIntroEn, setCityIntroEn] = useState('');
  const [cityTransitEs, setCityTransitEs] = useState('');
  const [cityTransitEn, setCityTransitEn] = useState('');
  const [cityFestivitiesEs, setCityFestivitiesEs] = useState('');
  const [cityFestivitiesEn, setCityFestivitiesEn] = useState('');
  const [cityClimateEs, setCityClimateEs] = useState('');
  const [cityClimateEn, setCityClimateEn] = useState('');
  const [cityFoodEs, setCityFoodEs] = useState('');
  const [cityFoodEn, setCityFoodEn] = useState('');
  const [cityEvents, setCityEvents] = useState<CityEvent[]>([]);
  const [cityPreviewSpots, setCityPreviewSpots] = useState<CityPreviewSpot[]>([]);
  const [cityStatus, setCityStatus] = useState<'active' | 'paused'>('active');
  const [uploadingCityHero, setUploadingCityHero] = useState(false);
  const [cityFormError, setCityFormError] = useState<string | null>(null);
  const [savingCity, setSavingCity] = useState(false);
  const cityHeroFileRef = useRef<HTMLInputElement | null>(null);

  // Android 17 & APK distribution state
  const [androidApkUrl, setAndroidApkUrl] = useState(DEFAULT_ANDROID_APK_CONFIG.apkUrl);
  const [androidVersionName, setAndroidVersionName] = useState(DEFAULT_ANDROID_APK_CONFIG.versionName);
  const [androidMinSdk, setAndroidMinSdk] = useState(String(DEFAULT_ANDROID_APK_CONFIG.minAndroidSdk));
  const [androidTargetSdk, setAndroidTargetSdk] = useState(String(DEFAULT_ANDROID_APK_CONFIG.targetAndroidSdk));
  const [androidSha256, setAndroidSha256] = useState(DEFAULT_ANDROID_APK_CONFIG.sha256Fingerprint);
  const [androidNotesEs, setAndroidNotesEs] = useState(DEFAULT_ANDROID_APK_CONFIG.notesEs);
  const [androidNotesEn, setAndroidNotesEn] = useState(DEFAULT_ANDROID_APK_CONFIG.notesEn);
  const [savingAndroid, setSavingAndroid] = useState(false);
  const [androidError, setAndroidError] = useState<string | null>(null);
  const [androidSavedOk, setAndroidSavedOk] = useState(false);
  const [copiedAssetLinks, setCopiedAssetLinks] = useState(false);
  const [copiedBubblewrapCmd, setCopiedBubblewrapCmd] = useState(false);

  // AI Music CMS state
  const [musicTracks, setMusicTracks] = useState<MusicTrackRecord[]>([]);
  const [showMusicForm, setShowMusicForm] = useState(false);
  const [editingMusicId, setEditingMusicId] = useState<string | null>(null);
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('Junior Mattos · IA');
  const [musicCityId, setMusicCityId] = useState(activeCityId || DEFAULT_CITY_ID);
  const [musicAudioUrl, setMusicAudioUrl] = useState('');
  const [musicCoverUrl, setMusicCoverUrl] = useState('');
  const [musicDurationSec, setMusicDurationSec] = useState(0);
  const [musicSortOrder, setMusicSortOrder] = useState('10');
  const [musicLyrics, setMusicLyrics] = useState('');
  const [musicStatus, setMusicStatus] = useState<'active' | 'paused'>('active');
  const [musicUploadPct, setMusicUploadPct] = useState<number | null>(null);
  const [uploadingMusicCover, setUploadingMusicCover] = useState(false);
  const [musicFormError, setMusicFormError] = useState<string | null>(null);
  const [musicFallbackNotice, setMusicFallbackNotice] = useState<string | null>(null);
  const [pendingMusicFile, setPendingMusicFile] = useState<File | null>(null);
  const [pendingMusicPreviewUrl, setPendingMusicPreviewUrl] = useState<string | null>(null);
  const [resolvedMusicPreviewUrl, setResolvedMusicPreviewUrl] = useState<string | null>(null);
  const [savingMusic, setSavingMusic] = useState(false);
  const musicAudioFileRef = useRef<HTMLInputElement | null>(null);
  const musicCoverFileRef = useRef<HTMLInputElement | null>(null);

  const t = uiText[lang];

  const loadAnalytics = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [
        usersSnap,
        visitsSnap,
        commentsSnap,
        reportsSnap,
        communitySnap,
        businessesSnap,
        customPlacesSnap,
        inquiriesSnap,
        musicTracksList,
      ] = await Promise.all([
        getDocs(query(collection(db, 'users'), orderBy('lastSeenAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'visits'), orderBy('createdAt', 'desc'), limit(500))),
        getDocs(query(collection(db, 'comments'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'comment_reports'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'community_photos'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'businesses'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'custom_places'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'business_inquiries'), orderBy('createdAt', 'desc'), limit(100))),
        fetchAllMusicTracksAdmin().catch(() => [] as MusicTrackRecord[]),
      ]);

      setUsers(
        usersSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.lastSeenAt as Timestamp | undefined;
          return {
            uid: String(data.uid ?? d.id),
            displayName: String(data.displayName ?? ''),
            email: String(data.email ?? ''),
            photoURL: String(data.photoURL ?? ''),
            visitCount: typeof data.visitCount === 'number' ? data.visitCount : 1,
            lastPlaceId: String(data.lastPlaceId ?? ''),
            deviceType: String(data.deviceType ?? 'mobile'),
            lastSeenAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setVisits(
        visitsSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            visitorId: String(data.visitorId ?? ''),
            uid: String(data.uid ?? ''),
            visitorName: String(data.visitorName ?? 'Visitante'),
            screen: String(data.screen ?? 'welcome'),
            placeId: String(data.placeId ?? ''),
            deviceType: String(data.deviceType ?? 'mobile'),
            lang: String(data.lang ?? 'es'),
            referrer: String(data.referrer ?? 'direct'),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setComments(
        commentsSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            placeId: String(data.placeId ?? ''),
            placeName: String(data.placeName ?? ''),
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? ''),
            text: String(data.text ?? ''),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setReports(
        reportsSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          return {
            id: d.id,
            commentId: String(data.commentId ?? ''),
            placeName: String(data.placeName ?? ''),
            commentText: String(data.commentText ?? ''),
            commentAuthorName: String(data.commentAuthorName ?? ''),
            reporterName: String(data.reporterName ?? ''),
            reason: String(data.reason ?? ''),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setCommunityPhotos(
        communitySnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          const rawCat = String(data.category ?? 'nature');
          const cat: CommunityCategory =
            rawCat === 'culture' || rawCat === 'religious' || rawCat === 'viewpoint'
              ? rawCat
              : 'nature';
          const rawSt = String(data.status ?? 'pending');
          const st: CommunityPhotoRecord['status'] =
            rawSt === 'approved' || rawSt === 'rejected' ? rawSt : 'pending';
          return {
            id: d.id,
            cityId:
              typeof data.cityId === 'string' && data.cityId.trim()
                ? data.cityId.trim()
                : undefined,
            title: String(data.title ?? ''),
            description: String(data.description ?? ''),
            locationName: String(data.locationName ?? ''),
            latitude:
              typeof data.latitude === 'number' && Number.isFinite(data.latitude)
                ? data.latitude
                : undefined,
            longitude:
              typeof data.longitude === 'number' && Number.isFinite(data.longitude)
                ? data.longitude
                : undefined,
            category: cat,
            imageDataUrl: String(data.imageDataUrl ?? ''),
            is360: Boolean(data.is360),
            authorUid: String(data.authorUid ?? ''),
            authorName: String(data.authorName ?? ''),
            authorPhoto: String(data.authorPhoto ?? ''),
            status: st,
            rejectionReason: String(data.rejectionReason ?? ''),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setBusinesses(businessesSnap.docs.map(mapBusinessDoc));

      setBusinessInquiries(
        inquiriesSnap.docs.map((d) => {
          const data = d.data();
          const ts = data.createdAt as Timestamp | undefined;
          const rawTier = String(data.planTier ?? 'standard');
          const planTier: BusinessPlanTier =
            rawTier === 'tourist' || rawTier === 'featured' ? rawTier : 'standard';
          const rawCat = String(data.category ?? 'restaurant');
          const category: BusinessCategory =
            rawCat === 'lodging' ||
            rawCat === 'crafts' ||
            rawCat === 'tours' ||
            rawCat === 'services'
              ? rawCat
              : 'restaurant';
          return {
            id: d.id,
            planTier,
            businessName: String(data.businessName ?? ''),
            category,
            contactName: String(data.contactName ?? ''),
            whatsapp: String(data.whatsapp ?? ''),
            notes: String(data.notes ?? ''),
            createdAtMs: ts?.toMillis ? ts.toMillis() : 0,
          };
        })
      );

      setCustomPlaces(customPlacesSnap.docs.map(mapCustomPlaceDoc));
      setMusicTracks(musicTracksList);

      const apkCfg = await fetchAndroidApkConfig(true);
      setAndroidApkUrl(apkCfg.apkUrl);
      setAndroidVersionName(apkCfg.versionName);
      setAndroidMinSdk(String(apkCfg.minAndroidSdk));
      setAndroidTargetSdk(String(apkCfg.targetAndroidSdk));
      setAndroidSha256(apkCfg.sha256Fingerprint);
      setAndroidNotesEs(apkCfg.notesEs);
      setAndroidNotesEn(apkCfg.notesEn);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'analytics_admin_dashboard');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isOpen || !isAdmin) return;
    void loadAnalytics();
    const unsubCities = subscribeAllCustomCitiesAdmin(setCustomCities);
    return () => unsubCities();
  }, [isOpen, isAdmin, loadAnalytics]);

  const usersByUid = useMemo(() => {
    const map = new Map<string, AdminUserRecord>();
    for (const u of users) {
      map.set(u.uid, u);
    }
    return map;
  }, [users]);

  const customPlaceById = useMemo(() => {
    const map = new Map<string, CustomPlaceRecord>();
    for (const cp of customPlaces) {
      map.set(cp.id, cp);
    }
    return map;
  }, [customPlaces]);

  const builtInPlaceIds = useMemo(() => new Set(places.map((p) => p.id)), []);

  const mergedAdminPlaces = useMemo(() => {
    const mergedBuiltIns: Array<{
      place: Place;
      customRecord?: CustomPlaceRecord;
      isBuiltIn: boolean;
    }> = places.map((base) => {
      const override = customPlaceById.get(base.id);
      return {
        place: override ? customPlaceToPlace(override, base.hotspots) : base,
        customRecord: override,
        isBuiltIn: true,
      };
    });
    const extraCustom = customPlaces
      .filter((cp) => !builtInPlaceIds.has(cp.id))
      .map((cp) => ({
        place: customPlaceToPlace(cp),
        customRecord: cp,
        isBuiltIn: false,
      }));
    return [...extraCustom, ...mergedBuiltIns];
  }, [builtInPlaceIds, customPlaceById, customPlaces]);

  const filteredAdminPlaces = useMemo(() => {
    if (placeCityFilter === 'all') return mergedAdminPlaces;
    return mergedAdminPlaces.filter(
      (entry) => (entry.place.cityId || DEFAULT_CITY_ID) === placeCityFilter
    );
  }, [mergedAdminPlaces, placeCityFilter]);

  const mergedAdminCities = useMemo(() => {
    const cloudBySlug = new Map<string, CustomCityRecord>();
    for (const c of customCities) {
      cloudBySlug.set(c.slug || c.id, c);
    }
    const builtInSlugs = new Set(PERU_CITIES.map((c) => c.id));
    const list: Array<{
      slug: string;
      config: CityGuideConfig;
      cloudRecord?: CustomCityRecord;
      isBuiltIn: boolean;
    }> = PERU_CITIES.map((base) => {
      const override = cloudBySlug.get(base.id);
      return {
        slug: base.id,
        config: base,
        cloudRecord: override,
        isBuiltIn: true,
      };
    });
    for (const custom of customCities) {
      const slug = custom.slug || custom.id;
      if (!builtInSlugs.has(slug)) {
        list.push({
          slug,
          config: allCities.find((c) => c.id === slug) ?? mapCustomCityRecordToConfig(custom),
          cloudRecord: custom,
          isBuiltIn: false,
        });
      }
    }
    return list;
  }, [allCities, customCities]);

  const stats = useMemo(() => {
    const uniqueVisitors = new Set(visits.map((v) => v.visitorId)).size;
    const mobileCount = visits.filter((v) => v.deviceType === 'mobile').length;
    const desktopCount = visits.length - mobileCount;

    const placeCounts = new Map<string, number>();
    const businessEngagement = new Map<
      string,
      { views: number; waClicks: number; dirClicks: number; shares: number }
    >();
    const emptyBizStats = () => ({ views: 0, waClicks: 0, dirClicks: 0, shares: 0 });
    for (const v of visits) {
      if (v.placeId.startsWith('biz_view_')) {
        const bizId = v.placeId.slice('biz_view_'.length);
        const cur = businessEngagement.get(bizId) ?? emptyBizStats();
        cur.views += 1;
        businessEngagement.set(bizId, cur);
      } else if (v.placeId.startsWith('biz_wa_')) {
        const bizId = v.placeId.slice('biz_wa_'.length);
        const cur = businessEngagement.get(bizId) ?? emptyBizStats();
        cur.waClicks += 1;
        businessEngagement.set(bizId, cur);
      } else if (v.placeId.startsWith('biz_dir_')) {
        const bizId = v.placeId.slice('biz_dir_'.length);
        const cur = businessEngagement.get(bizId) ?? emptyBizStats();
        cur.dirClicks += 1;
        businessEngagement.set(bizId, cur);
      } else if (v.placeId.startsWith('biz_share_')) {
        const bizId = v.placeId.slice('biz_share_'.length);
        const cur = businessEngagement.get(bizId) ?? emptyBizStats();
        cur.shares += 1;
        businessEngagement.set(bizId, cur);
      } else if (v.placeId) {
        placeCounts.set(v.placeId, (placeCounts.get(v.placeId) ?? 0) + 1);
      }
    }

    const topPlaces = Array.from(placeCounts.entries())
      .map(([placeId, count]) => {
        const matched = mergedAdminPlaces.find((entry) => entry.place.id === placeId)?.place;
        return {
          placeId,
          name: matched ? getPlaceText(matched, lang).name : placeId,
          count,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const maxPlaceCount = topPlaces[0]?.count || 1;
    return {
      uniqueVisitors,
      mobileCount,
      desktopCount,
      topPlaces,
      maxPlaceCount,
      businessEngagement,
    };
  }, [visits, lang, mergedAdminPlaces]);

  const pendingCommunity = useMemo(
    () => communityPhotos.filter((p) => p.status === 'pending'),
    [communityPhotos]
  );
  const reviewedCommunity = useMemo(
    () => communityPhotos.filter((p) => p.status !== 'pending'),
    [communityPhotos]
  );

  const expiringBusinesses = useMemo(() => {
    const now = Date.now();
    return businesses
      .filter((b) => b.status === 'active')
      .map((b) => ({
        biz: b,
        daysLeft: Math.ceil((b.membershipExpiresAtMs - now) / (24 * 60 * 60 * 1000)),
      }))
      .filter((entry) => entry.daysLeft <= 5)
      .sort((a, b) => a.daysLeft - b.daysLeft);
  }, [businesses]);

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteDoc(doc(db, 'comments', commentId));
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      invalidatePlaceSummaryCache();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `comments/${commentId}`);
    }
  };

  const handleDismissReport = async (reportId: string) => {
    try {
      await deleteDoc(doc(db, 'comment_reports', reportId));
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `comment_reports/${reportId}`);
    }
  };

  const handleDeleteReportedComment = async (report: AdminReportRecord) => {
    try {
      await Promise.all([
        deleteDoc(doc(db, 'comments', report.commentId)),
        deleteDoc(doc(db, 'comment_reports', report.id)),
      ]);
      setComments((prev) => prev.filter((c) => c.id !== report.commentId));
      setReports((prev) => prev.filter((r) => r.commentId !== report.commentId));
      invalidatePlaceSummaryCache();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `comments/${report.commentId}`);
    }
  };

  const handleReviewCommunityPhoto = async (
    item: CommunityPhotoRecord,
    nextStatus: 'approved' | 'rejected'
  ) => {
    const reason =
      nextStatus === 'rejected'
        ? (rejectDrafts[item.id] ?? '').trim().slice(0, 200)
        : '';
    try {
      await updateDoc(doc(db, 'community_photos', item.id), {
        status: nextStatus,
        rejectionReason: reason,
        reviewedAt: serverTimestamp(),
      });
      setCommunityPhotos((prev) =>
        prev.map((p) =>
          p.id === item.id
            ? { ...p, status: nextStatus, rejectionReason: reason }
            : p
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `community_photos/${item.id}`);
    }
  };

  const handleDeleteCommunityPhoto = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'community_photos', id));
      setCommunityPhotos((prev) => prev.filter((p) => p.id !== id));
      if (editingCommId === id) {
        setEditingCommId(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `community_photos/${id}`);
    }
  };

  const resetCommunityEdit = () => {
    setEditingCommId(null);
    setEditCommTitle('');
    setEditCommLocation('');
    setEditCommCityId(activeCityId || DEFAULT_CITY_ID);
    setEditCommCategory('viewpoint');
    setEditCommDescription('');
    setEditCommImageDataUrl('');
    setEditCommIs360(true);
    setEditCommError(null);
  };

  const startEditCommunityPhoto = (item: CommunityPhotoRecord) => {
    setEditingCommId(item.id);
    setEditCommTitle(item.title);
    setEditCommLocation(item.locationName);
    setEditCommCityId(item.cityId || DEFAULT_CITY_ID);
    setEditCommCategory(item.category);
    setEditCommDescription(item.description);
    setEditCommImageDataUrl(item.imageDataUrl);
    setEditCommIs360(item.is360);
    setEditCommError(null);
  };

  const handleEditCommFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const uploaded = await uploadHighResPhotoWithFallback(file, 'community', editingCommId || 'edit');
      setEditCommImageDataUrl(uploaded.imageUrl);
      setEditCommIs360(uploaded.is360);
      setEditCommError(null);
    } catch {
      setEditCommError(t.communityErrorPhoto);
    }
  };

  const handleSaveCommunityEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCommId) return;
    const cleanTitle = editCommTitle.trim();
    const cleanLocation = editCommLocation.trim();
    const cleanDesc = editCommDescription.trim();

    if (cleanTitle.length < 3) {
      setEditCommError('El título debe tener al menos 3 caracteres.');
      return;
    }
    if (cleanLocation.length < 2) {
      setEditCommError('Ingresa la ubicación de la foto.');
      return;
    }
    if (cleanDesc.length < 3) {
      setEditCommError('La descripción debe tener al menos 3 caracteres.');
      return;
    }
    if (!editCommImageDataUrl) {
      setEditCommError(t.communityErrorPhoto);
      return;
    }

    setSavingCommEdit(true);
    setEditCommError(null);

    try {
      await updateDoc(doc(db, 'community_photos', editingCommId), {
        title: cleanTitle.slice(0, 90),
        locationName: cleanLocation.slice(0, 120),
        cityId: editCommCityId,
        category: editCommCategory,
        description: cleanDesc.slice(0, 500),
        imageDataUrl: editCommImageDataUrl,
        is360: editCommIs360,
        reviewedAt: serverTimestamp(),
      });
      setCommunityPhotos((prev) =>
        prev.map((p) =>
          p.id === editingCommId
            ? {
                ...p,
                title: cleanTitle.slice(0, 90),
                locationName: cleanLocation.slice(0, 120),
                cityId: editCommCityId,
                category: editCommCategory,
                description: cleanDesc.slice(0, 500),
                imageDataUrl: editCommImageDataUrl,
                is360: editCommIs360,
              }
            : p
        )
      );
      resetCommunityEdit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `community_photos/${editingCommId}`);
    } finally {
      setSavingCommEdit(false);
    }
  };

  const resetBizForm = () => {
    const city = getCityById(activeCityId || DEFAULT_CITY_ID);
    setShowBizForm(false);
    setEditingBizId(null);
    setBizCityId(city.id);
    setBizName('');
    setBizCategory('restaurant');
    setBizDescription('');
    setBizAddress('');
    setBizWhatsapp('51');
    setBizSchedule('');
    setBizLatitude(city.center.latitude.toFixed(4));
    setBizLongitude(city.center.longitude.toFixed(4));
    setBizPlanTier('featured');
    setBizIs360(true);
    setBizPromoText('');
    setBizPassportBenefit('');
    setBizStatus('active');
    setBizMonths(1);
    setBizImageDataUrl('');
    setBizExtraPhotos([]);
    setStagedBizPhotos([]);
    setLoadingBizPhotos(false);
    setUploadingBizExtraPhotos(false);
    setBizFormError(null);
  };

  const startEditBusiness = (biz: BusinessRecord) => {
    setEditingBizId(biz.id);
    setBizCityId(biz.cityId || DEFAULT_CITY_ID);
    setBizName(biz.name);
    setBizCategory(biz.category);
    setBizDescription(biz.description);
    setBizAddress(biz.address);
    setBizWhatsapp(biz.whatsapp);
    setBizSchedule(biz.schedule);
    setBizLatitude(String(biz.latitude));
    setBizLongitude(String(biz.longitude));
    setBizPlanTier(biz.planTier);
    setBizIs360(biz.is360 !== false);
    setBizPromoText(biz.promoText || '');
    setBizPassportBenefit(biz.passportBenefit || '');
    setBizStatus(biz.status);
    setBizMonths(1);
    setBizImageDataUrl(biz.imageDataUrl);
    setBizExtraPhotos([]);
    setStagedBizPhotos([]);
    setLoadingBizPhotos(true);
    setBizFormError(null);
    setShowBizForm(true);
    void fetchBusinessPhotos(biz.id)
      .then((photos) => {
        setBizExtraPhotos(photos);
      })
      .catch(() => {
        // ignore subcollection fetch errors in form
      })
      .finally(() => {
        setLoadingBizPhotos(false);
      });
  };

  const handleBizFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const uploaded = await uploadHighResPhotoWithFallback(
        file,
        'businesses',
        editingBizId || bizName || 'biz'
      );
      setBizImageDataUrl(uploaded.imageUrl);
      setBizIs360(uploaded.is360);
      setBizFormError(null);
    } catch {
      setBizFormError(t.communityErrorPhoto);
    }
  };

  const handleBizExtraFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingBizExtraPhotos(true);
    setBizFormError(null);
    try {
      let currentCount = editingBizId ? bizExtraPhotos.length : stagedBizPhotos.length;
      for (const file of files) {
        const uploaded = await uploadHighResPhotoWithFallback(
          file,
          'businesses',
          `${editingBizId || bizName || 'biz'}-angle-${currentCount + 1}`
        );
        const cleanStem = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        const label = cleanStem.slice(0, 60) || `Vista 360° #${currentCount + 1}`;
        if (editingBizId) {
          const newPhotoId = await addBusinessPhoto(editingBizId, {
            imageDataUrl: uploaded.imageUrl,
            label,
            is360: uploaded.is360,
            sortOrder: currentCount,
          });
          setBizExtraPhotos((prev) => [
            ...prev,
            {
              id: newPhotoId,
              businessId: editingBizId,
              imageDataUrl: uploaded.imageUrl,
              label,
              is360: uploaded.is360,
              sortOrder: currentCount,
              createdAtMs: Date.now(),
            },
          ]);
        } else {
          setStagedBizPhotos((prev) => [
            ...prev,
            {
              tempId: `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              imageDataUrl: uploaded.imageUrl,
              label,
              is360: uploaded.is360,
            },
          ]);
        }
        currentCount += 1;
      }
    } catch {
      setBizFormError('No se pudo subir una o más fotos adicionales del negocio.');
    } finally {
      setUploadingBizExtraPhotos(false);
    }
  };

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = bizName.trim();
    const cleanDesc = bizDescription.trim();
    const cleanAddr = bizAddress.trim();
    const lat = Number(bizLatitude);
    const lng = Number(bizLongitude);

    if (cleanName.length < 2) {
      setBizFormError('Ingresa el nombre del negocio (mín. 2 caracteres).');
      return;
    }
    if (cleanAddr.length < 3) {
      setBizFormError('Ingresa la dirección del negocio.');
      return;
    }
    if (cleanDesc.length < 10) {
      setBizFormError('La descripción debe tener al menos 10 caracteres.');
      return;
    }
    if (!bizImageDataUrl) {
      setBizFormError('Sube una foto 360° o panorámica del negocio.');
      return;
    }
    if (Number.isNaN(lat) || lat < -90 || lat > 90 || Number.isNaN(lng) || lng < -180 || lng > 180) {
      setBizFormError('Coordenadas inválidas.');
      return;
    }

    setSavingBiz(true);
    setBizFormError(null);

    try {
      if (editingBizId) {
        const existingBiz = businesses.find((b) => b.id === editingBizId);
        const expiresAt = existingBiz?.membershipExpiresAtMs || Date.now() + THIRTY_DAYS_MS;
        await updateDoc(doc(db, 'businesses', editingBizId), {
          cityId: bizCityId,
          name: cleanName.slice(0, 100),
          category: bizCategory,
          description: cleanDesc.slice(0, 500),
          address: cleanAddr.slice(0, 160),
          whatsapp: bizWhatsapp.trim().slice(0, 30),
          schedule: bizSchedule.trim().slice(0, 100),
          latitude: lat,
          longitude: lng,
          imageDataUrl: bizImageDataUrl,
          planTier: bizPlanTier,
          is360: bizIs360,
          promoText: bizPromoText.trim().slice(0, 120),
          passportBenefit: bizPassportBenefit.trim().slice(0, 120),
          status: bizStatus,
          membershipExpiresAtMs: Math.round(expiresAt),
          updatedAt: serverTimestamp(),
        });
        for (let i = 0; i < bizExtraPhotos.length; i += 1) {
          const p = bizExtraPhotos[i];
          await updateBusinessPhoto(editingBizId, p.id, {
            label: p.label,
            is360: p.is360,
            sortOrder: i,
          });
        }
      } else {
        const newId = `biz_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const expiresAt = Math.round(Date.now() + Math.max(1, bizMonths) * THIRTY_DAYS_MS);
        await setDoc(doc(db, 'businesses', newId), {
          cityId: bizCityId,
          name: cleanName.slice(0, 100),
          category: bizCategory,
          description: cleanDesc.slice(0, 500),
          address: cleanAddr.slice(0, 160),
          whatsapp: bizWhatsapp.trim().slice(0, 30),
          schedule: bizSchedule.trim().slice(0, 100),
          latitude: lat,
          longitude: lng,
          imageDataUrl: bizImageDataUrl,
          planTier: bizPlanTier,
          is360: bizIs360,
          promoText: bizPromoText.trim().slice(0, 120),
          passportBenefit: bizPassportBenefit.trim().slice(0, 120),
          status: bizStatus,
          membershipExpiresAtMs: expiresAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (let i = 0; i < stagedBizPhotos.length; i += 1) {
          const item = stagedBizPhotos[i];
          await addBusinessPhoto(newId, {
            imageDataUrl: item.imageDataUrl,
            label: item.label,
            is360: item.is360,
            sortOrder: i,
          });
        }
      }
      resetBizForm();
      await loadAnalytics();
    } catch (error) {
      handleFirestoreError(
        error,
        editingBizId ? OperationType.UPDATE : OperationType.CREATE,
        editingBizId ? `businesses/${editingBizId}` : 'businesses/new'
      );
    } finally {
      setSavingBiz(false);
    }
  };

  const handleRenewBusiness30Days = async (biz: BusinessRecord) => {
    const base = Math.max(Date.now(), biz.membershipExpiresAtMs);
    const nextExpiry = Math.round(base + THIRTY_DAYS_MS);
    try {
      await updateDoc(doc(db, 'businesses', biz.id), {
        status: 'active',
        membershipExpiresAtMs: nextExpiry,
        updatedAt: serverTimestamp(),
      });
      setBusinesses((prev) =>
        prev.map((b) =>
          b.id === biz.id
            ? { ...b, status: 'active', membershipExpiresAtMs: nextExpiry }
            : b
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `businesses/${biz.id}`);
    }
  };

  const handleToggleBusinessStatus = async (biz: BusinessRecord) => {
    const nextStatus: 'active' | 'paused' = biz.status === 'active' ? 'paused' : 'active';
    try {
      await updateDoc(doc(db, 'businesses', biz.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setBusinesses((prev) =>
        prev.map((b) => (b.id === biz.id ? { ...b, status: nextStatus } : b))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `businesses/${biz.id}`);
    }
  };

  const handleDeleteBusiness = async (id: string) => {
    try {
      const subPhotos = await fetchBusinessPhotos(id).catch(() => []);
      if (subPhotos.length > 0) {
        await Promise.all(subPhotos.map((p) => deleteBusinessPhoto(id, p.id)));
      }
      await deleteDoc(doc(db, 'businesses', id));
      setBusinesses((prev) => prev.filter((b) => b.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `businesses/${id}`);
    }
  };

  const handleDeleteBusinessInquiry = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'business_inquiries', id));
      setBusinessInquiries((prev) => prev.filter((inq) => inq.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `business_inquiries/${id}`);
    }
  };

  const prefillFromInquiry = (inq: AdminInquiryRecord) => {
    resetBizForm();
    setBizName(inq.businessName);
    setBizCategory(inq.category);
    setBizWhatsapp(inq.whatsapp);
    setBizPlanTier(inq.planTier);
    setBizIs360(inq.planTier !== 'standard');
    if (inq.notes) setBizDescription(inq.notes);
    setShowBizForm(true);
  };

  const resetPlaceForm = () => {
    const city = getCityById(activeCityId || DEFAULT_CITY_ID);
    setShowPlaceForm(false);
    setEditingPlaceId(null);
    setPlaceCityId(city.id);
    setPlaceName('');
    setPlaceNameEn('');
    setPlaceCategory('nature');
    setPlaceDesc('');
    setPlaceDescEn('');
    setPlaceDescLong('');
    setPlaceDescLongEn('');
    setPlaceBestTime('Mañanas y atardeceres');
    setPlaceDuration('25–40 min');
    setPlaceAccess('Acceso libre · Mototaxi o a pie');
    setPlaceDistance('A 5 min de la Plaza de Armas');
    setPlaceLatitude(city.center.latitude.toFixed(4));
    setPlaceLongitude(city.center.longitude.toFixed(4));
    setPlaceSourceType('local');
    setPlaceGoogleMapsEmbed('');
    setPlaceMapsCoordsLink('');
    setPlaceAuthor('');
    setPlaceAuthorUrl('');
    setPlaceStatus('active');
    setPlacePanoramaDataUrl('');
    setPlaceThumbnailDataUrl('');
    setPlaceImageDims(null);
    setPlaceIsFull360(null);
    setUploadingPlaceImage(false);
    setPlaceStorageUploaded(false);
    setPlaceFormError(null);
  };

  const handlePromoteCommunityToPlace = (item: CommunityPhotoRecord) => {
    resetPlaceForm();
    const targetCity = getCityById(item.cityId || activeCityId || DEFAULT_CITY_ID);
    const mappedCategory: PlaceCategory =
      item.category === 'culture' || item.category === 'religious' ? item.category : 'nature';
    setPlaceCityId(targetCity.id);
    setPlaceName(item.title);
    setPlaceNameEn(item.title);
    setPlaceCategory(mappedCategory);
    setPlaceDesc(item.description.slice(0, 240));
    setPlaceDescEn(item.description.slice(0, 240));
    setPlaceDescLong(`${item.locationName}. ${item.description}`.slice(0, 1400));
    setPlaceDescLongEn(`${item.locationName}. ${item.description}`.slice(0, 1400));
    if (typeof item.latitude === 'number' && typeof item.longitude === 'number') {
      setPlaceLatitude(item.latitude.toFixed(6));
      setPlaceLongitude(item.longitude.toFixed(6));
    } else {
      setPlaceLatitude(targetCity.center.latitude.toFixed(4));
      setPlaceLongitude(targetCity.center.longitude.toFixed(4));
    }
    setPlaceDistance(`${item.locationName} · ${targetCity.name}`);
    setPlaceSourceType('local');
    setPlacePanoramaDataUrl(item.imageDataUrl);
    setPlaceThumbnailDataUrl(item.imageDataUrl);
    setPlaceIsFull360(item.is360);
    setPlaceAuthor(item.authorName || 'Comunidad Perú 360°');
    setPlaceStatus('active');
    setShowPlaceForm(true);
    setActiveTab('places');
  };

  const startEditCustomPlace = (item: CustomPlaceRecord) => {
    setEditingPlaceId(item.id);
    setPlaceCityId(item.cityId || DEFAULT_CITY_ID);
    setPlaceName(item.name);
    setPlaceNameEn(item.nameEn);
    setPlaceCategory(item.category);
    setPlaceDesc(item.description);
    setPlaceDescEn(item.descriptionEn || '');
    setPlaceDescLong(item.descriptionLong);
    setPlaceDescLongEn(item.descriptionLongEn || '');
    setPlaceBestTime(item.bestTime);
    setPlaceDuration(item.duration);
    setPlaceAccess(item.access);
    setPlaceDistance(item.distance);
    setPlaceLatitude(String(item.latitude));
    setPlaceLongitude(String(item.longitude));
    setPlaceSourceType(item.sourceType === 'google_maps' ? 'google_maps' : 'local');
    setPlaceGoogleMapsEmbed(item.googleMapsEmbedUrl || '');
    setPlaceMapsCoordsLink('');
    setPlaceAuthor(
      item.author === 'Junior Mattos' || item.author === 'Perú en 360°'
        ? ''
        : item.author || ''
    );
    setPlaceAuthorUrl(item.authorUrl || '');
    setPlaceStatus(item.status);
    setPlacePanoramaDataUrl(item.panoramaDataUrl);
    setPlaceThumbnailDataUrl(item.thumbnailDataUrl);
    setPlaceImageDims(null);
    setPlaceIsFull360(null);
    setPlaceFormError(null);
    setShowPlaceForm(true);
  };

  const handlePlaceFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPlaceImage(true);
    setPlaceFormError(null);
    try {
      const uploaded = await uploadPanorama4KWithFallback(file, placeName || 'lugar360');
      setPlacePanoramaDataUrl(uploaded.panoramaUrl);
      setPlaceThumbnailDataUrl(uploaded.thumbnailUrl);
      setPlaceImageDims({ width: uploaded.width, height: uploaded.height });
      setPlaceIsFull360(uploaded.isFull360);
      setPlaceStorageUploaded(uploaded.storedInCloud);
    } catch {
      setPlaceFormError('No se pudo procesar la foto 360°. Prueba con otra imagen JPG/PNG.');
    } finally {
      setUploadingPlaceImage(false);
    }
  };

  const handleUseCurrentGpsForPlace = () => {
    if (!('geolocation' in navigator)) {
      setPlaceFormError(t.nearMeErrorUnavailable);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPlaceLatitude(pos.coords.latitude.toFixed(6));
        setPlaceLongitude(pos.coords.longitude.toFixed(6));
        setPlaceFormError(null);
      },
      () => {
        setPlaceFormError(t.nearMeErrorDenied);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveCustomPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = placeName.trim();
    const cleanNameEn = (placeNameEn.trim() || cleanName).slice(0, 100);
    const cleanDesc = placeDesc.trim();
    const cleanDescEn = (placeDescEn.trim() || cleanDesc).slice(0, 250);
    const cleanDescLong = (placeDescLong.trim() || cleanDesc).slice(0, 1500);
    const cleanDescLongEn = (placeDescLongEn.trim() || cleanDescLong).slice(0, 1500);
    const lat = Number(placeLatitude);
    const lng = Number(placeLongitude);

    if (cleanName.length < 2) {
      setPlaceFormError('Ingresa el nombre del lugar (mínimo 2 caracteres).');
      return;
    }
    if (cleanDesc.length < 6) {
      setPlaceFormError('Ingresa una descripción breve para el lugar (mínimo 6 caracteres).');
      return;
    }
    if (cleanDescLong.length < 10) {
      setPlaceFormError('La descripción detallada debe tener al menos 10 caracteres.');
      return;
    }
    const parsedEmbedSrc =
      placeSourceType === 'google_maps'
        ? extractGoogleMapsEmbedSrc(placeGoogleMapsEmbed)
        : null;

    if (placeSourceType === 'google_maps') {
      if (!parsedEmbedSrc || parsedEmbedSrc.length > 700) {
        setPlaceFormError(
          'Pega un código iframe o enlace válido de Google Maps Embed (https://www.google.com/maps/embed?...).'
        );
        return;
      }
      if (placeAuthor.trim().length < 2) {
        setPlaceFormError(
          'Ingresa el nombre del creador de la foto 360° en Google Maps para darle sus créditos.'
        );
        return;
      }
    } else if (!placePanoramaDataUrl || !placeThumbnailDataUrl) {
      setPlaceFormError('Sube la fotografía panorámica 360° descargada.');
      return;
    }

    const cleanAuthorUrl = placeAuthorUrl.trim().slice(0, 300);
    if (cleanAuthorUrl && !/^https:\/\/.+/i.test(cleanAuthorUrl)) {
      setPlaceFormError('El enlace del perfil del creador debe iniciar con https://');
      return;
    }

    if (
      Number.isNaN(lat) ||
      lat < -90 ||
      lat > 90 ||
      Number.isNaN(lng) ||
      lng < -180 ||
      lng > 180
    ) {
      setPlaceFormError('Las coordenadas GPS son inválidas.');
      return;
    }

    setSavingPlace(true);
    setPlaceFormError(null);

    const placeCity = getCityById(placeCityId);
    const resolvedThumb = placeThumbnailDataUrl || placeCity.heroImage;
    const resolvedPano =
      placeSourceType === 'google_maps'
        ? placePanoramaDataUrl || resolvedThumb
        : placePanoramaDataUrl;

    const payload = {
      cityId: placeCity.id,
      name: cleanName.slice(0, 100),
      nameEn: cleanNameEn,
      category: placeCategory,
      description: cleanDesc.slice(0, 250),
      descriptionEn: cleanDescEn,
      descriptionLong: cleanDescLong,
      descriptionLongEn: cleanDescLongEn,
      bestTime: (placeBestTime.trim() || 'Todo el día').slice(0, 100),
      duration: (placeDuration.trim() || '25–40 min').slice(0, 80),
      access: (placeAccess.trim() || 'Acceso libre').slice(0, 120),
      distance: (placeDistance.trim() || `${placeCity.name}, ${placeCity.department}`).slice(0, 100),
      latitude: lat,
      longitude: lng,
      panoramaDataUrl: resolvedPano,
      thumbnailDataUrl: resolvedThumb,
      sourceType: placeSourceType,
      googleMapsEmbedUrl: parsedEmbedSrc || '',
      author: (placeAuthor.trim() || 'Perú en 360°').slice(0, 100),
      authorUrl: cleanAuthorUrl,
      status: placeStatus,
      updatedAt: serverTimestamp(),
    };

    try {
      const existsInCloud = editingPlaceId
        ? customPlaces.some((p) => p.id === editingPlaceId)
        : false;
      if (editingPlaceId && existsInCloud) {
        await updateDoc(doc(db, 'custom_places', editingPlaceId), payload);
      } else if (editingPlaceId) {
        await setDoc(doc(db, 'custom_places', editingPlaceId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      } else {
        const newId = `place_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await setDoc(doc(db, 'custom_places', newId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      resetPlaceForm();
      await loadAnalytics();
    } catch (error) {
      handleFirestoreError(
        error,
        editingPlaceId ? OperationType.UPDATE : OperationType.CREATE,
        editingPlaceId ? `custom_places/${editingPlaceId}` : 'custom_places/new'
      );
    } finally {
      setSavingPlace(false);
    }
  };

  const handleToggleCustomPlaceStatus = async (item: CustomPlaceRecord) => {
    const nextStatus: 'active' | 'paused' = item.status === 'active' ? 'paused' : 'active';
    try {
      await updateDoc(doc(db, 'custom_places', item.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setCustomPlaces((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, status: nextStatus } : p))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `custom_places/${item.id}`);
    }
  };

  const handleDeleteCustomPlace = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'custom_places', id));
      setCustomPlaces((prev) => prev.filter((p) => p.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `custom_places/${id}`);
    }
  };

  // Dynamic Cities CMS helpers
  const resetCityForm = () => {
    setShowCityForm(false);
    setEditingCitySlug(null);
    setCitySlug('');
    setCityName('');
    setCityShortName('');
    setCityDepartment('');
    setCityLat('-12.0464');
    setCityLng('-77.0428');
    setCityRadiusKm('15');
    setCityZoom('13');
    setCityHeroImage('');
    setCityHeroCredit('');
    setCityTaglineEs('');
    setCityTaglineEn('');
    setCityHeroSubtitleEs('');
    setCityHeroSubtitleEn('');
    setCityDistanceEs('');
    setCityDistanceEn('');
    setCityIntroEs('');
    setCityIntroEn('');
    setCityTransitEs('');
    setCityTransitEn('');
    setCityFestivitiesEs('');
    setCityFestivitiesEn('');
    setCityClimateEs('');
    setCityClimateEn('');
    setCityFoodEs('');
    setCityFoodEn('');
    setCityEvents([]);
    setCityPreviewSpots([]);
    setCityStatus('active');
    setCityFormError(null);
  };

  const startEditCityRecord = (city: CustomCityRecord) => {
    setEditingCitySlug(city.slug);
    setCitySlug(city.slug);
    setCityName(city.name);
    setCityShortName(city.shortName || city.name);
    setCityDepartment(city.department);
    setCityLat(String(city.center.latitude));
    setCityLng(String(city.center.longitude));
    setCityRadiusKm(String(city.radiusKm));
    setCityZoom(String(city.defaultZoom));
    setCityHeroImage(city.heroImage);
    setCityHeroCredit(city.heroCredit || '');
    setCityTaglineEs(city.taglineEs);
    setCityTaglineEn(city.taglineEn);
    setCityHeroSubtitleEs(city.heroSubtitleEs);
    setCityHeroSubtitleEn(city.heroSubtitleEn);
    setCityDistanceEs(city.statDistanceEs || '');
    setCityDistanceEn(city.statDistanceEn || '');
    setCityIntroEs(city.introEs);
    setCityIntroEn(city.introEn);
    setCityTransitEs(city.transitEs);
    setCityTransitEn(city.transitEn);
    setCityFestivitiesEs(city.festivitiesEs);
    setCityFestivitiesEn(city.festivitiesEn);
    setCityClimateEs(city.climateEs);
    setCityClimateEn(city.climateEn);
    setCityFoodEs(city.foodEs);
    setCityFoodEn(city.foodEn);
    setCityEvents(city.events || []);
    setCityPreviewSpots(city.previewSpots || []);
    setCityStatus(city.status);
    setCityFormError(null);
    setShowCityForm(true);
  };

  const handleCityHeroPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCityHero(true);
    setCityFormError(null);
    try {
      const uploaded = await uploadHighResPhotoWithFallback(file, 'cities', citySlug || cityName || 'city');
      setCityHeroImage(uploaded.imageUrl);
    } catch {
      setCityFormError('No se pudo cargar la imagen principal de la ciudad.');
    } finally {
      setUploadingCityHero(false);
    }
  };

  const handleSaveCity = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameTrim = cityName.trim();
    const deptTrim = cityDepartment.trim();
    const latNum = Number(cityLat);
    const lngNum = Number(cityLng);

    if (nameTrim.length < 2 || deptTrim.length < 2) {
      setCityFormError('Ingresa el nombre de la ciudad y su departamento.');
      return;
    }
    if (Number.isNaN(latNum) || latNum < -90 || latNum > 90 || Number.isNaN(lngNum) || lngNum < -180 || lngNum > 180) {
      setCityFormError('Las coordenadas del centro de ciudad son inválidas.');
      return;
    }
    if (!cityHeroImage.trim()) {
      setCityFormError('Sube una imagen de portada para la ciudad.');
      return;
    }
    if (cityTaglineEs.trim().length < 3 || cityIntroEs.trim().length < 10) {
      setCityFormError('Completa el lema corto y una descripción introductoria (mín. 10 caracteres).');
      return;
    }

    const derivedSlug = (editingCitySlug || citySlug || nameTrim)
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);

    const transitEsFinal =
      cityTransitEs.trim().length >= 5
        ? cityTransitEs.trim()
        : `Acceso por vía terrestre o aérea hacia ${nameTrim}, ${deptTrim}.`;
    const festivitiesEsFinal =
      cityFestivitiesEs.trim().length >= 5
        ? cityFestivitiesEs.trim()
        : `Celebraciones patronales, ferias artesanales y cultura viva de ${nameTrim}.`;
    const climateEsFinal =
      cityClimateEs.trim().length >= 5
        ? cityClimateEs.trim()
        : 'Verifica el clima estacional y lleva protección solar e hidratación.';
    const foodEsFinal =
      cityFoodEs.trim().length >= 5
        ? cityFoodEs.trim()
        : `Platos típicos y especialidades tradicionales de ${nameTrim}.`;

    setSavingCity(true);
    setCityFormError(null);
    try {
      const payload = {
        slug: derivedSlug,
        name: nameTrim,
        shortName: (cityShortName.trim() || nameTrim).slice(0, 50),
        department: deptTrim,
        country: 'Perú',
        regionLabel: `${deptTrim} · Perú`,
        latitude: latNum,
        longitude: lngNum,
        radiusKm: Number(cityRadiusKm) || 15,
        defaultZoom: Number(cityZoom) || 13,
        heroImage: cityHeroImage.trim(),
        heroCredit: cityHeroCredit.trim() || undefined,
        taglineEs: cityTaglineEs.trim(),
        taglineEn: cityTaglineEn.trim() || cityTaglineEs.trim(),
        heroSubtitleEs: cityHeroSubtitleEs.trim() || cityTaglineEs.trim(),
        heroSubtitleEn:
          cityHeroSubtitleEn.trim() ||
          cityTaglineEn.trim() ||
          cityHeroSubtitleEs.trim() ||
          cityTaglineEs.trim(),
        introEs: cityIntroEs.trim(),
        introEn:
          cityIntroEn.trim().length >= 10 ? cityIntroEn.trim() : cityIntroEs.trim(),
        statDistanceEs: cityDistanceEs.trim() || `${deptTrim}, Perú`,
        statDistanceEn: cityDistanceEn.trim() || cityDistanceEs.trim() || `${deptTrim}, Peru`,
        transitEs: transitEsFinal,
        transitEn:
          cityTransitEn.trim().length >= 5 ? cityTransitEn.trim() : transitEsFinal,
        festivitiesEs: festivitiesEsFinal,
        festivitiesEn:
          cityFestivitiesEn.trim().length >= 5
            ? cityFestivitiesEn.trim()
            : festivitiesEsFinal,
        climateEs: climateEsFinal,
        climateEn:
          cityClimateEn.trim().length >= 5 ? cityClimateEn.trim() : climateEsFinal,
        foodEs: foodEsFinal,
        foodEn: cityFoodEn.trim().length >= 5 ? cityFoodEn.trim() : foodEsFinal,
        events: cityEvents,
        previewSpots: cityPreviewSpots,
        status: cityStatus,
      };
      const existsInCloud = editingCitySlug
        ? customCities.some((c) => c.slug === editingCitySlug || c.id === editingCitySlug)
        : false;
      if (editingCitySlug && existsInCloud) {
        await updateCustomCity(editingCitySlug, payload);
      } else {
        await createCustomCity(payload);
      }
      resetCityForm();
    } catch (error) {
      setCityFormError(error instanceof Error ? error.message : 'No se pudo guardar la ciudad.');
    } finally {
      setSavingCity(false);
    }
  };

  const handleSaveAndroidConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setAndroidError(null);
    setAndroidSavedOk(false);
    const trimmedUrl = androidApkUrl.trim();
    if (trimmedUrl && !isValidHttpsApkUrl(trimmedUrl)) {
      setAndroidError('El enlace del archivo APK debe comenzar con https://');
      return;
    }
    setSavingAndroid(true);
    try {
      const saved = await saveAndroidApkConfig({
        apkUrl: trimmedUrl,
        versionName: androidVersionName.trim() || APP_VERSION,
        minAndroidSdk: Number(androidMinSdk) || 24,
        targetAndroidSdk: Number(androidTargetSdk) || 37,
        sha256Fingerprint: androidSha256.trim(),
        notesEs: androidNotesEs.trim(),
        notesEn: androidNotesEn.trim(),
      });
      setAndroidApkUrl(saved.apkUrl);
      setAndroidVersionName(saved.versionName);
      setAndroidMinSdk(String(saved.minAndroidSdk));
      setAndroidTargetSdk(String(saved.targetAndroidSdk));
      setAndroidSha256(saved.sha256Fingerprint);
      setAndroidNotesEs(saved.notesEs);
      setAndroidNotesEn(saved.notesEn);
      setAndroidSavedOk(true);
    } catch (err) {
      setAndroidError(err instanceof Error ? err.message : 'No se pudo guardar la configuración APK.');
    } finally {
      setSavingAndroid(false);
    }
  };

  const clearPendingMusicAudio = () => {
    setPendingMusicFile(null);
    setMusicFallbackNotice(null);
    setPendingMusicPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setResolvedMusicPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const resetMusicForm = () => {
    clearPendingMusicAudio();
    setShowMusicForm(false);
    setEditingMusicId(null);
    setMusicTitle('');
    setMusicArtist('Junior Mattos · IA');
    setMusicCityId(activeCityId || DEFAULT_CITY_ID);
    setMusicAudioUrl('');
    setMusicCoverUrl('');
    setMusicDurationSec(0);
    setMusicSortOrder('10');
    setMusicLyrics('');
    setMusicStatus('active');
    setMusicUploadPct(null);
    setUploadingMusicCover(false);
    setMusicFormError(null);
  };

  const startEditMusicTrack = (track: MusicTrackRecord) => {
    clearPendingMusicAudio();
    setEditingMusicId(track.id);
    setMusicTitle(track.title);
    setMusicArtist(track.artist);
    setMusicCityId(track.cityId || DEFAULT_CITY_ID);
    setMusicAudioUrl(track.audioUrl);
    setMusicCoverUrl(track.coverUrl || '');
    setMusicDurationSec(track.durationSec || 0);
    setMusicSortOrder(String(track.sortOrder ?? 10));
    setMusicLyrics(track.lyrics || '');
    setMusicStatus(track.status);
    setMusicUploadPct(null);
    setMusicFormError(null);
    setShowMusicForm(true);

    if (isFirestoreAudioUrl(track.audioUrl)) {
      setMusicFallbackNotice('Esta canción está guardada directamente en la base de datos de la app.');
      void resolveMusicTrackPlayableUrl(track.audioUrl)
        .then((res) => {
          setResolvedMusicPreviewUrl((prev) => {
            if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
            return res.src;
          });
        })
        .catch(() => {
          // ignore preview load failure
        });
    }
  };

  const handleMusicAudioFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMusicFormError(null);
    setMusicFallbackNotice(null);
    setMusicUploadPct(1);
    const stemTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    if (!musicTitle.trim() && stemTitle.length >= 2) {
      setMusicTitle(stemTitle.slice(0, 100));
    }
    try {
      const uploaded = await uploadAudioFileWithFallback(
        file,
        musicTitle || stemTitle || 'track',
        (pct) => setMusicUploadPct(pct)
      );

      if (uploaded.mode === 'storage') {
        clearPendingMusicAudio();
        setMusicAudioUrl(uploaded.audioUrl);
      } else {
        setPendingMusicFile(uploaded.file);
        setPendingMusicPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return uploaded.previewUrl;
        });
        setResolvedMusicPreviewUrl((prev) => {
          if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
          return null;
        });
        setMusicAudioUrl('');
        const sizeMb = (uploaded.file.size / (1024 * 1024)).toFixed(1);
        setMusicFallbackNotice(
          `Audio listo (${file.name} · ${sizeMb} MB). Se guardará en la nube de la app al pulsar «${
            editingMusicId ? 'Guardar cambios' : 'Publicar canción'
          }».`
        );
      }

      if (uploaded.durationSec > 0) {
        setMusicDurationSec(uploaded.durationSec);
      }
      setMusicUploadPct(null);
    } catch (err) {
      setMusicUploadPct(null);
      setMusicFormError(
        err instanceof Error
          ? err.message
          : 'No se pudo procesar el audio. Puedes pegar un enlace HTTPS directo (.mp3 / .m4a / Dropbox).'
      );
    }
  };

  const handleMusicCoverFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMusicCover(true);
    setMusicFormError(null);
    try {
      const uploaded = await uploadHighResPhotoWithFallback(
        file,
        'music_covers',
        editingMusicId || musicTitle || 'cover'
      );
      setMusicCoverUrl(uploaded.imageUrl);
    } catch {
      setMusicFormError('No se pudo procesar la imagen de portada.');
    } finally {
      setUploadingMusicCover(false);
    }
  };

  const handleSaveMusicTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = musicTitle.trim();
    const normalizedUrl = normalizeAudioUrl(musicAudioUrl);

    if (cleanTitle.length < 2) {
      setMusicFormError('Ingresa el título de la canción (mín. 2 caracteres).');
      return;
    }
    if (!pendingMusicFile && !isValidMusicAudioUrl(normalizedUrl)) {
      setMusicFormError('Sube un archivo de audio o pega una URL HTTPS válida (.mp3, .m4a, .wav o Dropbox).');
      return;
    }

    setMusicFormError(null);
    setSavingMusic(true);
    if (pendingMusicFile) {
      setMusicUploadPct(1);
    }

    try {
      let resolvedDuration = musicDurationSec;
      if (!resolvedDuration && pendingMusicFile) {
        resolvedDuration = await extractAudioFileDurationSec(pendingMusicFile);
      } else if (!resolvedDuration && normalizedUrl && !isFirestoreAudioUrl(normalizedUrl)) {
        resolvedDuration = await extractAudioFileDurationSec(normalizedUrl);
      }

      const payload = {
        cityId: musicCityId || DEFAULT_CITY_ID,
        title: cleanTitle,
        artist: musicArtist.trim() || 'Junior Mattos · IA',
        audioUrl: normalizedUrl,
        coverUrl: musicCoverUrl.trim() || undefined,
        lyrics: musicLyrics.trim() || undefined,
        durationSec: resolvedDuration,
        sortOrder: Math.max(0, Math.min(500, Number(musicSortOrder) || 10)),
        status: musicStatus,
      };

      if (editingMusicId) {
        await updateMusicTrackWithAudio(
          editingMusicId,
          payload,
          pendingMusicFile,
          (pct) => setMusicUploadPct(pct)
        );
      } else {
        await createMusicTrackWithAudio(
          payload,
          pendingMusicFile,
          (pct) => setMusicUploadPct(pct)
        );
      }

      const refreshed = await fetchAllMusicTracksAdmin();
      setMusicTracks(refreshed);
      resetMusicForm();
    } catch (err) {
      setMusicFormError(
        err instanceof Error ? err.message : 'No se pudo guardar la canción en Firestore.'
      );
    } finally {
      setMusicUploadPct(null);
      setSavingMusic(false);
    }
  };

  const handleToggleMusicStatus = async (track: MusicTrackRecord) => {
    const nextStatus: 'active' | 'paused' = track.status === 'active' ? 'paused' : 'active';
    try {
      await setMusicTrackStatus(track.id, nextStatus);
      setMusicTracks((prev) =>
        prev.map((item) => (item.id === track.id ? { ...item, status: nextStatus } : item))
      );
    } catch (err) {
      setMusicFormError(
        err instanceof Error ? err.message : 'No se pudo cambiar el estado de la canción.'
      );
    }
  };

  const handleDeleteMusicTrack = async (id: string) => {
    try {
      await deleteMusicTrack(id);
      setMusicTracks((prev) => prev.filter((item) => item.id !== id));
      if (editingMusicId === id) {
        resetMusicForm();
      }
    } catch (err) {
      setMusicFormError(
        err instanceof Error ? err.message : 'No se pudo eliminar la canción.'
      );
    }
  };

  if (!isOpen || !isAdmin) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/75 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="analytics-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2DFE7] bg-[#F7F6F2] text-[#161517] shadow-2xl dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-[#ECE8F0] bg-white px-4 py-3.5 dark:border-[#2A2830] dark:bg-[#1F1E22]">
          <div className="flex items-center gap-2">
            <BarChart3 size={20} className="text-[#9E7B00] dark:text-[#f3cf1f]" />
            <h2 id="analytics-modal-title" className="text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
              {t.analyticsTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loading}
              aria-label={t.refreshAnalytics}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:border-[#FF5412] hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2] cursor-pointer"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeLabel}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:border-[#FF5412] hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2] cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[#ECE8F0] bg-white px-4 py-2.5 dark:border-[#2A2830] dark:bg-[#1F1E22]">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            {t.analyticsTabOverview}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('places')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'places'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            <Compass size={12} />
            <span>
              {t.analyticsTabPlaces} ({mergedAdminPlaces.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('cities')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'cities'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            <Globe2 size={12} />
            <span>
              {lang === 'en' ? 'Cities' : 'Ciudades'} ({mergedAdminCities.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('community')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'community'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : pendingCommunity.length > 0
                  ? 'bg-[#FFF7DF] text-[#785C00] hover:bg-[#FDEFB8] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f] dark:hover:bg-[#f3cf1f]/25'
                  : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            <Camera size={12} />
            <span>
              {t.analyticsTabCommunity} ({communityPhotos.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('businesses')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'businesses'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : expiringBusinesses.length > 0
                  ? 'bg-[#FFEBE8] text-[#B32812] hover:bg-[#FFD8D2] dark:bg-red-950/60 dark:text-red-300'
                  : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            <Store size={12} />
            <span>
              {t.analyticsTabBusinesses} ({businesses.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('android')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'android'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            <Smartphone size={12} />
            <span>{t.adminApkTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('music')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'music'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            <Music size={12} />
            <span>
              {t.adminMusicTab} ({musicTracks.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            {t.analyticsTabUsers} ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('comments')}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'comments'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            {t.analyticsTabComments} ({comments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('reports')}
            className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                : reports.length > 0
                  ? 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/70'
                  : 'text-[#4A4752] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C]'
            }`}
          >
            <Flag size={12} />
            <span>
              {t.analyticsTabReports} ({reports.length})
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {activeTab === 'overview' && (
            <>
              {expiringBusinesses.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FF5412]/40 bg-[#FFEBE8] px-3.5 py-2.5 text-xs text-[#B32812] dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={15} className="shrink-0" />
                    <span className="font-semibold">
                      {expiringBusinesses.length} negocio(s) por vencer o vencido(s) (≤ 5 días):{' '}
                      {expiringBusinesses.slice(0, 2).map((e) => e.biz.name).join(', ')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('businesses')}
                    className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#161517] shadow-xs hover:bg-[#FFF7DF] dark:bg-[#1F1E22] dark:text-[#f3cf1f] cursor-pointer"
                  >
                    Gestionar negocios
                  </button>
                </div>
              )}

              <div className="rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] p-3 text-xs leading-relaxed text-[#785C00] dark:border-[#f3cf1f]/30 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
                {t.analyticsPrivacyNote}
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E2DFE7] bg-white p-3.5 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                    <Eye size={14} className="text-[#9E7B00] dark:text-[#f3cf1f]" />
                    <span>{t.analyticsTotalVisits}</span>
                  </div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
                    {visits.length}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2DFE7] bg-white p-3.5 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                    <Users size={14} className="text-[#FF5412]" />
                    <span>{t.analyticsUniqueVisitors}</span>
                  </div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
                    {stats.uniqueVisitors}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2DFE7] bg-white p-3.5 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                    <UserCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
                    <span>{t.analyticsGoogleUsers}</span>
                  </div>
                  <div className="mt-1 text-2xl font-extrabold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
                    {users.length}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E2DFE7] bg-white p-3.5 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                    <Smartphone size={14} className="text-[#F42B6E]" />
                    <span>{t.analyticsDevices}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs font-bold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
                    <span className="inline-flex items-center gap-1">
                      <Smartphone size={13} /> {stats.mobileCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Monitor size={13} /> {stats.desktopCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.analyticsTopPlaces}
                </h3>
                {stats.topPlaces.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.analyticsNoData}</p>
                ) : (
                  <div className="space-y-2.5">
                    {stats.topPlaces.map((item) => (
                      <div key={item.placeId}>
                        <div className="mb-1 flex justify-between text-xs font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                          <span className="truncate pr-2">{item.name}</span>
                          <span className="tabular-nums text-[#9E7B00] dark:text-[#f3cf1f]">{item.count}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#28262C]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#f3cf1f] via-[#FF5412] to-[#F42B6E]"
                            style={{
                              width: `${Math.round((item.count / stats.maxPlaceCount) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.analyticsRecentVisits}
                </h3>
                {visits.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.analyticsNoData}</p>
                ) : (
                  <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {visits.slice(0, 25).map((v) => {
                      const matchedPlace = v.placeId
                        ? mergedAdminPlaces.find((entry) => entry.place.id === v.placeId)?.place
                        : undefined;
                      const placeLabel = matchedPlace
                        ? getPlaceText(matchedPlace, lang).name
                        : v.screen;
                      const userEmail = v.uid ? usersByUid.get(v.uid)?.email : undefined;
                      return (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#161517] dark:text-[#F7F6F2]">
                              {v.visitorName}
                              {userEmail && (
                                <span className="ml-1.5 font-normal text-[#6F6A7A] dark:text-[#948F9E]">
                                  ({userEmail})
                                </span>
                              )}
                            </p>
                            <p className="truncate text-[#4A4752] dark:text-[#C6C2CE]">
                              {placeLabel} · {v.deviceType === 'mobile' ? 'Móvil' : 'PC'} ·{' '}
                              {v.lang.toUpperCase()}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                            {formatDateTime(v.createdAtMs, lang)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Community Moderation Tab */}
          {activeTab === 'community' && (
            <>
              {pendingCommunity.length > 0 && (
                <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                  <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {t.adminPendingApproval} ({pendingCommunity.length})
                  </h3>
                  <div className="space-y-4">
                    {pendingCommunity.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[#E2DFE7] bg-[#EFECE6] p-3 dark:border-[#34313A] dark:bg-[#28262C]"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewItem({
                                title: item.title,
                                subtitle: item.locationName,
                                description: item.description,
                                imageUrl: item.imageDataUrl,
                                authorName: item.authorName,
                                authorPhoto: item.authorPhoto,
                                is360: item.is360,
                              })
                            }
                            className="relative h-32 w-full shrink-0 overflow-hidden rounded-lg bg-black sm:w-44 cursor-pointer"
                          >
                            <img
                              src={item.imageDataUrl}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute right-2 bottom-2 rounded-md bg-[#161517]/85 px-2 py-0.5 text-[10px] font-bold text-[#f3cf1f]">
                              {item.is360 ? t.communityOpen360Real : t.communityOpen360}
                            </span>
                          </button>

                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                              {item.title}
                            </p>
                            <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">
                              {item.locationName} · {item.authorName} (
                              {usersByUid.get(item.authorUid)?.email || item.authorUid})
                            </p>
                            <p className="mt-1.5 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                              {item.description}
                            </p>

                            <input
                              type="text"
                              value={rejectDrafts[item.id] ?? ''}
                              onChange={(e) =>
                                setRejectDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              placeholder={`${t.adminRejectReasonPrompt} ${t.adminRejectDefaultBiz}`}
                              className="mt-2.5 w-full rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1.5 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                            />

                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleReviewCommunityPhoto(item, 'approved')
                                }
                                className="flex min-h-[38px] items-center gap-1 rounded-full bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                <Check size={14} />
                                <span>{t.adminApproveBtn}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleReviewCommunityPhoto(item, 'rejected')
                                }
                                className="flex min-h-[38px] items-center gap-1 rounded-full bg-red-600 px-3.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
                              >
                                <X size={14} />
                                <span>{t.adminRejectBtn}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditCommunityPhoto(item)}
                                className="flex min-h-[38px] items-center gap-1 rounded-full border border-[#E2DFE7] bg-white px-3 text-xs font-semibold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                              >
                                <Pencil size={13} />
                                <span>{t.adminEditCommunity}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePromoteCommunityToPlace(item)}
                                className="flex min-h-[38px] items-center gap-1 rounded-full bg-[#f3cf1f] px-3 text-xs font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                              >
                                <ArrowUpRight size={13} />
                                <span>Promover a Lugar 360°</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteCommunityPhoto(item.id)}
                                className="flex min-h-[38px] items-center gap-1 rounded-full border border-[#E2DFE7] bg-white px-3 text-xs font-semibold text-[#4A4752] hover:border-red-400 hover:text-red-600 dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-red-500/60 dark:hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <input
                ref={editCommFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleEditCommFilePicked(e)}
                className="hidden"
              />

              {editingCommId && (
                <form
                  onSubmit={(e) => void handleSaveCommunityEdit(e)}
                  className="space-y-3 rounded-xl border border-[#E5BD0F] bg-[#FFFDF5] p-4 shadow-xs dark:border-[#f3cf1f]/40 dark:bg-[#1F1E22]"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                      <Pencil size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                      <span>{t.communityEditFormTitle}</span>
                    </h4>
                    <button
                      type="button"
                      onClick={resetCommunityEdit}
                      className="text-xs font-semibold text-[#6F6A7A] hover:text-[#161517] dark:text-[#948F9E] dark:hover:text-[#F7F6F2] cursor-pointer"
                    >
                      {t.adminCancelEdit}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      maxLength={90}
                      value={editCommTitle}
                      onChange={(e) => setEditCommTitle(e.target.value)}
                      placeholder={t.communityPlaceTitlePlaceholder}
                      className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={editCommLocation}
                      onChange={(e) => setEditCommLocation(e.target.value)}
                      placeholder={t.communityLocationPlaceholder}
                      className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <select
                      aria-label={t.adminCityLabel}
                      value={editCommCityId}
                      onChange={(e) => setEditCommCityId(e.target.value)}
                      className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
                    >
                      {allCities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {t.adminCityLabel}: {c.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t.communityCategoryLabel}
                      value={editCommCategory}
                      onChange={(e) => setEditCommCategory(e.target.value as CommunityCategory)}
                      className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
                    >
                      <option value="viewpoint">{t.communityCatViewpoint}</option>
                      <option value="nature">{t.communityCatNature}</option>
                      <option value="culture">{t.communityCatCulture}</option>
                      <option value="religious">{t.communityCatReligious}</option>
                    </select>
                  </div>

                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={editCommDescription}
                    onChange={(e) => setEditCommDescription(e.target.value)}
                    placeholder={t.communityDescriptionPlaceholder}
                    className="w-full rounded-lg border border-[#E2DFE7] bg-white p-2.5 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => editCommFileRef.current?.click()}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3.5 text-xs font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                    >
                      <ImagePlus size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                      <span>{t.communityChangePhoto}</span>
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      <input
                        type="checkbox"
                        checked={editCommIs360}
                        onChange={(e) => setEditCommIs360(e.target.checked)}
                        className="h-4 w-4 accent-[#FF5412] dark:accent-[#f3cf1f]"
                      />
                      <span>{t.communityIs360Toggle}</span>
                    </label>
                    {editCommImageDataUrl && (
                      <img
                        src={editCommImageDataUrl}
                        alt={editCommTitle || 'Preview'}
                        className="h-10 w-16 rounded-md border border-[#E2DFE7] object-cover dark:border-[#34313A]"
                      />
                    )}
                  </div>

                  {editCommError && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                      {editCommError}
                    </p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={savingCommEdit}
                      className="min-h-[40px] rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      {savingCommEdit ? t.communitySavingEdit : t.adminSaveCommunity}
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.analyticsTabCommunity} ({reviewedCommunity.length})
                </h3>
                {reviewedCommunity.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.communityEmpty}</p>
                ) : (
                  <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {reviewedCommunity.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewItem({
                                title: item.title,
                                subtitle: item.locationName,
                                description: item.description,
                                imageUrl: item.imageDataUrl,
                                authorName: item.authorName,
                                authorPhoto: item.authorPhoto,
                                is360: item.is360,
                              })
                            }
                            className="relative h-16 w-24 shrink-0 overflow-hidden rounded-lg bg-black cursor-pointer"
                          >
                            <img
                              src={item.imageDataUrl}
                              alt={item.title}
                              className="h-full w-full object-cover"
                            />
                          </button>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                              {item.authorName} ·{' '}
                              {usersByUid.get(item.authorUid)?.email || item.locationName}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[#4A4752] dark:text-[#C6C2CE]">
                              {item.description}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePromoteCommunityToPlace(item)}
                            className="flex min-h-[34px] items-center gap-1 rounded-full bg-[#f3cf1f] px-3 text-[11px] font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                          >
                            <ArrowUpRight size={12} />
                            <span>Promover a 360°</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditCommunityPhoto(item)}
                            className="flex min-h-[34px] items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 text-[11px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                          >
                            <Pencil size={12} />
                            <span>{t.adminEditCommunity}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCommunityPhoto(item.id)}
                            className="flex min-h-[34px] items-center gap-1 rounded-full border border-red-300 bg-red-50 px-3 text-[11px] font-bold text-red-700 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-950/60 dark:text-red-300 dark:hover:bg-red-900/70 cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>{lang === 'en' ? 'Delete' : 'Eliminar'}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Dynamic Cities CMS Tab */}
          {activeTab === 'cities' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                    Ciudades y Destinos Dinámicos ({allCities.length} activos)
                  </h3>
                  <p className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                    Agrega nuevas ciudades del Perú en vivo con guía, clima, festividades y mapa sin redesplegar código.
                  </p>
                </div>
                {!showCityForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetCityForm();
                      setShowCityForm(true);
                    }}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Agregar ciudad</span>
                  </button>
                )}
              </div>

              <input
                ref={cityHeroFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleCityHeroPicked(e)}
                className="hidden"
              />

              {showCityForm && (
                <form
                  onSubmit={(e) => void handleSaveCity(e)}
                  className="space-y-3 rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                      {editingCitySlug ? `Editar ciudad (${editingCitySlug})` : 'Nueva ciudad del Perú'}
                    </h4>
                    <button
                      type="button"
                      onClick={resetCityForm}
                      className="text-xs font-semibold text-[#6F6A7A] hover:text-[#161517] dark:text-[#948F9E] dark:hover:text-[#F7F6F2] cursor-pointer"
                    >
                      {t.adminCancelEdit}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={cityName}
                      onChange={(e) => {
                        setCityName(e.target.value);
                        if (!editingCitySlug) {
                          setCitySlug(
                            e.target.value
                              .toLowerCase()
                              .normalize('NFD')
                              .replace(/[\u0300-\u036f]/g, '')
                              .replace(/[^a-z0-9_-]+/g, '-')
                              .replace(/^-+|-+$/g, '')
                              .slice(0, 40)
                          );
                        }
                      }}
                      placeholder="Nombre de la ciudad (ej. Arequipa)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={cityDepartment}
                      onChange={(e) => setCityDepartment(e.target.value)}
                      placeholder="Departamento (ej. Arequipa)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <input
                      type="text"
                      disabled={Boolean(editingCitySlug)}
                      maxLength={40}
                      value={citySlug}
                      onChange={(e) => setCitySlug(e.target.value)}
                      placeholder="Identificador URL (ej. arequipa)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] disabled:opacity-60 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <input
                      type="text"
                      maxLength={60}
                      value={cityDistanceEs}
                      onChange={(e) => setCityDistanceEs(e.target.value)}
                      placeholder="Distancia o altitud (ej. 2,335 m s. n. m.)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <input
                      type="text"
                      required
                      value={cityLat}
                      onChange={(e) => setCityLat(e.target.value)}
                      placeholder="Latitud centro (ej. -16.3988)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <input
                      type="text"
                      required
                      value={cityLng}
                      onChange={(e) => setCityLng(e.target.value)}
                      placeholder="Longitud centro (ej. -71.5369)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <input
                      type="text"
                      required
                      maxLength={140}
                      value={cityTaglineEs}
                      onChange={(e) => setCityTaglineEs(e.target.value)}
                      placeholder="Lema corto (ej. La Ciudad Blanca)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <input
                      type="text"
                      maxLength={140}
                      value={cityTaglineEn}
                      onChange={(e) => setCityTaglineEn(e.target.value)}
                      placeholder="Tagline en inglés (ej. The White City)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={uploadingCityHero}
                      onClick={() => cityHeroFileRef.current?.click()}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E5BD0F] bg-[#FFFDF5] px-3.5 text-xs font-bold text-[#161517] dark:border-[#f3cf1f]/50 dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                    >
                      {uploadingCityHero ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />}
                      <span>{cityHeroImage ? 'Cambiar foto de portada' : 'Subir foto de portada'}</span>
                    </button>
                    {cityHeroImage && (
                      <img
                        src={cityHeroImage}
                        alt={cityName || 'Portada'}
                        className="h-10 w-16 rounded-md border border-[#E2DFE7] object-cover dark:border-[#34313A]"
                      />
                    )}
                  </div>

                  <textarea
                    required
                    rows={2}
                    maxLength={800}
                    value={cityIntroEs}
                    onChange={(e) => setCityIntroEs(e.target.value)}
                    placeholder="Descripción introductoria del destino..."
                    className="w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2.5 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                  />

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <textarea
                      rows={2}
                      maxLength={800}
                      value={cityTransitEs}
                      onChange={(e) => setCityTransitEs(e.target.value)}
                      placeholder="Cómo llegar y moverse (opcional)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <textarea
                      rows={2}
                      maxLength={800}
                      value={cityFestivitiesEs}
                      onChange={(e) => setCityFestivitiesEs(e.target.value)}
                      placeholder="Festividades principales (opcional)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={cityClimateEs}
                      onChange={(e) => setCityClimateEs(e.target.value)}
                      placeholder="Clima y qué llevar (opcional)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                    <textarea
                      rows={2}
                      maxLength={600}
                      value={cityFoodEs}
                      onChange={(e) => setCityFoodEs(e.target.value)}
                      placeholder="Gastronomía típica (opcional)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    />
                  </div>

                  {/* Optional English fields & stats */}
                  <details className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-3 dark:border-[#34313A] dark:bg-[#28262C]">
                    <summary className="cursor-pointer text-xs font-bold text-[#4A4752] dark:text-[#C6C2CE]">
                      Subtítulo, traducciones al inglés y crédito de portada (opcional)
                    </summary>
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        maxLength={50}
                        value={cityShortName}
                        onChange={(e) => setCityShortName(e.target.value)}
                        placeholder="Nombre corto (ej. Motupe)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1.5 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                      <input
                        type="text"
                        maxLength={100}
                        value={cityHeroCredit}
                        onChange={(e) => setCityHeroCredit(e.target.value)}
                        placeholder="Crédito foto portada (opcional)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1.5 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                      <input
                        type="text"
                        maxLength={220}
                        value={cityHeroSubtitleEs}
                        onChange={(e) => setCityHeroSubtitleEs(e.target.value)}
                        placeholder="Subtítulo portada (ES)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1.5 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                      <input
                        type="text"
                        maxLength={220}
                        value={cityHeroSubtitleEn}
                        onChange={(e) => setCityHeroSubtitleEn(e.target.value)}
                        placeholder="Hero subtitle (EN)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1.5 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                      <input
                        type="text"
                        maxLength={60}
                        value={cityDistanceEn}
                        onChange={(e) => setCityDistanceEn(e.target.value)}
                        placeholder="Distance / Altitude (EN)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1.5 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] sm:col-span-2"
                      />
                      <textarea
                        rows={2}
                        maxLength={800}
                        value={cityIntroEn}
                        onChange={(e) => setCityIntroEn(e.target.value)}
                        placeholder="Introductory description (EN)"
                        className="rounded-lg border border-[#E2DFE7] bg-white p-2 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] sm:col-span-2"
                      />
                      <textarea
                        rows={2}
                        maxLength={800}
                        value={cityTransitEn}
                        onChange={(e) => setCityTransitEn(e.target.value)}
                        placeholder="Getting there & transit (EN)"
                        className="rounded-lg border border-[#E2DFE7] bg-white p-2 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                      <textarea
                        rows={2}
                        maxLength={800}
                        value={cityFestivitiesEn}
                        onChange={(e) => setCityFestivitiesEn(e.target.value)}
                        placeholder="Festivities (EN)"
                        className="rounded-lg border border-[#E2DFE7] bg-white p-2 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={cityClimateEn}
                        onChange={(e) => setCityClimateEn(e.target.value)}
                        placeholder="Climate & tips (EN)"
                        className="rounded-lg border border-[#E2DFE7] bg-white p-2 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={cityFoodEn}
                        onChange={(e) => setCityFoodEn(e.target.value)}
                        placeholder="Local cuisine (EN)"
                        className="rounded-lg border border-[#E2DFE7] bg-white p-2 text-xs dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                    </div>
                  </details>

                  {/* Structured Festivities Builder */}
                  <div className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-3 dark:border-[#34313A] dark:bg-[#28262C]">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                        <CalendarDays size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                        <span>Fechas festivas ({cityEvents.length}/12)</span>
                      </span>
                      {cityEvents.length < 12 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCityEvents((prev) => [
                              ...prev,
                              {
                                id: `ev-${Date.now()}`,
                                month: 8,
                                day: 15,
                                dateLabel: { es: '15 de agosto', en: 'August 15' },
                                title: { es: '', en: '' },
                                detail: { es: '', en: '' },
                              },
                            ])
                          }
                          className="rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-[#161517] dark:bg-[#1F1E22] dark:text-[#f3cf1f] cursor-pointer"
                        >
                          + Agregar fecha
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {cityEvents.map((ev, idx) => (
                        <div key={ev.id} className="grid grid-cols-1 gap-1.5 rounded-lg bg-white p-2 dark:bg-[#1F1E22] sm:grid-cols-12">
                          <input
                            type="number"
                            min={1}
                            max={12}
                            value={ev.month}
                            onChange={(e) => {
                              const next = [...cityEvents];
                              next[idx] = { ...ev, month: Number(e.target.value) || 1 };
                              setCityEvents(next);
                            }}
                            placeholder="Mes"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-2"
                          />
                          <input
                            type="number"
                            min={1}
                            max={31}
                            value={ev.day}
                            onChange={(e) => {
                              const next = [...cityEvents];
                              next[idx] = { ...ev, day: Number(e.target.value) || 1 };
                              setCityEvents(next);
                            }}
                            placeholder="Día"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-2"
                          />
                          <input
                            type="text"
                            maxLength={80}
                            value={ev.dateLabel.es}
                            onChange={(e) => {
                              const next = [...cityEvents];
                              next[idx] = { ...ev, dateLabel: { es: e.target.value, en: e.target.value } };
                              setCityEvents(next);
                            }}
                            placeholder="Etiqueta fecha"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-3"
                          />
                          <input
                            type="text"
                            maxLength={120}
                            value={ev.title.es}
                            onChange={(e) => {
                              const next = [...cityEvents];
                              next[idx] = { ...ev, title: { es: e.target.value, en: e.target.value } };
                              setCityEvents(next);
                            }}
                            placeholder="Título festividad"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-4"
                          />
                          <button
                            type="button"
                            onClick={() => setCityEvents((prev) => prev.filter((_, i) => i !== idx))}
                            className="flex items-center justify-center text-red-500 sm:col-span-1 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                          <input
                            type="text"
                            maxLength={320}
                            value={ev.detail.es}
                            onChange={(e) => {
                              const next = [...cityEvents];
                              next[idx] = { ...ev, detail: { es: e.target.value, en: e.target.value } };
                              setCityEvents(next);
                            }}
                            placeholder="Detalle breve de la festividad (opcional)"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-12"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Preview Spots Builder */}
                  <div className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-3 dark:border-[#34313A] dark:bg-[#28262C]">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                        <Compass size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                        <span>Puntos de referencia del destino ({cityPreviewSpots.length}/12)</span>
                      </span>
                      {cityPreviewSpots.length < 12 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCityPreviewSpots((prev) => [
                              ...prev,
                              {
                                id: `spot-${Date.now()}`,
                                name: { es: '', en: '' },
                                category: { es: 'Atractivo', en: 'Landmark' },
                                summary: { es: '', en: '' },
                                latitude: Number(cityLat) || -6.1546,
                                longitude: Number(cityLng) || -79.7169,
                              },
                            ])
                          }
                          className="rounded-md bg-white px-2.5 py-1 text-[11px] font-bold text-[#161517] dark:bg-[#1F1E22] dark:text-[#f3cf1f] cursor-pointer"
                        >
                          + Agregar punto
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {cityPreviewSpots.map((sp, idx) => (
                        <div key={sp.id} className="grid grid-cols-1 gap-1.5 rounded-lg bg-white p-2 dark:bg-[#1F1E22] sm:grid-cols-12">
                          <input
                            type="text"
                            maxLength={120}
                            value={sp.name.es}
                            onChange={(e) => {
                              const next = [...cityPreviewSpots];
                              next[idx] = { ...sp, name: { es: e.target.value, en: e.target.value } };
                              setCityPreviewSpots(next);
                            }}
                            placeholder="Nombre del punto"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-5"
                          />
                          <input
                            type="text"
                            maxLength={80}
                            value={sp.category.es}
                            onChange={(e) => {
                              const next = [...cityPreviewSpots];
                              next[idx] = { ...sp, category: { es: e.target.value, en: e.target.value } };
                              setCityPreviewSpots(next);
                            }}
                            placeholder="Categoría"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-3"
                          />
                          <input
                            type="number"
                            step="any"
                            value={sp.latitude}
                            onChange={(e) => {
                              const next = [...cityPreviewSpots];
                              next[idx] = { ...sp, latitude: Number(e.target.value) || 0 };
                              setCityPreviewSpots(next);
                            }}
                            placeholder="Lat"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-2"
                          />
                          <input
                            type="number"
                            step="any"
                            value={sp.longitude}
                            onChange={(e) => {
                              const next = [...cityPreviewSpots];
                              next[idx] = { ...sp, longitude: Number(e.target.value) || 0 };
                              setCityPreviewSpots(next);
                            }}
                            placeholder="Lng"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-1"
                          />
                          <button
                            type="button"
                            onClick={() => setCityPreviewSpots((prev) => prev.filter((_, i) => i !== idx))}
                            className="flex items-center justify-center text-red-500 sm:col-span-1 cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                          <input
                            type="text"
                            maxLength={320}
                            value={sp.summary.es}
                            onChange={(e) => {
                              const next = [...cityPreviewSpots];
                              next[idx] = { ...sp, summary: { es: e.target.value, en: e.target.value } };
                              setCityPreviewSpots(next);
                            }}
                            placeholder="Resumen breve"
                            className="rounded border border-[#E2DFE7] px-2 py-1 text-xs dark:border-[#34313A] dark:bg-[#28262C] sm:col-span-12"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {cityFormError && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                      {cityFormError}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={cityStatus}
                      onChange={(e) => setCityStatus(e.target.value as 'active' | 'paused')}
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                    >
                      <option value="active">Activa en selector</option>
                      <option value="paused">Borrador / Pausada</option>
                    </select>
                    <button
                      type="submit"
                      disabled={savingCity}
                      className="min-h-[40px] rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      {savingCity ? 'Guardando...' : 'Guardar ciudad'}
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                <h4 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[#6F6A7A] dark:text-[#948F9E]">
                  Todas las ciudades ({mergedAdminCities.length}) · Edita Motupe y cualquier destino
                </h4>
                <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                  {mergedAdminCities.map(({ slug, config, cloudRecord, isBuiltIn }) => {
                    const effectiveHero = cloudRecord?.heroImage || config.heroImage;
                    const effectiveName = cloudRecord?.name || config.name;
                    const effectiveDept = cloudRecord?.department || config.department;
                    const effectiveStatus = cloudRecord?.status || 'active';
                    return (
                      <div key={slug} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={effectiveHero}
                            alt={effectiveName}
                            className="h-10 w-14 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                                {effectiveName} ·{' '}
                                <span className="font-normal text-[#6F6A7A] dark:text-[#948F9E]">
                                  {effectiveDept}
                                </span>
                              </p>
                              <span
                                className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                  cloudRecord
                                    ? 'bg-[#FFF7DF] text-[#785C00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]'
                                    : 'bg-[#EFECE6] text-[#4A4752] dark:bg-[#28262C] dark:text-[#C6C2CE]'
                                }`}
                              >
                                {isBuiltIn
                                  ? cloudRecord
                                    ? 'Editada en la nube'
                                    : 'Ciudad base'
                                  : effectiveStatus === 'active'
                                    ? 'Personalizada · Activa'
                                    : 'Personalizada · Pausada'}
                              </span>
                            </div>
                            <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                              /{slug} · {cloudRecord?.taglineEs || config.tagline.es}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              startEditCityRecord(
                                cloudRecord ?? cityConfigToCustomCityRecord(config)
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                          >
                            <Pencil size={11} />
                            <span>Editar</span>
                          </button>
                          {isBuiltIn && cloudRecord && (
                            <button
                              type="button"
                              onClick={() => void deleteCustomCity(cloudRecord.id)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-bold text-[#4A4752] hover:border-red-400 hover:text-red-600 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-red-500/60 dark:hover:text-red-300 cursor-pointer"
                            >
                              <RotateCcw size={11} />
                              <span>Restaurar original</span>
                            </button>
                          )}
                          {!isBuiltIn && cloudRecord && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void setCustomCityStatus(
                                    cloudRecord.id,
                                    cloudRecord.status === 'active' ? 'paused' : 'active'
                                  )
                                }
                                className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-bold text-[#4A4752] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] cursor-pointer"
                              >
                                {cloudRecord.status === 'active' ? 'Pausar' : 'Activar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void deleteCustomCity(cloudRecord.id)}
                                aria-label="Eliminar ciudad"
                                className="rounded-full p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Businesses Membership CRUD Tab */}
          {activeTab === 'businesses' && (
            <div className="space-y-4">
              {expiringBusinesses.length > 0 && (
                <div className="rounded-xl border border-[#FF5412]/40 bg-[#FFEBE8] p-3 text-xs text-[#B32812] dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-200">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle size={14} />
                    <span>Alertas de vencimiento ({expiringBusinesses.length})</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {expiringBusinesses.map(({ biz, daysLeft }) => (
                      <button
                        key={biz.id}
                        type="button"
                        onClick={() => void handleRenewBusiness30Days(biz)}
                        className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-[#161517] shadow-xs hover:bg-[#FFF7DF] dark:bg-[#1F1E22] dark:text-[#f3cf1f] cursor-pointer"
                      >
                        <span>{biz.name} ({daysLeft <= 0 ? 'vencido' : `${daysLeft}d`}) · +30d</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.analyticsTabBusinesses} ({businesses.length})
                </h3>
                {!showBizForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetBizForm();
                      setShowBizForm(true);
                    }}
                    className="flex min-h-[40px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>{t.adminAddBusiness}</span>
                  </button>
                )}
              </div>

              <input
                ref={bizFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleBizFilePicked(e)}
                className="hidden"
              />
              <input
                ref={bizExtraFileRef}
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => void handleBizExtraFilesPicked(e)}
                className="hidden"
              />

              {showBizForm && (
                <form
                  onSubmit={(e) => void handleSaveBusiness(e)}
                  className="space-y-3 rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                      {editingBizId ? t.adminEditBusiness : t.adminAddBusiness}
                    </h4>
                    <button
                      type="button"
                      onClick={resetBizForm}
                      className="text-xs font-semibold text-[#6F6A7A] hover:text-[#161517] dark:text-[#948F9E] dark:hover:text-[#F7F6F2] cursor-pointer"
                    >
                      {t.adminCancelEdit}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      aria-label={t.adminCityLabel}
                      value={bizCityId}
                      onChange={(e) => {
                        const nextCity = getCityById(e.target.value);
                        setBizCityId(nextCity.id);
                        if (!editingBizId) {
                          setBizLatitude(nextCity.center.latitude.toFixed(4));
                          setBizLongitude(nextCity.center.longitude.toFixed(4));
                        }
                      }}
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs font-semibold text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f] sm:col-span-2"
                    >
                      {allCities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {t.adminCityLabel}: {c.name} ({c.department})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={bizName}
                      onChange={(e) => setBizName(e.target.value)}
                      placeholder="Nombre del negocio"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <select
                      value={bizCategory}
                      onChange={(e) =>
                        setBizCategory(e.target.value as BusinessCategory)
                      }
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
                    >
                      <option value="restaurant">{t.businessesCatRestaurant}</option>
                      <option value="lodging">{t.businessesCatLodging}</option>
                      <option value="crafts">{t.businessesCatCrafts}</option>
                      <option value="tours">{t.businessesCatTours}</option>
                      <option value="services">{t.businessesCatServices}</option>
                    </select>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={bizAddress}
                      onChange={(e) => setBizAddress(e.target.value)}
                      placeholder="Dirección del negocio"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <input
                      type="text"
                      maxLength={30}
                      value={bizWhatsapp}
                      onChange={(e) => setBizWhatsapp(e.target.value)}
                      placeholder="WhatsApp (ej. 51987654321)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <input
                      type="text"
                      maxLength={100}
                      value={bizSchedule}
                      onChange={(e) => setBizSchedule(e.target.value)}
                      placeholder="Horario (ej. Lun–Dom · 8am–9pm)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <div className="flex gap-2">
                      <select
                        value={bizPlanTier}
                        onChange={(e) => {
                          const nextTier = e.target.value as BusinessPlanTier;
                          setBizPlanTier(nextTier);
                          if (!editingBizId) {
                            setBizIs360(nextTier !== 'standard');
                          }
                        }}
                        className="flex-1 rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-2 text-xs text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
                      >
                        <option value="standard">Plan Básico (Guía y Mapa)</option>
                        <option value="featured">Plan Destacado 360°</option>
                        <option value="tourist">Plan Turístico (Temporada)</option>
                      </select>
                      {!editingBizId && (
                        <select
                          value={bizMonths}
                          onChange={(e) => setBizMonths(Number(e.target.value))}
                          className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-2 text-xs text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
                        >
                          <option value={1}>1 mes (prueba/estándar)</option>
                          <option value={3}>3 meses (-10%)</option>
                          <option value={6}>6 meses (-15%)</option>
                          <option value={12}>12 meses (-20%)</option>
                        </select>
                      )}
                    </div>
                    <input
                      type="text"
                      value={bizLatitude}
                      onChange={(e) => setBizLatitude(e.target.value)}
                      placeholder="Latitud (ej. -6.1530)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <input
                      type="text"
                      value={bizLongitude}
                      onChange={(e) => setBizLongitude(e.target.value)}
                      placeholder="Longitud (ej. -79.7140)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      value={bizPromoText}
                      onChange={(e) => setBizPromoText(e.target.value)}
                      placeholder="Promoción o plato del día (opcional)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                    <input
                      type="text"
                      maxLength={120}
                      value={bizPassportBenefit}
                      onChange={(e) => setBizPassportBenefit(e.target.value)}
                      placeholder="Beneficio Pasaporte Motupe (opcional)"
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                  </div>

                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={bizDescription}
                    onChange={(e) => setBizDescription(e.target.value)}
                    placeholder="Descripción del negocio, platos, servicios o promociones..."
                    className="w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2.5 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => bizFileRef.current?.click()}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3.5 text-xs font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                    >
                      <ImagePlus size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                      <span>
                        {bizImageDataUrl
                          ? bizIs360
                            ? 'Cambiar foto 360°'
                            : 'Cambiar foto'
                          : bizIs360
                            ? 'Subir foto 360°'
                            : 'Subir foto del local'}
                      </span>
                    </button>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      <input
                        type="checkbox"
                        checked={bizIs360}
                        onChange={(e) => setBizIs360(e.target.checked)}
                        className="h-4 w-4 accent-[#FF5412] dark:accent-[#f3cf1f]"
                      />
                      <span>Foto en formato 360°</span>
                    </label>
                    {bizImageDataUrl && (
                      <img
                        src={bizImageDataUrl}
                        alt="Preview"
                        className="h-10 w-16 rounded-md border border-[#E2DFE7] object-cover dark:border-[#34313A]"
                      />
                    )}
                  </div>

                  {/* Multi-angle 360° gallery manager for this business */}
                  <div className="space-y-2.5 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3 dark:border-[#34313A] dark:bg-[#28262C]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-[#161517] dark:text-[#F7F6F2]">
                          Galería 360° adicional (múltiples ángulos)
                        </p>
                        <p className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                          Sube varios ángulos en 360° o fotos del local; el turista podrá explorarlos todos dentro del cuadro del negocio.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={uploadingBizExtraPhotos}
                        onClick={() => bizExtraFileRef.current?.click()}
                        className="flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5BD0F] bg-white px-3.5 text-xs font-bold text-[#161517] hover:border-[#FF5412] disabled:opacity-60 dark:border-[#f3cf1f]/50 dark:bg-[#1F1E22] dark:text-[#F7F6F2] cursor-pointer"
                      >
                        {uploadingBizExtraPhotos ? (
                          <Loader2 size={13} className="animate-spin text-[#FF5412] dark:text-[#f3cf1f]" />
                        ) : (
                          <ImagePlus size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                        )}
                        <span>{uploadingBizExtraPhotos ? 'Subiendo fotos...' : '+ Subir más ángulos 360°'}</span>
                      </button>
                    </div>

                    {loadingBizPhotos ? (
                      <div className="flex items-center gap-2 py-2 text-xs text-[#6F6A7A] dark:text-[#948F9E]">
                        <Loader2 size={14} className="animate-spin" />
                        <span>Cargando galería 360°...</span>
                      </div>
                    ) : editingBizId ? (
                      bizExtraPhotos.length === 0 ? (
                        <p className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                          Aún no hay ángulos adicionales. Usa el botón de arriba para agregar más vistas 360°.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {bizExtraPhotos.map((photo, idx) => (
                            <div
                              key={photo.id}
                              className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2DFE7] bg-white p-2 dark:border-[#34313A] dark:bg-[#1F1E22]"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewItem({
                                    title: photo.label || bizName || 'Vista 360°',
                                    subtitle: bizAddress || undefined,
                                    description: bizDescription || '',
                                    imageUrl: photo.imageDataUrl,
                                    is360: photo.is360,
                                  })
                                }
                                className="relative h-12 w-18 shrink-0 overflow-hidden rounded-md bg-black cursor-pointer"
                              >
                                <img
                                  src={photo.imageDataUrl}
                                  alt={photo.label}
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-[9px] font-bold text-[#f3cf1f]">
                                  {photo.is360 ? '360°' : 'Foto'}
                                </span>
                              </button>

                              <input
                                type="text"
                                maxLength={80}
                                value={photo.label}
                                onChange={(e) => {
                                  const nextLabel = e.target.value;
                                  setBizExtraPhotos((prev) =>
                                    prev.map((item) =>
                                      item.id === photo.id ? { ...item, label: nextLabel } : item
                                    )
                                  );
                                }}
                                onBlur={() => {
                                  if (!editingBizId) return;
                                  void updateBusinessPhoto(editingBizId, photo.id, {
                                    label: photo.label,
                                  });
                                }}
                                placeholder={`Nombre ángulo #${idx + 1} (ej. Terraza 360°)`}
                                className="min-w-[140px] flex-1 rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-1.5 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                              />

                              <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                                <input
                                  type="checkbox"
                                  checked={photo.is360}
                                  onChange={(e) => {
                                    const next360 = e.target.checked;
                                    setBizExtraPhotos((prev) =>
                                      prev.map((item) =>
                                        item.id === photo.id ? { ...item, is360: next360 } : item
                                      )
                                    );
                                    if (editingBizId) {
                                      void updateBusinessPhoto(editingBizId, photo.id, {
                                        is360: next360,
                                      });
                                    }
                                  }}
                                  className="h-3.5 w-3.5 accent-[#FF5412] dark:accent-[#f3cf1f]"
                                />
                                <span>360°</span>
                              </label>

                              <button
                                type="button"
                                onClick={() => {
                                  setBizImageDataUrl(photo.imageDataUrl);
                                  setBizIs360(photo.is360);
                                }}
                                className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[10px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                              >
                                Hacer portada
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  if (!editingBizId) return;
                                  void deleteBusinessPhoto(editingBizId, photo.id).then(() => {
                                    setBizExtraPhotos((prev) =>
                                      prev.filter((item) => item.id !== photo.id)
                                    );
                                  });
                                }}
                                aria-label="Eliminar foto del negocio"
                                className="rounded-full p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )
                    ) : stagedBizPhotos.length === 0 ? (
                      <p className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                        Puedes precargar ángulos adicionales ahora; se guardarán junto con el negocio.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {stagedBizPhotos.map((photo, idx) => (
                          <div
                            key={photo.tempId}
                            className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E2DFE7] bg-white p-2 dark:border-[#34313A] dark:bg-[#1F1E22]"
                          >
                            <img
                              src={photo.imageDataUrl}
                              alt={photo.label}
                              className="h-12 w-18 shrink-0 rounded-md object-cover"
                            />
                            <input
                              type="text"
                              maxLength={80}
                              value={photo.label}
                              onChange={(e) => {
                                const nextLabel = e.target.value;
                                setStagedBizPhotos((prev) =>
                                  prev.map((item) =>
                                    item.tempId === photo.tempId
                                      ? { ...item, label: nextLabel }
                                      : item
                                  )
                                );
                              }}
                              placeholder={`Nombre ángulo #${idx + 1}`}
                              className="min-w-[140px] flex-1 rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-1.5 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                            />
                            <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                              <input
                                type="checkbox"
                                checked={photo.is360}
                                onChange={(e) => {
                                  const next360 = e.target.checked;
                                  setStagedBizPhotos((prev) =>
                                    prev.map((item) =>
                                      item.tempId === photo.tempId
                                        ? { ...item, is360: next360 }
                                        : item
                                    )
                                  );
                                }}
                                className="h-3.5 w-3.5 accent-[#FF5412] dark:accent-[#f3cf1f]"
                              />
                              <span>360°</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setBizImageDataUrl(photo.imageDataUrl);
                                setBizIs360(photo.is360);
                              }}
                              className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[10px] font-bold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                            >
                              Hacer portada
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setStagedBizPhotos((prev) =>
                                  prev.filter((item) => item.tempId !== photo.tempId)
                                )
                              }
                              aria-label="Eliminar foto precargada"
                              className="rounded-full p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {bizFormError && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400">{bizFormError}</p>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={savingBiz}
                      className="min-h-[40px] rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      {t.adminSaveBusiness}
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                {businesses.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.adminNoBusinesses}</p>
                ) : (
                  <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {businesses.map((biz) => {
                      const daysLeft = Math.ceil(
                        (biz.membershipExpiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)
                      );
                      const isExpired = daysLeft <= 0;
                      const engagement = stats.businessEngagement.get(biz.id) ?? {
                        views: 0,
                        waClicks: 0,
                        dirClicks: 0,
                        shares: 0,
                      };
                      const planLabel =
                        biz.planTier === 'tourist'
                          ? t.businessesTouristBadge
                          : biz.planTier === 'featured'
                            ? t.businessesFeaturedBadge
                            : t.businessesStandardBadge;
                      return (
                        <div key={biz.id} className="py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <img
                                src={biz.imageDataUrl}
                                alt={biz.name}
                                className="h-12 w-16 shrink-0 rounded-lg object-cover"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                                    {biz.name}
                                  </p>
                                  <span className="rounded-md bg-[#FFF7DF] px-1.5 py-0.5 text-[10px] font-bold text-[#785C00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]">
                                    {getCityById(biz.cityId).shortName}
                                  </span>
                                  <span className="rounded-md bg-[#EFECE6] px-1.5 py-0.5 text-[10px] font-bold text-[#4A4752] dark:bg-[#28262C] dark:text-[#C6C2CE]">
                                    {planLabel}
                                  </span>
                                </div>
                                <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                                  {biz.address} ·{' '}
                                  <span
                                    className={
                                      biz.status === 'paused'
                                        ? 'font-bold text-[#9E7B00] dark:text-[#f3cf1f]'
                                        : isExpired
                                          ? 'font-bold text-red-600 dark:text-red-400'
                                          : 'font-bold text-emerald-700 dark:text-emerald-400'
                                    }
                                  >
                                    {biz.status === 'paused'
                                      ? t.adminPausedLabel
                                      : isExpired
                                        ? t.adminExpiredLabel
                                        : `${t.adminExpiresInPrefix} ${daysLeft} ${t.adminExpiresInSuffix}`}
                                  </span>
                                </p>
                                <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                                  {engagement.views} vistas · {engagement.waClicks} WA · {engagement.dirClicks} {t.directionsClicksLabel} · {engagement.shares} {t.sharesCountLabel}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleRenewBusiness30Days(biz)}
                              className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              {t.adminRenew30Days}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCopiedBizReport(false);
                                setBizReportTarget(biz);
                              }}
                              className="inline-flex items-center gap-1 rounded-full bg-[#FFF7DF] px-3 py-1 text-[11px] font-bold text-[#785C00] hover:bg-[#FDEFB8] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f] cursor-pointer"
                            >
                              <FileBarChart2 size={11} />
                              <span>Reporte</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBizQrTarget(biz)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E5BD0F] bg-white px-3 py-1 text-[11px] font-bold text-[#161517] hover:bg-[#FFF7DF] dark:border-[#f3cf1f]/40 dark:bg-[#28262C] dark:text-[#f3cf1f] cursor-pointer"
                            >
                              <QrCode size={11} />
                              <span>Cartel QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditBusiness(biz)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                            >
                              <Pencil size={11} />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleBusinessStatus(biz)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                            >
                              {biz.status === 'active' ? (
                                <>
                                  <Pause size={11} />
                                  <span>{t.adminPauseBusiness}</span>
                                </>
                              ) : (
                                <>
                                  <Play size={11} />
                                  <span>{t.adminActivateBusiness}</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteBusiness(biz.id)}
                              aria-label={t.deleteComment}
                              className="rounded-full p-1.5 text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {businessInquiries.length > 0 && (
                <div className="rounded-xl border border-[#E5BD0F] bg-[#FFFDF5] p-4 shadow-xs dark:border-[#f3cf1f]/35 dark:bg-[#1F1E22]">
                  <h4 className="text-xs font-bold tracking-wide text-[#9E7B00] uppercase dark:text-[#f3cf1f]">
                    Solicitudes de planes recibidas ({businessInquiries.length})
                  </h4>
                  <div className="mt-2.5 divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {businessInquiries.map((inq) => {
                      const cleanWa = inq.whatsapp.replace(/[^0-9]/g, '');
                      const planName =
                        inq.planTier === 'tourist'
                          ? t.businessesTouristBadge
                          : inq.planTier === 'featured'
                            ? t.businessesFeaturedBadge
                            : t.businessesStandardBadge;
                      return (
                        <div key={inq.id} className="py-2.5 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                                {inq.businessName}
                              </span>
                              <span className="ml-2 rounded-md bg-[#FFF7DF] px-1.5 py-0.5 text-[10px] font-bold text-[#785C00] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                                {planName}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                              {formatDateTime(inq.createdAtMs, lang)}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#4A4752] dark:text-[#C6C2CE]">
                            {inq.contactName} · WhatsApp: {inq.whatsapp}
                          </p>
                          {inq.notes && (
                            <p className="mt-0.5 text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">{inq.notes}</p>
                          )}
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => prefillFromInquiry(inq)}
                              className="rounded-full bg-[#f3cf1f] px-3 py-1 text-[11px] font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                            >
                              Registrar ficha
                            </button>
                            {cleanWa && (
                              <a
                                href={`https://wa.me/${cleanWa}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60"
                              >
                                Abrir WhatsApp
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteBusinessInquiry(inq.id)}
                              aria-label={t.deleteComment}
                              className="rounded-full p-1 text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'places' && (
            <div className="space-y-4">
              {!showPlaceForm && (
                <button
                  type="button"
                  onClick={() => {
                    resetPlaceForm();
                    setShowPlaceForm(true);
                  }}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-xs font-bold text-white shadow-xs hover:brightness-110 cursor-pointer"
                >
                  <Plus size={15} />
                  <span>{t.adminAddPlace}</span>
                </button>
              )}

              <input
                ref={placeFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handlePlaceFilePicked(e)}
                className="hidden"
              />

              {showPlaceForm && (
                <form
                  onSubmit={(e) => void handleSaveCustomPlace(e)}
                  className="space-y-3.5 rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                      {editingPlaceId ? t.adminEditPlace : t.adminAddPlace}
                    </h4>
                    <button
                      type="button"
                      onClick={resetPlaceForm}
                      className="text-xs font-semibold text-[#6F6A7A] hover:text-[#161517] dark:text-[#948F9E] dark:hover:text-[#F7F6F2] cursor-pointer"
                    >
                      {t.adminCancelEdit}
                    </button>
                  </div>

                  {/* Step 1: Manual Place Info & Free Local GPS Extractor */}
                  <div className="space-y-3 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3.5 dark:border-[#34313A] dark:bg-[#28262C]">
                    <p className="text-xs font-extrabold text-[#161517] dark:text-[#F7F6F2]">
                      1. Información del lugar y ubicación GPS
                    </p>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <select
                        aria-label={t.adminCityLabel}
                        value={placeCityId}
                        onChange={(e) => {
                          const nextCity = getCityById(e.target.value);
                          setPlaceCityId(nextCity.id);
                          if (!editingPlaceId && !placeMapsCoordsLink) {
                            setPlaceLatitude(nextCity.center.latitude.toFixed(4));
                            setPlaceLongitude(nextCity.center.longitude.toFixed(4));
                          }
                        }}
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs font-semibold text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f] sm:col-span-2"
                      >
                        {allCities.map((c) => (
                          <option key={c.id} value={c.id}>
                            {t.adminCityLabel}: {c.name} ({c.department})
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        maxLength={100}
                        value={placeName}
                        onChange={(e) => setPlaceName(e.target.value)}
                        placeholder="Nombre del lugar * (ej. Plaza de Armas)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs font-semibold text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />

                      <select
                        value={placeCategory}
                        onChange={(e) => setPlaceCategory(e.target.value as PlaceCategory)}
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
                      >
                        <option value="nature">{t.catNature}</option>
                        <option value="culture">{t.catCulture}</option>
                        <option value="religious">{t.catReligious}</option>
                      </select>

                      <input
                        type="text"
                        maxLength={100}
                        value={placeNameEn}
                        onChange={(e) => setPlaceNameEn(e.target.value)}
                        placeholder="Nombre en inglés (opcional)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f] sm:col-span-2"
                      />
                    </div>

                    <input
                      type="text"
                      maxLength={250}
                      value={placeDesc}
                      onChange={(e) => setPlaceDesc(e.target.value)}
                      placeholder="Descripción corta * (para la tarjeta en Explorar)"
                      className="w-full rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />

                    <textarea
                      maxLength={1500}
                      rows={3}
                      value={placeDescLong}
                      onChange={(e) => setPlaceDescLong(e.target.value)}
                      placeholder="Historia y detalles del lugar * (también se usará en la Audioguía)..."
                      className="w-full rounded-lg border border-[#E2DFE7] bg-white p-2.5 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />

                    <details className="rounded-lg border border-[#E2DFE7] bg-white p-2.5 dark:border-[#34313A] dark:bg-[#1F1E22]">
                      <summary className="cursor-pointer text-[11px] font-bold text-[#4A4752] dark:text-[#C6C2CE]">
                        Traducciones al inglés (opcional)
                      </summary>
                      <div className="mt-2 space-y-2">
                        <input
                          type="text"
                          maxLength={250}
                          value={placeDescEn}
                          onChange={(e) => setPlaceDescEn(e.target.value)}
                          placeholder="Short description in English (optional)"
                          className="w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-1.5 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                        />
                        <textarea
                          maxLength={1500}
                          rows={2}
                          value={placeDescLongEn}
                          onChange={(e) => setPlaceDescLongEn(e.target.value)}
                          placeholder="Detailed history in English (optional)"
                          className="w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                        />
                      </div>
                    </details>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        maxLength={100}
                        value={placeBestTime}
                        onChange={(e) => setPlaceBestTime(e.target.value)}
                        placeholder="Mejor horario (ej. 8am – 5pm)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                      <input
                        type="text"
                        maxLength={80}
                        value={placeDuration}
                        onChange={(e) => setPlaceDuration(e.target.value)}
                        placeholder="Duración (ej. 30 min)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                      <input
                        type="text"
                        maxLength={120}
                        value={placeAccess}
                        onChange={(e) => setPlaceAccess(e.target.value)}
                        placeholder="Acceso (ej. Libre / Mototaxi)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                      <input
                        type="text"
                        maxLength={100}
                        value={placeDistance}
                        onChange={(e) => setPlaceDistance(e.target.value)}
                        placeholder="Distancia desde la Plaza"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                    </div>

                    <div className="rounded-lg border border-[#E2DFE7] bg-white p-2.5 dark:border-[#34313A] dark:bg-[#1F1E22]">
                      <label className="mb-1 block text-[11px] font-bold text-[#4A4752] dark:text-[#C6C2CE]">
                        Extraer GPS desde un enlace de Google Maps (opcional, sin costo)
                      </label>
                      <input
                        type="text"
                        value={placeMapsCoordsLink}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPlaceMapsCoordsLink(val);
                          const coords = extractCoordinatesFromMapsUrl(val);
                          if (coords) {
                            setPlaceLatitude(coords.latitude.toFixed(6));
                            setPlaceLongitude(coords.longitude.toFixed(6));
                          }
                        }}
                        placeholder="https://www.google.com/maps/@-6.1530,-79.7140,..."
                        className="mb-2 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={placeLatitude}
                          onChange={(e) => setPlaceLatitude(e.target.value)}
                          placeholder="Latitud (ej. -6.1530)"
                          className="min-w-[130px] flex-1 rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                        />
                        <input
                          type="text"
                          value={placeLongitude}
                          onChange={(e) => setPlaceLongitude(e.target.value)}
                          placeholder="Longitud (ej. -79.7140)"
                          className="min-w-[130px] flex-1 rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                        />
                        <button
                          type="button"
                          onClick={handleUseCurrentGpsForPlace}
                          className="flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5BD0F] bg-[#FFFDF5] px-3 text-[11px] font-bold text-[#9E7B00] hover:border-[#FF5412] dark:border-[#f3cf1f]/50 dark:bg-[#28262C] dark:text-[#f3cf1f] dark:hover:border-[#f3cf1f] cursor-pointer"
                        >
                          <LocateFixed size={13} />
                          <span>{t.adminPlaceUseMyGps}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Upload 360° Photo or Google Maps Embed + Live 360° Preview */}
                  <div className="space-y-2.5 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3.5 dark:border-[#34313A] dark:bg-[#28262C]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#161517] dark:text-[#F7F6F2]">
                        2. Vista 360° (foto propia o embed de Google Maps)
                      </span>
                      <div className="flex items-center gap-1.5">
                        {placeIsFull360 !== null && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              placeIsFull360
                                ? 'bg-[#FFF7DF] text-[#785C00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]'
                                : 'bg-white text-[#4A4752] dark:bg-[#1F1E22] dark:text-[#C6C2CE]'
                            }`}
                          >
                            {placeIsFull360 ? '360° esférica' : 'Panorámica amplia'}
                          </span>
                        )}
                        {placeImageDims && (
                          <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-bold text-[#4A4752] dark:bg-[#161517] dark:text-[#C6C2CE]">
                            {placeImageDims.width}×{placeImageDims.height}px
                          </span>
                        )}
                        {placeStorageUploaded && (
                          <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            4K–6K Nube
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPlaceSourceType('local')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                          placeSourceType === 'local'
                            ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                            : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60'
                        }`}
                      >
                        Visor 360° en la app (como Motupe)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlaceSourceType('google_maps')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                          placeSourceType === 'google_maps'
                            ? 'bg-[#f3cf1f] text-[#161517]'
                            : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60'
                        }`}
                      >
                        Enlace embebido Google Maps
                      </button>
                    </div>

                    {placeSourceType === 'google_maps' && (
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={placeGoogleMapsEmbed}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPlaceGoogleMapsEmbed(val);
                            const coords = extractCoordinatesFromMapsUrl(val);
                            if (coords) {
                              setPlaceLatitude(coords.latitude.toFixed(6));
                              setPlaceLongitude(coords.longitude.toFixed(6));
                            }
                          }}
                          placeholder='Pega aquí el <iframe src="https://www.google.com/maps/embed?pb=...">...'
                          className="w-full rounded-lg border border-[#E2DFE7] bg-white p-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={uploadingPlaceImage}
                        onClick={() => placeFileRef.current?.click()}
                        className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5BD0F] bg-white px-4 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412] hover:bg-[#FFFDF5] disabled:opacity-60 dark:border-[#f3cf1f]/50 dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f] dark:hover:bg-[#161517] cursor-pointer"
                      >
                        {uploadingPlaceImage ? (
                          <Loader2 size={15} className="animate-spin text-[#FF5412] dark:text-[#f3cf1f]" />
                        ) : (
                          <ImagePlus size={15} className="text-[#9E7B00] dark:text-[#f3cf1f]" />
                        )}
                        <span>
                          {uploadingPlaceImage
                            ? 'Subiendo foto 4K–6K...'
                            : placeSourceType === 'google_maps'
                              ? placeThumbnailDataUrl
                                ? 'Cambiar portada (opcional)'
                                : 'Subir portada (opcional)'
                              : placePanoramaDataUrl
                                ? 'Cambiar foto 360°'
                                : 'Subir foto 360° descargada'}
                        </span>
                      </button>

                      {placeThumbnailDataUrl && (
                        <img
                          src={placeThumbnailDataUrl}
                          alt="Preview"
                          className="h-10 w-16 rounded-lg border border-[#E2DFE7] object-cover dark:border-[#34313A]"
                        />
                      )}

                      {placePanoramaDataUrl && placeSourceType !== 'google_maps' && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewItem({
                              title: placeName.trim() || 'Vista previa 360°',
                              subtitle: getCityById(placeCityId).name,
                              description: placeDescLong || placeDesc || 'Vista previa del panorama 360°.',
                              imageUrl: placePanoramaDataUrl,
                              authorName: placeAuthor.trim() || undefined,
                              is360: true,
                            })
                          }
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#f3cf1f] px-3.5 text-xs font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                        >
                          <Eye size={14} className="text-[#161517]" />
                          <span>Probar 360°</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Step 3: Optional Creator Credits */}
                  <div className="rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3.5 dark:border-[#34313A] dark:bg-[#28262C]">
                    <p className="mb-2 text-xs font-extrabold text-[#161517] dark:text-[#F7F6F2]">
                      3. Créditos del creador ({placeSourceType === 'google_maps' ? 'obligatorio' : 'opcional'})
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        maxLength={100}
                        value={placeAuthor}
                        onChange={(e) => setPlaceAuthor(e.target.value)}
                        placeholder={
                          placeSourceType === 'google_maps'
                            ? 'Nombre del creador (obligatorio)'
                            : 'Nombre del creador o fotógrafo (opcional)'
                        }
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                      <input
                        type="url"
                        maxLength={300}
                        value={placeAuthorUrl}
                        onChange={(e) => setPlaceAuthorUrl(e.target.value)}
                        placeholder="Link al perfil del creador (https://...)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                    </div>
                  </div>

                  {placeFormError && (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400">{placeFormError}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <select
                      value={placeStatus}
                      onChange={(e) =>
                        setPlaceStatus(e.target.value as 'active' | 'paused')
                      }
                      className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-2 text-xs text-[#161517] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:focus:border-[#f3cf1f]"
                    >
                      <option value="active">Publicado en Explorar</option>
                      <option value="paused">Borrador / Pausado</option>
                    </select>

                    <button
                      type="submit"
                      disabled={savingPlace}
                      className="min-h-[40px] rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      {t.adminSavePlace}
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-[#6F6A7A] dark:text-[#948F9E]">
                    Todos los lugares 360° ({filteredAdminPlaces.length})
                  </h4>
                  <select
                    aria-label="Filtrar lugares por ciudad"
                    value={placeCityFilter}
                    onChange={(e) => setPlaceCityFilter(e.target.value)}
                    className="rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-2.5 py-1.5 text-xs font-semibold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2]"
                  >
                    <option value="all">Todas las ciudades ({mergedAdminPlaces.length})</option>
                    {allCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {filteredAdminPlaces.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">
                    No hay lugares registrados en esta ciudad todavía.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {filteredAdminPlaces.map(({ place, customRecord, isBuiltIn }) => {
                      const rec = customRecord ?? placeToCustomPlaceRecord(place);
                      const statusLabel = isBuiltIn
                        ? customRecord
                          ? 'Editado en la nube'
                          : 'Base Motupe'
                        : rec.status === 'active'
                          ? 'Personalizado · Publicado'
                          : `Personalizado · ${t.adminPausedLabel}`;
                      return (
                        <div key={place.id} className="py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <img
                                src={rec.thumbnailDataUrl}
                                alt={rec.name}
                                className="h-12 w-16 shrink-0 rounded-lg object-cover"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                                    {rec.name}
                                  </p>
                                  <span className="rounded-md bg-[#FFF7DF] px-1.5 py-0.5 text-[10px] font-bold text-[#785C00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]">
                                    {getCityById(rec.cityId).shortName}
                                  </span>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                      customRecord && isBuiltIn
                                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                        : 'bg-[#EFECE6] text-[#4A4752] dark:bg-[#28262C] dark:text-[#C6C2CE]'
                                    }`}
                                  >
                                    {statusLabel}
                                  </span>
                                </div>
                                <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                                  {rec.category} · {rec.distance}
                                  {rec.author &&
                                    rec.author !== 'Junior Mattos' &&
                                    rec.author !== 'Perú en 360°' && (
                                      <span className="ml-1 text-[#D63C00] dark:text-[#FF5412]">
                                        · Crédito: {rec.author}
                                      </span>
                                    )}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewItem({
                                  title: rec.name,
                                  subtitle: rec.distance,
                                  description: rec.descriptionLong,
                                  imageUrl: rec.panoramaDataUrl,
                                  authorName:
                                    rec.author &&
                                    rec.author !== 'Junior Mattos' &&
                                    rec.author !== 'Perú en 360°'
                                      ? rec.author
                                      : undefined,
                                  is360: true,
                                  latitude: rec.latitude,
                                  longitude: rec.longitude,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full bg-[#f3cf1f] px-3 py-1 text-[11px] font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                            >
                              <Eye size={11} />
                              <span>Ver 360°</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditCustomPlace(rec)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                            >
                              <Pencil size={11} />
                              <span>Editar info / foto 360°</span>
                            </button>
                            {isBuiltIn && customRecord && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteCustomPlace(customRecord.id)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#4A4752] hover:border-red-400 hover:text-red-600 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-red-500/60 dark:hover:text-red-300 cursor-pointer"
                              >
                                <RotateCcw size={11} />
                                <span>Restaurar original</span>
                              </button>
                            )}
                            {!isBuiltIn && customRecord && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleCustomPlaceStatus(customRecord)}
                                  className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                                >
                                  {customRecord.status === 'active' ? (
                                    <>
                                      <Pause size={11} />
                                      <span>{t.adminPlacePause}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Play size={11} />
                                      <span>{t.adminPlacePublish}</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteCustomPlace(customRecord.id)}
                                  aria-label={t.deleteComment}
                                  className="rounded-full p-1.5 text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-300 cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'android' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E5BD0F] bg-[#FFFDF5] p-4 shadow-xs dark:border-[#f3cf1f]/40 dark:bg-[#1F1E22]">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f3cf1f] text-[#161517]">
                    <ShieldCheck size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                      Preparación Android 17 (API 37) y Distribución APK
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                      La app web ya incluye manifiesto TWA (<code className="font-mono">twa-manifest.json</code>) con{' '}
                      <strong className="text-[#161517] dark:text-[#F7F6F2]">targetSdkVersion: 37</strong>, renderizado{' '}
                      <em>edge-to-edge</em>, orientación adaptable y soporte para gestos atrás predictivos. Cuando compiles el archivo{' '}
                      <code className="font-mono">.apk</code> firmado, pega aquí su enlace HTTPS para activar el botón{' '}
                      <strong>«Descargar APK»</strong> en todos los celulares Android.
                    </p>
                  </div>
                </div>
              </div>

              <form
                onSubmit={(e) => void handleSaveAndroidConfig(e)}
                className="space-y-3 rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                    Enlace público del APK y versión
                  </h4>
                  {isValidHttpsApkUrl(androidApkUrl) && (
                    <a
                      href={androidApkUrl.trim()}
                      download
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-[#FFF7DF] px-3 py-1 text-[11px] font-bold text-[#785C00] hover:bg-[#f3cf1f] hover:text-[#161517] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]"
                    >
                      <FileDown size={12} />
                      <span>Probar descarga</span>
                    </a>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                    URL directa de descarga del archivo .apk (GitHub Releases, Firebase Storage, etc.)
                  </label>
                  <input
                    type="url"
                    maxLength={500}
                    value={androidApkUrl}
                    onChange={(e) => {
                      setAndroidApkUrl(e.target.value);
                      setAndroidSavedOk(false);
                    }}
                    placeholder="https://github.com/JJMO123/Motupe360/releases/download/v1.3.0/peru360.apk"
                    className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      Versión APK
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={androidVersionName}
                      onChange={(e) => setAndroidVersionName(e.target.value)}
                      placeholder="1.3.0"
                      className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs font-semibold text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      Min SDK (Android 7 = 24)
                    </label>
                    <input
                      type="number"
                      min={21}
                      max={37}
                      value={androidMinSdk}
                      onChange={(e) => setAndroidMinSdk(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs font-semibold text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      Target SDK (Android 17 = 37)
                    </label>
                    <input
                      type="number"
                      min={33}
                      max={37}
                      value={androidTargetSdk}
                      onChange={(e) => setAndroidTargetSdk(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs font-semibold text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                    Huella SHA-256 de tu firma keystore (para quitar barra de navegador en el APK)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={androidSha256}
                    onChange={(e) => setAndroidSha256(e.target.value)}
                    placeholder="AA:BB:CC:DD:...:FF"
                    className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 font-mono text-[11px] text-[#161517] placeholder:text-[#6F6A7A] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      Nota visible (Español)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={androidNotesEs}
                      onChange={(e) => setAndroidNotesEs(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      Nota visible (Inglés)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={androidNotesEn}
                      onChange={(e) => setAndroidNotesEn(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                    />
                  </div>
                </div>

                {androidError && (
                  <p className="text-xs font-semibold text-red-600 dark:text-red-400">{androidError}</p>
                )}
                {androidSavedOk && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 size={14} />
                    <span>Configuración Android / APK guardada en la nube.</span>
                  </p>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingAndroid}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                  >
                    {savingAndroid && <Loader2 size={14} className="animate-spin" />}
                    <span>Guardar configuración APK</span>
                  </button>
                </div>
              </form>

              {/* Build APK instructions + assetlinks.json generator */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                      1. Compilar APK Android 17 (GitHub Actions automático)
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        const cmd =
                          'npx @bubblewrap/cli update && npx @bubblewrap/cli build';
                        void navigator.clipboard.writeText(cmd).then(() => {
                          setCopiedBubblewrapCmd(true);
                          window.setTimeout(() => setCopiedBubblewrapCmd(false), 2000);
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#EFECE6] px-2.5 py-1 text-[10px] font-bold text-[#161517] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                    >
                      {copiedBubblewrapCmd ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedBubblewrapCmd ? 'Copiado' : 'Copiar comando'}</span>
                    </button>
                  </div>
                  <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                    <li>
                      <strong>En GitHub Actions (1 clic):</strong> abre tu repositorio en GitHub →{' '}
                      <strong>Actions</strong> → <strong>Compilar APK Android 17</strong> →{' '}
                      <strong>Run workflow</strong>. Compilará <code className="font-mono">peru360.apk</code>, extraerá su huella SHA-256 real y actualizará <code className="font-mono">assetlinks.json</code> automáticamente.
                    </li>
                    <li>
                      <strong>Alternativa rápida:</strong> también puedes usar{' '}
                      <span className="font-mono text-[#D92D4C] dark:text-[#f3cf1f]">pwabuilder.com</span> o{' '}
                      <code className="rounded bg-[#F7F6F2] px-1.5 py-0.5 font-mono text-[11px] dark:bg-[#161517]">
                        npx @bubblewrap/cli update && npx @bubblewrap/cli build
                      </code>.
                    </li>
                    <li>
                      Pega el enlace del Release y la huella SHA-256 arriba: <code className="font-mono">/.well-known/assetlinks.json</code> la servirá automáticamente en vivo.
                    </li>
                  </ol>
                </div>

                <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                      2. Contenido para public/.well-known/assetlinks.json
                    </h4>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard
                          .writeText(buildAssetLinksJson(androidSha256))
                          .then(() => {
                            setCopiedAssetLinks(true);
                            window.setTimeout(() => setCopiedAssetLinks(false), 2000);
                          });
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#EFECE6] px-2.5 py-1 text-[10px] font-bold text-[#161517] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                    >
                      {copiedAssetLinks ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedAssetLinks ? 'Copiado' : 'Copiar JSON'}</span>
                    </button>
                  </div>
                  <pre className="mt-2.5 max-h-40 overflow-auto rounded-lg bg-[#F7F6F2] p-2.5 font-mono text-[10px] leading-relaxed text-[#161517] dark:bg-[#161517] dark:text-[#C6C2CE]">
                    {buildAssetLinksJson(androidSha256)}
                  </pre>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'music' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] p-3.5 text-xs text-[#785C00] dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
                <div className="flex items-center gap-2">
                  <Music size={16} className="shrink-0" />
                  <span>
                    Sube tus canciones creadas con IA sobre Motupe o el Perú para que suenen en el reproductor flotante mientras los usuarios recorren la app.
                  </span>
                </div>
                {!showMusicForm && (
                  <button
                    type="button"
                    onClick={() => {
                      resetMusicForm();
                      setShowMusicForm(true);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Agregar canción IA</span>
                  </button>
                )}
              </div>

              <input
                ref={musicAudioFileRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac"
                onChange={(e) => void handleMusicAudioFilePicked(e)}
                className="hidden"
              />
              <input
                ref={musicCoverFileRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleMusicCoverFilePicked(e)}
                className="hidden"
              />

              {showMusicForm && (
                <form
                  onSubmit={(e) => void handleSaveMusicTrack(e)}
                  className="space-y-3 rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#ECE8F0] pb-2.5 dark:border-[#2A2830]">
                    <h3 className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                      {editingMusicId ? 'Editar canción IA' : 'Nueva canción IA'}
                    </h3>
                    <button
                      type="button"
                      onClick={resetMusicForm}
                      className="text-xs font-semibold text-[#6F6A7A] hover:text-[#161517] dark:text-[#948F9E] dark:hover:text-[#F7F6F2] cursor-pointer"
                    >
                      {t.adminCancelEdit}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        Título de la canción *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={100}
                        value={musicTitle}
                        onChange={(e) => setMusicTitle(e.target.value)}
                        placeholder="Ej. Cumbia de la Cruz de Motupe"
                        className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        Autor / Intérprete
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={musicArtist}
                        onChange={(e) => setMusicArtist(e.target.value)}
                        placeholder="Junior Mattos · IA"
                        className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        {t.adminCityLabel}
                      </label>
                      <select
                        value={musicCityId}
                        onChange={(e) => setMusicCityId(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                      >
                        <option value="all">Todo el Perú (Global)</option>
                        {allCities.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.department})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        Orden en lista (0–500)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={musicSortOrder}
                        onChange={(e) => setMusicSortOrder(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs tabular-nums text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        Estado
                      </label>
                      <select
                        value={musicStatus}
                        onChange={(e) =>
                          setMusicStatus(e.target.value === 'paused' ? 'paused' : 'active')
                        }
                        className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                      >
                        <option value="active">Publicada (Visible)</option>
                        <option value="paused">Pausada (Oculta)</option>
                      </select>
                    </div>
                  </div>

                  {/* Audio File Upload OR Direct HTTPS URL */}
                  <div className="rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3 dark:border-[#34313A] dark:bg-[#161517]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                        Archivo de audio (.mp3, .m4a, .wav, .ogg) *
                      </span>
                      <button
                        type="button"
                        disabled={musicUploadPct !== null}
                        onClick={() => musicAudioFileRef.current?.click()}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#161517] px-3.5 text-xs font-bold text-[#f3cf1f] transition-opacity hover:opacity-90 disabled:opacity-60 dark:bg-[#f3cf1f] dark:text-[#161517] cursor-pointer"
                      >
                        {musicUploadPct !== null ? (
                          <>
                            <Loader2 size={13} className="animate-spin" />
                            <span>Subiendo {musicUploadPct}%</span>
                          </>
                        ) : (
                          <>
                            <Upload size={13} />
                            <span>Subir archivo de audio</span>
                          </>
                        )}
                      </button>
                    </div>

                    {musicUploadPct !== null && (
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E2DFE7] dark:bg-[#28262C]">
                        <div
                          className="h-full bg-gradient-to-r from-[#FF5412] via-[#F42B6E] to-[#f3cf1f] transition-all"
                          style={{ width: `${musicUploadPct}%` }}
                        />
                      </div>
                    )}

                    {musicFallbackNotice && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200">
                        <span>{musicFallbackNotice}</span>
                        {pendingMusicFile && (
                          <button
                            type="button"
                            onClick={clearPendingMusicAudio}
                            className="text-[11px] font-bold underline hover:opacity-80 cursor-pointer"
                          >
                            Quitar archivo
                          </button>
                        )}
                      </div>
                    )}

                    <div className="mt-2.5">
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        O pega un enlace directo HTTPS (Firebase Storage, Suno, Dropbox...)
                      </label>
                      <input
                        type="text"
                        maxLength={1000}
                        value={isFirestoreAudioUrl(musicAudioUrl) ? '' : musicAudioUrl}
                        onChange={(e) => {
                          if (pendingMusicFile) {
                            clearPendingMusicAudio();
                          }
                          setMusicAudioUrl(e.target.value);
                        }}
                        placeholder={
                          pendingMusicFile
                            ? `Archivo local listo: ${pendingMusicFile.name}`
                            : isFirestoreAudioUrl(musicAudioUrl)
                              ? 'Audio guardado en Firestore (pega una URL si deseas reemplazarlo)'
                              : 'https://... (si usas Dropbox, se convierte automáticamente a ?raw=1)'
                        }
                        className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 font-mono text-[11px] text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
                      />
                    </div>

                    {(pendingMusicPreviewUrl ||
                      resolvedMusicPreviewUrl ||
                      (isValidMusicAudioUrl(musicAudioUrl) &&
                        !isFirestoreAudioUrl(musicAudioUrl))) && (
                      <div className="mt-2.5 space-y-1">
                        <audio
                          controls
                          preload="metadata"
                          src={
                            pendingMusicPreviewUrl ||
                            resolvedMusicPreviewUrl ||
                            normalizeAudioUrl(musicAudioUrl)
                          }
                          onLoadedMetadata={(ev) => {
                            const dur = ev.currentTarget.duration;
                            if (Number.isFinite(dur) && dur > 0) {
                              setMusicDurationSec(Math.min(3600, Math.round(dur)));
                            }
                          }}
                          className="h-9 w-full"
                        />
                        {musicDurationSec > 0 && (
                          <p className="text-[11px] font-medium tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                            Duración detectada: {formatDurationLabel(musicDurationSec)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Optional Cover Image & Lyrics */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        Portada (opcional)
                      </label>
                      <div className="mt-1 flex items-center gap-2.5">
                        {musicCoverUrl ? (
                          <img
                            src={musicCoverUrl}
                            alt={musicTitle || 'Portada'}
                            className="h-14 w-14 shrink-0 rounded-xl border border-[#E2DFE7] object-cover dark:border-[#34313A]"
                          />
                        ) : (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-[#C6C2CE] bg-[#F7F6F2] text-[#6F6A7A] dark:border-[#34313A] dark:bg-[#161517]">
                            <Music size={18} />
                          </div>
                        )}
                        <div className="flex flex-col gap-1">
                          <button
                            type="button"
                            disabled={uploadingMusicCover}
                            onClick={() => musicCoverFileRef.current?.click()}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E2DFE7] bg-[#EFECE6] px-3 text-[11px] font-bold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                          >
                            <ImagePlus size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                            <span>{uploadingMusicCover ? 'Subiendo...' : 'Subir portada'}</span>
                          </button>
                          {musicCoverUrl && (
                            <button
                              type="button"
                              onClick={() => setMusicCoverUrl('')}
                              className="text-left text-[10px] font-semibold text-red-600 hover:underline dark:text-red-400 cursor-pointer"
                            >
                              Quitar portada
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-7">
                      <label className="block text-[11px] font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                        Letra de la canción (opcional)
                      </label>
                      <textarea
                        rows={3}
                        maxLength={2000}
                        value={musicLyrics}
                        onChange={(e) => setMusicLyrics(e.target.value)}
                        placeholder="Pega aquí la letra de tu canción IA para que los usuarios la lean..."
                        className="mt-1 w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs text-[#161517] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2]"
                      />
                    </div>
                  </div>

                  {musicFormError && (
                    <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-500/40 dark:bg-red-950/60 dark:text-red-300">
                      {musicFormError}
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={resetMusicForm}
                      className="min-h-[40px] rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-bold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                    >
                      {t.adminCancelEdit}
                    </button>
                    <button
                      type="submit"
                      disabled={savingMusic || musicUploadPct !== null}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      {savingMusic && <Loader2 size={14} className="animate-spin" />}
                      <span>{editingMusicId ? 'Guardar cambios' : 'Publicar canción'}</span>
                    </button>
                  </div>
                </form>
              )}

              {musicFormError && !showMusicForm && (
                <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-500/40 dark:bg-red-950/60 dark:text-red-300">
                  {musicFormError}
                </p>
              )}

              {/* Tracks List */}
              <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
                <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                  Canciones registradas ({musicTracks.length})
                </h3>

                {musicTracks.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">
                    Aún no has subido canciones IA. Pulsa «Agregar canción IA» para publicar la primera.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {musicTracks.map((track) => {
                      const isThisPlaying = currentTrack?.id === track.id && isPlaying;
                      const cityName =
                        track.cityId === 'all'
                          ? 'Todo el Perú'
                          : allCities.find((c) => c.id === track.cityId)?.shortName ||
                            getCityById(track.cityId).shortName;
                      return (
                        <div
                          key={track.id}
                          className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {track.coverUrl ? (
                              <img
                                src={track.coverUrl}
                                alt={track.title}
                                className="h-12 w-12 shrink-0 rounded-xl border border-[#E2DFE7] object-cover dark:border-[#34313A]"
                              />
                            ) : (
                              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5412] via-[#F42B6E] to-[#f3cf1f] text-white">
                                <Music size={18} />
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                                  {track.title}
                                </p>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    track.status === 'active'
                                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  }`}
                                >
                                  {track.status === 'active' ? 'Publicada' : 'Pausada'}
                                </span>
                              </div>
                              <p className="truncate text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                                {track.artist} · {cityName}
                                {track.durationSec > 0 ? ` · ${formatDurationLabel(track.durationSec)}` : ''} · #{track.sortOrder}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            {track.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (currentTrack?.id === track.id) {
                                    togglePlay();
                                  } else {
                                    playTrack(track.id);
                                  }
                                }}
                                aria-label={isThisPlaying ? t.musicPauseBtn : t.musicPlayBtn}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 text-[11px] font-bold text-white cursor-pointer"
                              >
                                {isThisPlaying ? <Pause size={12} /> : <Play size={12} />}
                                <span>{isThisPlaying ? t.musicPauseBtn : t.musicPlayBtn}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditMusicTrack(track)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 text-[11px] font-bold text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                            >
                              <Pencil size={12} />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleMusicStatus(track)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 text-[11px] font-bold text-[#161517] hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                            >
                              {track.status === 'active' ? <Pause size={12} /> : <Play size={12} />}
                              <span>{track.status === 'active' ? 'Pausar' : 'Publicar'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMusicTrack(track.id)}
                              aria-label="Eliminar canción"
                              className="flex h-9 w-9 items-center justify-center rounded-full border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/40 dark:bg-red-950/60 dark:text-red-300 cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
              <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.analyticsIdentifiedVisitors}
              </h3>
              {users.length === 0 ? (
                <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.analyticsNoUsers}</p>
              ) : (
                <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                  {users.map((u) => {
                    const lastPlace = u.lastPlaceId
                      ? mergedAdminPlaces.find((entry) => entry.place.id === u.lastPlaceId)?.place
                      : undefined;
                    return (
                      <div key={u.uid} className="flex items-center gap-3 py-3">
                        {u.photoURL ? (
                          <img
                            src={u.photoURL}
                            alt={u.displayName}
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFF7DF] font-bold text-[#9E7B00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]">
                            {u.displayName.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                            {u.displayName}
                          </p>
                          <p className="truncate text-xs text-[#4A4752] dark:text-[#C6C2CE]">{u.email}</p>
                          <p className="mt-0.5 text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                            {u.visitCount} {t.analyticsSessions} ·{' '}
                            {u.deviceType === 'mobile' ? 'Móvil' : 'PC'}
                            {lastPlace ? ` · ${getPlaceText(lastPlace, lang).name}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                          {formatDateTime(u.lastSeenAtMs, lang)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'comments' && (
            <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
              <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.analyticsAllComments}
              </h3>
              {comments.length === 0 ? (
                <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.noCommentsYet}</p>
              ) : (
                <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                  {comments.map((c) => {
                    const authorEmail = usersByUid.get(c.authorUid)?.email;
                    return (
                      <div key={c.id} className="py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                              {c.authorName}
                              {authorEmail && (
                                <span className="ml-1.5 font-normal text-[#9E7B00] dark:text-[#f3cf1f]">
                                  ({authorEmail})
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                              {c.placeName} · {formatDateTime(c.createdAtMs, lang)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteComment(c.id)}
                            aria-label={t.deleteComment}
                            className="rounded-full p-1.5 text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                          {c.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="rounded-xl border border-[#E2DFE7] bg-white p-4 shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
              <h3 className="mb-3 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.analyticsTabReports}
              </h3>
              {reports.length === 0 ? (
                <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.analyticsNoReports}</p>
              ) : (
                <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                  {reports.map((r) => (
                    <div key={r.id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                          {r.reason}
                        </span>
                        <span className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                          {formatDateTime(r.createdAtMs, lang)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {r.commentAuthorName} ·{' '}
                        <span className="font-normal text-[#6F6A7A] dark:text-[#948F9E]">{r.placeName}</span>
                      </p>
                      <p className="mt-1 rounded-lg bg-[#EFECE6] p-2 text-xs text-[#4A4752] dark:bg-[#28262C] dark:text-[#C6C2CE]">
                        {r.commentText}
                      </p>
                      <p className="mt-1 text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                        Reportado por: {r.reporterName}
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDeleteReportedComment(r)}
                          className="rounded-full bg-red-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-red-700 cursor-pointer"
                        >
                          {t.deleteCommentAndReport}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDismissReport(r.id)}
                          className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                        >
                          {t.dismissReport}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <PanoramaModal
        item={previewItem}
        onClose={() => setPreviewItem(null)}
        lang={lang}
      />

      {bizReportTarget && (() => {
        const engagement = stats.businessEngagement.get(bizReportTarget.id) ?? {
          views: 0,
          waClicks: 0,
          dirClicks: 0,
          shares: 0,
        };
        const totalActions = engagement.waClicks + engagement.dirClicks + engagement.shares;
        const ctr = engagement.views > 0 ? ((totalActions / engagement.views) * 100).toFixed(1) : '0.0';
        const daysLeft = Math.ceil((bizReportTarget.membershipExpiresAtMs - Date.now()) / (24 * 60 * 60 * 1000));
        const shareUrl = getBusinessShareUrl(bizReportTarget.id);
        const reportText = [
          `📊 Reporte Perú en 360° — ${bizReportTarget.name}`,
          `📍 Ciudad: ${getCityById(bizReportTarget.cityId).name}`,
          `👁️ Vistas de ficha/360°: ${engagement.views}`,
          `💬 Clics en WhatsApp: ${engagement.waClicks}`,
          `🗺️ Clics en Cómo llegar: ${engagement.dirClicks}`,
          `🔗 Veces compartido/QR: ${engagement.shares} (Interacción total: ${ctr}%)`,
          `⏳ Membresía: ${daysLeft <= 0 ? 'Vencida' : `${daysLeft} días restantes`}`,
          `🌐 Ver ficha: ${shareUrl}`,
        ].join('\n');
        const cleanWa = bizReportTarget.whatsapp.replace(/[^0-9]/g, '');
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-[#161517]/75 p-4 backdrop-blur-sm"
            onClick={() => setBizReportTarget(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-[#E2DFE7] bg-white p-5 text-[#161517] shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <FileBarChart2 size={18} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  <span>Reporte mensual · {bizReportTarget.name}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setBizReportTarget(null)}
                  className="rounded-full p-1 text-[#6F6A7A] hover:bg-[#EFECE6] dark:text-[#948F9E] dark:hover:bg-[#28262C] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                <div className="rounded-xl bg-[#F7F6F2] p-2.5 dark:bg-[#28262C]">
                  <div className="text-lg font-extrabold tabular-nums">{engagement.views}</div>
                  <div className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">Vistas</div>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-2.5 dark:bg-[#28262C]">
                  <div className="text-lg font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {engagement.waClicks}
                  </div>
                  <div className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">WhatsApp</div>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-2.5 dark:bg-[#28262C]">
                  <div className="text-lg font-extrabold tabular-nums text-[#FF5412] dark:text-[#f3cf1f]">
                    {engagement.dirClicks}
                  </div>
                  <div className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">Cómo llegar</div>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-2.5 dark:bg-[#28262C]">
                  <div className="text-lg font-extrabold tabular-nums text-[#D92D4C] dark:text-[#FF7A4D]">
                    {engagement.shares}
                  </div>
                  <div className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">Compartidos</div>
                </div>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-[#F7F6F2] p-3 text-xs leading-relaxed text-[#4A4752] dark:bg-[#161517] dark:text-[#C6C2CE]">
                {reportText}
              </pre>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(reportText).then(() => setCopiedBizReport(true));
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] py-2.5 text-xs font-bold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                >
                  <Copy size={14} />
                  <span>{copiedBizReport ? '¡Copiado!' : 'Copiar reporte'}</span>
                </button>
                {cleanWa && (
                  <a
                    href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(reportText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <span>Enviar por WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {bizQrTarget && (
        <QRCodeModal
          isOpen
          onClose={() => setBizQrTarget(null)}
          url={getBusinessShareUrl(bizQrTarget.id)}
          label={bizQrTarget.name}
          subtitle={`${getCityById(bizQrTarget.cityId).name} · ${bizQrTarget.address}`}
          lang={lang}
        />
      )}
    </div>
  );
};
