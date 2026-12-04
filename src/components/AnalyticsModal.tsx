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
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  ExternalLink,
  Eye,
  FileBarChart2,
  Flag,
  Globe2,
  ImagePlus,
  Loader2,
  LocateFixed,
  Monitor,
  Pause,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  CityEvent,
  CityPreviewSpot,
  createCustomCity,
  CustomCityRecord,
  DEFAULT_CITY_ID,
  deleteCustomCity,
  getCityById,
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
  PlaceCategory,
  places,
} from '../data/places';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import {
  BusinessCategory,
  BusinessPlanTier,
  BusinessRecord,
  mapBusinessDoc,
} from '../utils/businesses';
import { CommunityCategory, CommunityPhotoRecord } from '../screens/CommunityScreen';
import { invalidatePlaceSummaryCache } from '../utils/cloudSync';
import { CustomPlaceRecord, mapCustomPlaceDoc } from '../utils/customPlaces';
import {
  uploadHighResPhotoWithFallback,
  uploadPanorama4KWithFallback,
} from '../utils/mediaStorage';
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
  const { user, isAdmin } = useAuth();
  const allCities = useAllCities();
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'places' | 'cities' | 'community' | 'businesses' | 'users' | 'comments' | 'reports'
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
  const [analyzingPlace, setAnalyzingPlace] = useState(false);
  const [placeAiMessage, setPlaceAiMessage] = useState<string | null>(null);
  const [placeAiGroundingLinks, setPlaceAiGroundingLinks] = useState<
    Array<{ title: string; uri: string }>
  >([]);
  const [showPlaceDetails, setShowPlaceDetails] = useState(false);
  const [placeFormError, setPlaceFormError] = useState<string | null>(null);
  const [savingPlace, setSavingPlace] = useState(false);
  const placeFileRef = useRef<HTMLInputElement | null>(null);

  // Business form & report/QR state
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
  const [bizFormError, setBizFormError] = useState<string | null>(null);
  const [savingBiz, setSavingBiz] = useState(false);
  const bizFileRef = useRef<HTMLInputElement | null>(null);
  const [bizReportTarget, setBizReportTarget] = useState<BusinessRecord | null>(null);
  const [copiedBizReport, setCopiedBizReport] = useState(false);
  const [bizQrTarget, setBizQrTarget] = useState<BusinessRecord | null>(null);

  // Dynamic Cities CMS form state
  const [showCityForm, setShowCityForm] = useState(false);
  const [editingCitySlug, setEditingCitySlug] = useState<string | null>(null);
  const [citySlug, setCitySlug] = useState('');
  const [cityName, setCityName] = useState('');
  const [cityDepartment, setCityDepartment] = useState('');
  const [cityLat, setCityLat] = useState('-12.0464');
  const [cityLng, setCityLng] = useState('-77.0428');
  const [cityRadiusKm, setCityRadiusKm] = useState('15');
  const [cityZoom, setCityZoom] = useState('13');
  const [cityHeroImage, setCityHeroImage] = useState('');
  const [cityTaglineEs, setCityTaglineEs] = useState('');
  const [cityTaglineEn, setCityTaglineEn] = useState('');
  const [cityHeroSubtitleEs, setCityHeroSubtitleEs] = useState('');
  const [cityDistanceEs, setCityDistanceEs] = useState('');
  const [cityIntroEs, setCityIntroEs] = useState('');
  const [cityTransitEs, setCityTransitEs] = useState('');
  const [cityFestivitiesEs, setCityFestivitiesEs] = useState('');
  const [cityClimateEs, setCityClimateEs] = useState('');
  const [cityFoodEs, setCityFoodEs] = useState('');
  const [cityEvents, setCityEvents] = useState<CityEvent[]>([]);
  const [cityPreviewSpots, setCityPreviewSpots] = useState<CityPreviewSpot[]>([]);
  const [cityStatus, setCityStatus] = useState<'active' | 'paused'>('active');
  const [uploadingCityHero, setUploadingCityHero] = useState(false);
  const [cityFormError, setCityFormError] = useState<string | null>(null);
  const [savingCity, setSavingCity] = useState(false);
  const cityHeroFileRef = useRef<HTMLInputElement | null>(null);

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
      ] = await Promise.all([
        getDocs(query(collection(db, 'users'), orderBy('lastSeenAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'visits'), orderBy('createdAt', 'desc'), limit(500))),
        getDocs(query(collection(db, 'comments'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'comment_reports'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'community_photos'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'businesses'), orderBy('createdAt', 'desc'), limit(200))),
        getDocs(query(collection(db, 'custom_places'), orderBy('createdAt', 'desc'), limit(100))),
        getDocs(query(collection(db, 'business_inquiries'), orderBy('createdAt', 'desc'), limit(100))),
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

  const stats = useMemo(() => {
    const uniqueVisitors = new Set(visits.map((v) => v.visitorId)).size;
    const mobileCount = visits.filter((v) => v.deviceType === 'mobile').length;
    const desktopCount = visits.length - mobileCount;

    const placeCounts = new Map<string, number>();
    const businessEngagement = new Map<string, { views: number; waClicks: number }>();
    for (const v of visits) {
      if (v.placeId.startsWith('biz_view_')) {
        const bizId = v.placeId.slice('biz_view_'.length);
        const cur = businessEngagement.get(bizId) ?? { views: 0, waClicks: 0 };
        cur.views += 1;
        businessEngagement.set(bizId, cur);
      } else if (v.placeId.startsWith('biz_wa_')) {
        const bizId = v.placeId.slice('biz_wa_'.length);
        const cur = businessEngagement.get(bizId) ?? { views: 0, waClicks: 0 };
        cur.waClicks += 1;
        businessEngagement.set(bizId, cur);
      } else if (v.placeId) {
        placeCounts.set(v.placeId, (placeCounts.get(v.placeId) ?? 0) + 1);
      }
    }

    const topPlaces = Array.from(placeCounts.entries())
      .map(([placeId, count]) => {
        const matched = places.find((p) => p.id === placeId);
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
  }, [visits, lang]);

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
      setEditCommImageDataUrl(uploaded.url);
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
    setBizFormError(null);
    setShowBizForm(true);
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
      setBizImageDataUrl(uploaded.url);
      setBizIs360(uploaded.is360);
      setBizFormError(null);
    } catch {
      setBizFormError(t.communityErrorPhoto);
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
    setAnalyzingPlace(false);
    setPlaceAiMessage(null);
    setPlaceAiGroundingLinks([]);
    setShowPlaceDetails(false);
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
    setPlaceAiMessage(
      `Foto de comunidad "${item.title}" lista para promover. Toca "Autocompletar con IA" si deseas ampliar la historia o pulsa Guardar.`
    );
    setShowPlaceDetails(true);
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
    setPlaceAiMessage(null);
    setPlaceAiGroundingLinks([]);
    setShowPlaceDetails(true);
    setPlaceFormError(null);
    setShowPlaceForm(true);
  };

  const handleAnalyzePlaceWithAi = async () => {
    const targetUrl = (
      placeSourceType === 'google_maps'
        ? placeGoogleMapsEmbed || placeMapsCoordsLink
        : placeMapsCoordsLink || placeGoogleMapsEmbed
    ).trim();

    if (!targetUrl && !placeThumbnailDataUrl) {
      setPlaceFormError(
        'Pega el enlace de Google Maps o sube la foto 360° para que la IA identifique el lugar.'
      );
      return;
    }

    if (!user) {
      setPlaceFormError('Debes tener tu sesión de administrador activa para usar la IA.');
      return;
    }

    setAnalyzingPlace(true);
    setPlaceFormError(null);
    setPlaceAiMessage(null);

    try {
      const idToken = await user.getIdToken();
      const response = await fetch('/api/analyze-place', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          mapsUrl: targetUrl || undefined,
          imageDataUrl:
            placeThumbnailDataUrl && placeThumbnailDataUrl.startsWith('data:image/')
              ? placeThumbnailDataUrl
              : undefined,
          availableCities: allCities.map((c) => ({
            id: c.id,
            name: c.name,
            department: c.department,
          })),
        }),
      });

      const rawResponseText = await response.text().catch(() => '');
      let data: {
        error?: string;
        expandedUrl?: string;
        groundingLinks?: Array<{ title: string; uri: string }>;
        place?: {
          cityId?: string;
          name?: string;
          nameEn?: string;
          category?: PlaceCategory;
          description?: string;
          descriptionEn?: string;
          descriptionLong?: string;
          descriptionLongEn?: string;
          bestTime?: string;
          duration?: string;
          access?: string;
          distance?: string;
          latitude?: number;
          longitude?: number;
          author?: string;
        };
      } = {};
      if (rawResponseText) {
        try {
          data = JSON.parse(rawResponseText) as typeof data;
        } catch {
          data = {};
        }
      }

      if (!response.ok || !data.place) {
        setPlaceFormError(
          data.error ||
            (response.status >= 500
              ? `Error ${response.status} en el servidor de IA. Verifica que Vercel esté redesplegado con GEMINI_API_KEY activa.`
              : 'No se pudo analizar ese enlace con IA. Puedes subir la foto 360° primero y volver a tocar "Autocompletar con IA", o intentar con otro enlace.')
        );
        return;
      }

      const aiPlace = data.place;
      if (aiPlace.cityId) setPlaceCityId(aiPlace.cityId);
      if (aiPlace.name) setPlaceName(aiPlace.name);
      if (aiPlace.nameEn) setPlaceNameEn(aiPlace.nameEn);
      if (aiPlace.category) setPlaceCategory(aiPlace.category);
      if (aiPlace.description) setPlaceDesc(aiPlace.description);
      if (aiPlace.descriptionEn) setPlaceDescEn(aiPlace.descriptionEn);
      if (aiPlace.descriptionLong) setPlaceDescLong(aiPlace.descriptionLong);
      if (aiPlace.descriptionLongEn) setPlaceDescLongEn(aiPlace.descriptionLongEn);
      if (aiPlace.bestTime) setPlaceBestTime(aiPlace.bestTime);
      if (aiPlace.duration) setPlaceDuration(aiPlace.duration);
      if (aiPlace.access) setPlaceAccess(aiPlace.access);
      if (aiPlace.distance) setPlaceDistance(aiPlace.distance);
      if (typeof aiPlace.latitude === 'number') setPlaceLatitude(aiPlace.latitude.toFixed(6));
      if (typeof aiPlace.longitude === 'number') setPlaceLongitude(aiPlace.longitude.toFixed(6));
      if (aiPlace.author && !placeAuthor.trim()) setPlaceAuthor(aiPlace.author);

      setPlaceAiGroundingLinks(Array.isArray(data.groundingLinks) ? data.groundingLinks : []);
      setPlaceAiMessage(
        placePanoramaDataUrl
          ? `IA completó los datos de "${aiPlace.name || 'lugar'}" (${getCityById(aiPlace.cityId).shortName}). Ya puedes revisar y guardar.`
          : `IA completó los datos de "${aiPlace.name || 'lugar'}" (${getCityById(aiPlace.cityId).shortName}). Solo sube la foto 360° y guarda.`
      );
    } catch {
      setPlaceFormError('Error de red al conectar con el servicio de análisis IA.');
    } finally {
      setAnalyzingPlace(false);
    }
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
      setPlaceStorageUploaded(uploaded.storageUploaded);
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
      setShowPlaceDetails(true);
      setPlaceFormError(
        'Ingresa el nombre del lugar o usa "Autocompletar con IA" con el enlace de Google Maps.'
      );
      return;
    }
    if (cleanDesc.length < 6) {
      setShowPlaceDetails(true);
      setPlaceFormError(
        'Ingresa una descripción breve o usa "Autocompletar con IA" para generarla automáticamente.'
      );
      return;
    }
    if (cleanDescLong.length < 10) {
      setShowPlaceDetails(true);
      setPlaceFormError('La descripción detallada debe tener al menos 10 caracteres.');
      return;
    }
    const parsedEmbedSrc =
      placeSourceType === 'google_maps'
        ? extractGoogleMapsEmbedSrc(placeGoogleMapsEmbed)
        : null;

    if (placeSourceType === 'google_maps') {
      if (!parsedEmbedSrc || parsedEmbedSrc.length > 700) {
        setShowPlaceDetails(true);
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
      setShowPlaceDetails(true);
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
      if (editingPlaceId) {
        await updateDoc(doc(db, 'custom_places', editingPlaceId), payload);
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
    setCityDepartment('');
    setCityLat('-12.0464');
    setCityLng('-77.0428');
    setCityRadiusKm('15');
    setCityZoom('13');
    setCityHeroImage('');
    setCityTaglineEs('');
    setCityTaglineEn('');
    setCityHeroSubtitleEs('');
    setCityDistanceEs('');
    setCityIntroEs('');
    setCityTransitEs('');
    setCityFestivitiesEs('');
    setCityClimateEs('');
    setCityFoodEs('');
    setCityEvents([]);
    setCityPreviewSpots([]);
    setCityStatus('active');
    setCityFormError(null);
  };

  const startEditCityRecord = (city: CustomCityRecord) => {
    setEditingCitySlug(city.slug);
    setCitySlug(city.slug);
    setCityName(city.name);
    setCityDepartment(city.department);
    setCityLat(String(city.center.latitude));
    setCityLng(String(city.center.longitude));
    setCityRadiusKm(String(city.radiusKm));
    setCityZoom(String(city.defaultZoom));
    setCityHeroImage(city.heroImage);
    setCityTaglineEs(city.taglineEs);
    setCityTaglineEn(city.taglineEn);
    setCityHeroSubtitleEs(city.heroSubtitleEs);
    setCityDistanceEs(city.statDistanceEs || '');
    setCityIntroEs(city.introEs);
    setCityTransitEs(city.transitEs);
    setCityFestivitiesEs(city.festivitiesEs);
    setCityClimateEs(city.climateEs);
    setCityFoodEs(city.foodEs);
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
      setCityHeroImage(uploaded.url);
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
      setCityFormError('Completa el lema corto y una descripción introductoria.');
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

    setSavingCity(true);
    setCityFormError(null);
    try {
      const payload = {
        slug: derivedSlug,
        name: nameTrim,
        shortName: nameTrim,
        department: deptTrim,
        country: 'Perú',
        regionLabel: `${deptTrim} · Perú`,
        latitude: latNum,
        longitude: lngNum,
        radiusKm: Number(cityRadiusKm) || 15,
        defaultZoom: Number(cityZoom) || 13,
        heroImage: cityHeroImage.trim(),
        taglineEs: cityTaglineEs.trim(),
        taglineEn: cityTaglineEn.trim() || cityTaglineEs.trim(),
        heroSubtitleEs: cityHeroSubtitleEs.trim() || cityTaglineEs.trim(),
        heroSubtitleEn: cityTaglineEn.trim() || cityHeroSubtitleEs.trim() || cityTaglineEs.trim(),
        introEs: cityIntroEs.trim(),
        introEn: cityIntroEs.trim(),
        statDistanceEs: cityDistanceEs.trim() || `${deptTrim}, Perú`,
        statDistanceEn: cityDistanceEs.trim() || `${deptTrim}, Peru`,
        transitEs: cityTransitEs.trim() || `Acceso por vía terrestre o aérea hacia ${nameTrim}, ${deptTrim}.`,
        transitEn: cityTransitEs.trim() || `Accessible by road or regional transit to ${nameTrim}, ${deptTrim}.`,
        festivitiesEs: cityFestivitiesEs.trim() || `Celebraciones patronales, ferias artesanales y cultura viva de ${nameTrim}.`,
        festivitiesEn: cityFestivitiesEs.trim() || `Patron festivities, craft fairs, and living heritage of ${nameTrim}.`,
        climateEs: cityClimateEs.trim() || 'Verifica el clima estacional y lleva protección solar e hidratación.',
        climateEn: cityClimateEs.trim() || 'Check seasonal weather and bring sun protection and water.',
        foodEs: cityFoodEs.trim() || `Platos típicos y especialidades tradicionales de ${nameTrim}.`,
        foodEn: cityFoodEs.trim() || `Regional specialties and local cuisine of ${nameTrim}.`,
        events: cityEvents,
        previewSpots: cityPreviewSpots,
        status: cityStatus,
      };
      if (editingCitySlug) {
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
              {t.analyticsTabPlaces} ({customPlaces.length})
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
              {lang === 'en' ? 'Cities' : 'Ciudades'} ({customCities.length})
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
                        ? places.find((p) => p.id === v.placeId)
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
                  Ciudades personalizadas en la nube ({customCities.length})
                </h4>
                {customCities.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">
                    Aún no agregaste ciudades adicionales. Las {PERU_CITIES.length} ciudades base siguen activas.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {customCities.map((c) => (
                      <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={c.heroImage}
                            alt={c.name}
                            className="h-10 w-14 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                              {c.name} · <span className="font-normal text-[#6F6A7A] dark:text-[#948F9E]">{c.department}</span>
                            </p>
                            <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                              /{c.slug} · {c.status === 'active' ? 'Activa' : 'Pausada'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditCityRecord(c)}
                            className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-bold text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => void setCustomCityStatus(c.id, c.status === 'active' ? 'paused' : 'active')}
                            className="rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-2.5 py-1 text-[11px] font-bold text-[#4A4752] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] cursor-pointer"
                          >
                            {c.status === 'active' ? 'Pausar' : 'Activar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteCustomCity(c.id)}
                            aria-label="Eliminar ciudad"
                            className="rounded-full p-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50 cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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
                                <p className="mt-0.5 text-[11px] font-medium text-[#6F6A7A] dark:text-[#948F9E]">
                                  {engagement.views} vistas · {engagement.waClicks} clics WhatsApp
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

                  {/* Step 1: AI Auto-fill from Google Maps Link OR uploaded 360° photo */}
                  <div className="rounded-xl border border-[#E5BD0F] bg-gradient-to-br from-[#FFFDF5] to-[#FFF7DF] p-3.5 dark:border-[#f3cf1f]/40 dark:from-[#28262C] dark:to-[#1F1E22]">
                    <div className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-[#9E7B00] dark:text-[#f3cf1f]">
                      <Sparkles size={14} />
                      <span>1. Pega el enlace de Google Maps o sube tu foto 360°</span>
                    </div>
                    <p className="mb-2.5 text-[11px] leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                      Pega cualquier link de Google Maps (incluso enlaces cortos{' '}
                      <code className="rounded bg-[#EFECE6] px-1 text-[#9E7B00] dark:bg-transparent dark:px-0 dark:text-[#f3cf1f]">maps.app.goo.gl/...</code> que rotan al instante) o sube primero la foto abajo y toca{' '}
                      <strong className="text-[#161517] dark:text-[#F7F6F2]">Autocompletar con IA</strong> para detectar ciudad, nombre, historia, horarios y GPS.
                    </p>
                    <div className="flex flex-col gap-2 sm:flex-row">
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
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleAnalyzePlaceWithAi();
                          }
                        }}
                        placeholder="https://maps.app.goo.gl/... o https://www.google.com/maps/..."
                        className="flex-1 rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAnalyzePlaceWithAi()}
                        disabled={analyzingPlace}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3.5 text-xs font-bold text-white shadow-xs transition-all hover:brightness-110 disabled:opacity-60 cursor-pointer"
                      >
                        {analyzingPlace ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Sparkles size={14} />
                        )}
                        <span>
                          {analyzingPlace ? 'Analizando lugar...' : 'Autocompletar con IA'}
                        </span>
                      </button>
                    </div>

                    {placeAiMessage && (
                      <div className="mt-2.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/45 dark:text-emerald-200">
                        <p>{placeAiMessage}</p>
                        {placeAiGroundingLinks.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <span className="font-bold text-emerald-800 dark:text-emerald-300">Fuentes Google Maps:</span>
                            {placeAiGroundingLinks.map((gl) => (
                              <a
                                key={gl.uri}
                                href={gl.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-[#E2DFE7] bg-white px-2 py-0.5 text-[10px] font-bold text-[#9E7B00] underline-offset-2 hover:underline dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#f3cf1f]"
                              >
                                <span>{gl.title}</span>
                                <ExternalLink size={10} />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Step 2: Upload 360° Photo + Live 360° Preview */}
                  <div className="rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3.5 dark:border-[#34313A] dark:bg-[#28262C]">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#161517] dark:text-[#F7F6F2]">
                        2. Sube la foto 360° descargada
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

                  {/* Step 3: Optional Creator Credits & Summary */}
                  <div className="rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3.5 dark:border-[#34313A] dark:bg-[#28262C]">
                    <p className="mb-2 text-xs font-extrabold text-[#161517] dark:text-[#F7F6F2]">
                      3. Nombre y créditos del creador (opcional)
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        maxLength={100}
                        value={placeName}
                        onChange={(e) => setPlaceName(e.target.value)}
                        placeholder="Nombre del lugar (se llena solo con IA)"
                        className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs font-semibold text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f] sm:col-span-2"
                      />
                      <input
                        type="text"
                        maxLength={100}
                        value={placeAuthor}
                        onChange={(e) => setPlaceAuthor(e.target.value)}
                        placeholder={
                          placeSourceType === 'google_maps'
                            ? 'Nombre del creador (obligatorio)'
                            : 'Nombre del creador en Google Maps (opcional)'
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

                  {/* AI-filled Summary Pill + Collapsible Detailed Fields */}
                  {placeName && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-[11px] text-[#4A4752] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE]">
                      <div className="min-w-0 flex-1">
                        <span className="font-bold text-[#9E7B00] dark:text-[#f3cf1f]">
                          {getCityById(placeCityId).shortName}
                        </span>{' '}
                        · {placeCategory} ·{' '}
                        <span className="tabular-nums">
                          {placeLatitude}, {placeLongitude}
                        </span>
                        {placeDesc && (
                          <p className="mt-0.5 truncate text-[#6F6A7A] dark:text-[#948F9E]">{placeDesc}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowPlaceDetails((prev) => !prev)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2DFE7] bg-white px-2.5 py-1 text-[11px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                      >
                        <span>
                          {showPlaceDetails ? 'Ocultar detalles' : 'Revisar / editar detalles'}
                        </span>
                        {showPlaceDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    </div>
                  )}

                  {!placeName && (
                    <button
                      type="button"
                      onClick={() => setShowPlaceDetails((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4A4752] hover:text-[#FF5412] dark:text-[#C6C2CE] dark:hover:text-[#f3cf1f] cursor-pointer"
                    >
                      <span>
                        {showPlaceDetails
                          ? 'Ocultar edición manual'
                          : 'O llenar / editar todos los datos manualmente'}
                      </span>
                      {showPlaceDetails ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  )}

                  {showPlaceDetails && (
                    <div className="space-y-3 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3 dark:border-[#34313A] dark:bg-[#28262C]">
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
                          value={placeNameEn}
                          onChange={(e) => setPlaceNameEn(e.target.value)}
                          placeholder="Nombre en inglés (opcional)"
                          className="rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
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

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={placeLatitude}
                          onChange={(e) => setPlaceLatitude(e.target.value)}
                          placeholder="Latitud (ej. -6.1530)"
                          className="min-w-[130px] flex-1 rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                        />
                        <input
                          type="text"
                          value={placeLongitude}
                          onChange={(e) => setPlaceLongitude(e.target.value)}
                          placeholder="Longitud (ej. -79.7140)"
                          className="min-w-[130px] flex-1 rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                        />
                        <button
                          type="button"
                          onClick={handleUseCurrentGpsForPlace}
                          className="flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5BD0F] bg-white px-3 text-[11px] font-bold text-[#9E7B00] hover:border-[#FF5412] dark:border-[#f3cf1f]/50 dark:bg-[#1F1E22] dark:text-[#f3cf1f] dark:hover:border-[#f3cf1f] cursor-pointer"
                        >
                          <LocateFixed size={13} />
                          <span>{t.adminPlaceUseMyGps}</span>
                        </button>
                      </div>

                      <input
                        type="text"
                        maxLength={250}
                        value={placeDesc}
                        onChange={(e) => setPlaceDesc(e.target.value)}
                        placeholder="Descripción corta para la tarjeta en Explorar..."
                        className="w-full rounded-lg border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />

                      <textarea
                        maxLength={1500}
                        rows={3}
                        value={placeDescLong}
                        onChange={(e) => setPlaceDescLong(e.target.value)}
                        placeholder="Historia y detalles del lugar (también se usará en la Audioguía)..."
                        className="w-full rounded-lg border border-[#E2DFE7] bg-white p-2.5 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />

                      {/* Advanced source mode */}
                      <div className="rounded-lg border border-[#E2DFE7] bg-white p-2.5 dark:border-[#34313A] dark:bg-[#1F1E22]">
                        <p className="mb-1.5 text-[10px] font-bold tracking-wide text-[#6F6A7A] uppercase dark:text-[#948F9E]">
                          Modo de visualización 360°
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setPlaceSourceType('local')}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              placeSourceType === 'local'
                                ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                                : 'border border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60'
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
                                : 'border border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60'
                            }`}
                          >
                            Enlace embebido Google Maps
                          </button>
                        </div>

                        {placeSourceType === 'google_maps' && (
                          <div className="mt-2 space-y-1.5">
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
                              className="w-full rounded-lg border border-[#E2DFE7] bg-[#F7F6F2] p-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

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
                {customPlaces.length === 0 ? (
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">{t.adminNoCustomPlaces}</p>
                ) : (
                  <div className="divide-y divide-[#ECE8F0] dark:divide-[#2A2830]">
                    {customPlaces.map((item) => (
                      <div key={item.id} className="py-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <img
                              src={item.thumbnailDataUrl}
                              alt={item.name}
                              className="h-12 w-16 shrink-0 rounded-lg object-cover"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                                  {item.name}
                                </p>
                                <span className="rounded-md bg-[#FFF7DF] px-1.5 py-0.5 text-[10px] font-bold text-[#785C00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]">
                                  {getCityById(item.cityId).shortName}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                                {item.category} ·{' '}
                                <span
                                  className={
                                    item.status === 'active'
                                      ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                      : 'font-bold text-[#9E7B00] dark:text-[#f3cf1f]'
                                  }
                                >
                                  {item.status === 'active' ? 'Publicado' : t.adminPausedLabel}
                                </span>
                                {item.author &&
                                  item.author !== 'Junior Mattos' &&
                                  item.author !== 'Perú en 360°' && (
                                    <span className="ml-1 text-[#D63C00] dark:text-[#FF5412]">
                                      · Crédito: {item.author}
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
                                title: item.name,
                                subtitle: item.distance,
                                description: item.descriptionLong,
                                imageUrl: item.panoramaDataUrl,
                                authorName:
                                  item.author &&
                                  item.author !== 'Junior Mattos' &&
                                  item.author !== 'Perú en 360°'
                                    ? item.author
                                    : undefined,
                                is360: true,
                                latitude: item.latitude,
                                longitude: item.longitude,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-[#f3cf1f] px-3 py-1 text-[11px] font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
                          >
                            <Eye size={11} />
                            <span>Ver 360°</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditCustomPlace(item)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#161517] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                          >
                            <Pencil size={11} />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleCustomPlaceStatus(item)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1 text-[11px] font-bold text-[#4A4752] hover:border-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                          >
                            {item.status === 'active' ? (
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
                            onClick={() => void handleDeleteCustomPlace(item.id)}
                            aria-label={t.deleteComment}
                            className="rounded-full p-1.5 text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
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
                      ? places.find((p) => p.id === u.lastPlaceId)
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
        const engagement = stats.businessEngagement.get(bizReportTarget.id) ?? { views: 0, waClicks: 0 };
        const ctr = engagement.views > 0 ? ((engagement.waClicks / engagement.views) * 100).toFixed(1) : '0.0';
        const daysLeft = Math.ceil((bizReportTarget.membershipExpiresAtMs - Date.now()) / (24 * 60 * 60 * 1000));
        const reportText = [
          `📊 Reporte Perú en 360° — ${bizReportTarget.name}`,
          `📍 Ciudad: ${getCityById(bizReportTarget.cityId).name}`,
          `👁️ Vistas de ficha/360°: ${engagement.views}`,
          `💬 Clics en WhatsApp: ${engagement.waClicks} (Conversión: ${ctr}%)`,
          `⏳ Membresía: ${daysLeft <= 0 ? 'Vencida' : `${daysLeft} días restantes`}`,
          `🔗 Ver ficha: ${window.location.origin}/#/businesses?biz=${encodeURIComponent(bizReportTarget.id)}`,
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
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[#F7F6F2] p-3 dark:bg-[#28262C]">
                  <div className="text-xl font-extrabold">{engagement.views}</div>
                  <div className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">Vistas</div>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-3 dark:bg-[#28262C]">
                  <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {engagement.waClicks}
                  </div>
                  <div className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">Clics WA</div>
                </div>
                <div className="rounded-xl bg-[#F7F6F2] p-3 dark:bg-[#28262C]">
                  <div className="text-xl font-extrabold text-[#FF5412] dark:text-[#f3cf1f]">
                    {ctr}%
                  </div>
                  <div className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">Conversión</div>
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
          url={`${window.location.origin}/#/businesses?biz=${encodeURIComponent(bizQrTarget.id)}`}
          label={bizQrTarget.name}
          subtitle={`${getCityById(bizQrTarget.cityId).name} · ${bizQrTarget.address}`}
          lang={lang}
        />
      )}
    </div>
  );
};
