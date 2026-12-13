import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  Clock,
  CloudOff,
  Compass,
  Heart,
  ImagePlus,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Pencil,
  RefreshCw,
  Search,
  Send,
  Share2,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CommunityLocationModalTarget,
  CommunityLocationViewerModal,
  LocationPickerMap,
} from '../components/LocationPickerMap';
import { PanoramicCameraModal } from '../components/PanoramicCameraModal';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { ResilientImage } from '../components/ResilientImage';
import { useAuth } from '../context/AuthContext';
import {
  CityGuideConfig,
  DEFAULT_CITY_ID,
  getCityById,
  getPeruLandmarkPresets,
  useAllCities,
} from '../data/cities';
import { getCoordinates } from '../data/places';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { uiText } from '../i18n/translations';
import type {
  CommunityCategory,
  CommunityPhotoRecord,
  Language,
} from '../types/app';
import { haversineKm, useAllPlaces } from '../utils/customPlaces';
import { ProcessedPanorama } from '../utils/imageStitcher';
import { uploadHighResPhotoWithFallback } from '../utils/mediaStorage';
import { moderateComment } from '../utils/moderation';
import {
  enqueueCommunitySubmission,
  listQueuedCommunitySubmissions,
  loadCommunityPhotosCache,
  QueuedCommunitySubmission,
  removeQueuedCommunitySubmission,
  saveCommunityPhotosCache,
} from '../utils/offlineCache';

export type { CommunityCategory, CommunityPhotoRecord };

type CommunityLikeRecord = {
  id: string;
  photoId: string;
  uid: string;
  authorName: string;
};

type CommunityCommentRecord = {
  id: string;
  photoId: string;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  createdAtMs: number;
};

type CommunityScreenProps = {
  lang: Language;
  highlightedPhotoId?: string;
  activeCityId?: string;
  onSelectCity?: (cityId: string) => void;
};

type LocationSuggestion = {
  id: string;
  label: string;
  subtitle: string;
  latitude: number;
  longitude: number;
  cityId?: string;
};

const COMMUNITY_PAGE_SIZE = 8;

function findNearestCityId(
  lat: number,
  lng: number,
  citiesList: CityGuideConfig[]
): string | undefined {
  let bestCityId: string | undefined;
  let bestKm = Infinity;
  for (const city of citiesList) {
    const dist = haversineKm({ latitude: lat, longitude: lng }, city.center);
    if (dist <= city.radiusKm * 1.5 && dist < bestKm) {
      bestKm = dist;
      bestCityId = city.id;
    }
  }
  return bestCityId;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

function mapCommunityDoc(docSnap: {
  id: string;
  data: () => Record<string, unknown>;
}): CommunityPhotoRecord {
  const data = docSnap.data();
  const ts = data.createdAt as Timestamp | undefined;
  const rawCategory = String(data.category ?? 'nature');
  const category: CommunityCategory =
    rawCategory === 'culture' ||
    rawCategory === 'religious' ||
    rawCategory === 'viewpoint'
      ? rawCategory
      : 'nature';
  const rawStatus = String(data.status ?? 'pending');
  const status: CommunityPhotoRecord['status'] =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';

  const cityId =
    typeof data.cityId === 'string' && data.cityId.trim()
      ? data.cityId.trim()
      : undefined;
  const latitude =
    typeof data.latitude === 'number' && Number.isFinite(data.latitude)
      ? data.latitude
      : undefined;
  const longitude =
    typeof data.longitude === 'number' && Number.isFinite(data.longitude)
      ? data.longitude
      : undefined;

  return {
    id: docSnap.id,
    cityId,
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    locationName: String(data.locationName ?? ''),
    latitude,
    longitude,
    category,
    imageDataUrl: String(data.imageDataUrl ?? ''),
    is360: Boolean(data.is360),
    authorUid: String(data.authorUid ?? ''),
    authorName: String(data.authorName ?? 'Visitante'),
    authorPhoto: String(data.authorPhoto ?? ''),
    status,
    rejectionReason: String(data.rejectionReason ?? ''),
    createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
  };
}

function formatDate(ms: number, lang: Language): string {
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-PE', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const CommunityScreen: React.FC<CommunityScreenProps> = ({
  lang,
  highlightedPhotoId,
  activeCityId = DEFAULT_CITY_ID,
  onSelectCity,
}) => {
  const { user, isAdmin, authReady, isSigningIn, authError, signInWithGoogle } = useAuth();
  const isOnline = useOnlineStatus();
  const { allPlaces } = useAllPlaces();
  const allCities = useAllCities();
  const activeCity = useMemo(
    () => allCities.find((c) => c.id === activeCityId) ?? getCityById(activeCityId),
    [allCities, activeCityId]
  );
  const t = uiText[lang];

  const [approvedPhotos, setApprovedPhotos] = useState<CommunityPhotoRecord[]>([]);
  const [mySubmissions, setMySubmissions] = useState<CommunityPhotoRecord[]>([]);
  const [queuedSubmissions, setQueuedSubmissions] = useState<QueuedCommunitySubmission[]>(
    []
  );
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState(false);
  const [feedRetryTick, setFeedRetryTick] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CommunityCategory>('all');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(COMMUNITY_PAGE_SIZE);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [viewerItem, setViewerItem] = useState<PanoramaModalItem | null>(null);
  const [locationViewerTarget, setLocationViewerTarget] =
    useState<CommunityLocationModalTarget | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    setVisibleCount(COMMUNITY_PAGE_SIZE);
  }, [categoryFilter, cityFilter, searchQuery, activeCityId]);

  // Social state: likes & comments keyed by photoId
  const [likesByPhoto, setLikesByPhoto] = useState<Record<string, CommunityLikeRecord[]>>({});
  const [commentsByPhoto, setCommentsByPhoto] = useState<
    Record<string, CommunityCommentRecord[]>
  >({});
  const [openCommentsIds, setOpenCommentsIds] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentErrors, setCommentErrors] = useState<Record<string, string | null>>({});
  const [submittingCommentId, setSubmittingCommentId] = useState<string | null>(null);
  const [likingPhotoId, setLikingPhotoId] = useState<string | null>(null);

  // Composer & Edit state
  const [showComposer, setShowComposer] = useState(false);
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [capturedMedia, setCapturedMedia] = useState<ProcessedPanorama | null>(null);
  const [title, setTitle] = useState('');
  const [locationName, setLocationName] = useState('');
  const [selectedCoords, setSelectedCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<string | undefined>(activeCityId);
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [remoteSuggestions, setRemoteSuggestions] = useState<LocationSuggestion[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [category, setCategory] = useState<CommunityCategory>('viewpoint');
  const [description, setDescription] = useState('');
  const [confirmedTouristOnly, setConfirmedTouristOnly] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const openedHighlightRef = useRef<string | null>(null);
  const locationBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showComposer && !editingPhotoId) {
      setSelectedCityId(activeCityId);
    }
    setCityFilter((prev) => (prev === 'all' ? 'all' : activeCityId));
  }, [activeCityId, showComposer, editingPhotoId]);

  useEffect(() => {
    let active = true;
    setLoadingFeed(true);
    setFeedError(false);

    void loadCommunityPhotosCache().then((cached) => {
      if (active && cached.length > 0) {
        setApprovedPhotos((prev) => (prev.length > 0 ? prev : cached));
        setLoadingFeed(false);
      }
    });

    const q = query(
      collection(db, 'community_photos'),
      where('status', '==', 'approved')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => mapCommunityDoc({ id: d.id, data: () => d.data() }))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setApprovedPhotos(items);
        setLoadingFeed(false);
        setFeedError(false);
        void saveCommunityPhotosCache(items);
      },
      () => {
        setLoadingFeed(false);
        setFeedError(true);
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [feedRetryTick]);

  // Subscribe to likes and comments for visible approved photos in Firestore `in` batches of 30
  const photoIdsKey = useMemo(
    () =>
      approvedPhotos
        .slice(0, 90)
        .map((p) => p.id)
        .join(','),
    [approvedPhotos]
  );

  useEffect(() => {
    const ids = photoIdsKey ? photoIdsKey.split(',').filter(Boolean) : [];
    if (ids.length === 0) {
      setLikesByPhoto({});
      setCommentsByPhoto({});
      return;
    }

    const chunks = chunkArray(ids, 30);
    const likeChunkMaps: Record<number, Record<string, CommunityLikeRecord[]>> = {};
    const commentChunkMaps: Record<number, Record<string, CommunityCommentRecord[]>> = {};
    const unsubs: (() => void)[] = [];

    const mergeLikes = () => {
      const merged: Record<string, CommunityLikeRecord[]> = {};
      Object.values(likeChunkMaps).forEach((chunkMap) => {
        Object.entries(chunkMap).forEach(([photoId, list]) => {
          merged[photoId] = list;
        });
      });
      setLikesByPhoto(merged);
    };

    const mergeComments = () => {
      const merged: Record<string, CommunityCommentRecord[]> = {};
      Object.values(commentChunkMaps).forEach((chunkMap) => {
        Object.entries(chunkMap).forEach(([photoId, list]) => {
          merged[photoId] = list.sort((a, b) => a.createdAtMs - b.createdAtMs);
        });
      });
      setCommentsByPhoto(merged);
    };

    chunks.forEach((chunk, chunkIdx) => {
      const likesQ = query(
        collection(db, 'community_likes'),
        where('photoId', 'in', chunk)
      );
      unsubs.push(
        onSnapshot(
          likesQ,
          (snap) => {
            const grouped: Record<string, CommunityLikeRecord[]> = {};
            snap.docs.forEach((d) => {
              const data = d.data();
              const photoId = String(data.photoId ?? '');
              if (!photoId) return;
              if (!grouped[photoId]) grouped[photoId] = [];
              grouped[photoId].push({
                id: d.id,
                photoId,
                uid: String(data.uid ?? ''),
                authorName: String(data.authorName ?? ''),
              });
            });
            likeChunkMaps[chunkIdx] = grouped;
            mergeLikes();
          },
          (error) => {
            if (navigator.onLine) {
              handleFirestoreError(error, OperationType.LIST, 'community_likes');
            }
          }
        )
      );

      const commentsQ = query(
        collection(db, 'community_comments'),
        where('photoId', 'in', chunk)
      );
      unsubs.push(
        onSnapshot(
          commentsQ,
          (snap) => {
            const grouped: Record<string, CommunityCommentRecord[]> = {};
            snap.docs.forEach((d) => {
              const data = d.data();
              const ts = data.createdAt as Timestamp | undefined;
              const photoId = String(data.photoId ?? '');
              if (!photoId) return;
              if (!grouped[photoId]) grouped[photoId] = [];
              grouped[photoId].push({
                id: d.id,
                photoId,
                authorUid: String(data.authorUid ?? ''),
                authorName: String(data.authorName ?? 'Visitante'),
                authorPhoto: String(data.authorPhoto ?? ''),
                text: String(data.text ?? ''),
                createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
              });
            });
            commentChunkMaps[chunkIdx] = grouped;
            mergeComments();
          },
          (error) => {
            if (navigator.onLine) {
              handleFirestoreError(error, OperationType.LIST, 'community_comments');
            }
          }
        )
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [photoIdsKey]);

  useEffect(() => {
    if (!authReady || !user) {
      setMySubmissions([]);
      setQueuedSubmissions([]);
      return;
    }

    void listQueuedCommunitySubmissions(user.uid).then(setQueuedSubmissions);

    const q = query(
      collection(db, 'community_photos'),
      where('authorUid', '==', user.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => mapCommunityDoc({ id: d.id, data: () => d.data() }))
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setMySubmissions(items);
      },
      (error) => {
        if (navigator.onLine) {
          handleFirestoreError(
            error,
            OperationType.LIST,
            `community_photos?authorUid=${user.uid}`
          );
        }
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // Auto-flush queued offline submissions when connection returns
  useEffect(() => {
    if (!isOnline || !authReady || !user || !user.emailVerified) return;
    if (queuedSubmissions.length === 0) return;

    let cancelled = false;
    const syncQueue = async () => {
      let uploadedAny = false;
      for (const item of queuedSubmissions) {
        if (cancelled) break;
        try {
          const docPayload: Record<string, unknown> = {
            title: item.title,
            description: item.description,
            locationName: item.locationName,
            category: item.category,
            imageDataUrl: item.imageDataUrl,
            is360: item.is360,
            authorUid: user.uid,
            authorName: item.authorName,
            authorPhoto: item.authorPhoto,
            status: 'approved',
            rejectionReason: '',
            createdAt: serverTimestamp(),
            reviewedAt: serverTimestamp(),
          };
          if (item.cityId) {
            docPayload.cityId = item.cityId;
          }
          if (
            typeof item.latitude === 'number' &&
            typeof item.longitude === 'number'
          ) {
            docPayload.latitude = item.latitude;
            docPayload.longitude = item.longitude;
          }
          await setDoc(doc(db, 'community_photos', item.id), docPayload);
          await removeQueuedCommunitySubmission(item.id);
          uploadedAny = true;
        } catch {
          // keep in queue if network drops again
        }
      }
      if (!cancelled && uploadedAny) {
        const remaining = await listQueuedCommunitySubmissions(user.uid);
        setQueuedSubmissions(remaining);
        setToastMsg(t.communityToastQueueSynced);
      }
    };

    void syncQueue();
    return () => {
      cancelled = true;
    };
  }, [isOnline, authReady, user, queuedSubmissions, t.communityToastQueueSynced]);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  const categoryLabels: Record<CommunityCategory, string> = useMemo(
    () => ({
      nature: t.communityCatNature,
      culture: t.communityCatCulture,
      religious: t.communityCatReligious,
      viewpoint: t.communityCatViewpoint,
    }),
    [t]
  );

  // Open shared photo link automatically once loaded
  useEffect(() => {
    if (!highlightedPhotoId || openedHighlightRef.current === highlightedPhotoId) return;
    const matched = approvedPhotos.find((p) => p.id === highlightedPhotoId);
    if (!matched) return;
    openedHighlightRef.current = highlightedPhotoId;
    setOpenCommentsIds((prev) => ({ ...prev, [matched.id]: true }));
    setViewerItem({
      title: matched.title,
      subtitle: `${matched.locationName} · ${categoryLabels[matched.category]}`,
      description: matched.description,
      imageUrl: matched.imageDataUrl,
      authorName: matched.authorName,
      authorPhoto: matched.authorPhoto,
      is360: matched.is360,
    });
  }, [highlightedPhotoId, approvedPhotos, categoryLabels]);

  // Offline instant Peru + places catalog for Facebook/Instagram-style location autocomplete
  const localSuggestions = useMemo<LocationSuggestion[]>(() => {
    const placeItems: LocationSuggestion[] = [];
    for (const p of allPlaces) {
      const coords = getCoordinates(p.link);
      if (!coords) continue;
      const pCity =
        allCities.find((c) => c.id === (p.cityId || DEFAULT_CITY_ID)) ??
        getCityById(p.cityId || DEFAULT_CITY_ID);
      placeItems.push({
        id: `place-${p.id}`,
        label: lang === 'en' ? p.nameEn : p.name,
        subtitle: `${pCity.name}, ${pCity.department}`,
        latitude: coords.latitude,
        longitude: coords.longitude,
        cityId: pCity.id,
      });
    }
    const presetItems: LocationSuggestion[] = getPeruLandmarkPresets().map((preset) => ({
      id: preset.id,
      label: preset.name,
      subtitle: preset.subtitle,
      latitude: preset.latitude,
      longitude: preset.longitude,
      cityId: preset.cityId,
    }));
    return [...placeItems, ...presetItems];
  }, [allPlaces, allCities, lang]);

  const matchingLocalSuggestions = useMemo(() => {
    const q = locationName.trim().toLowerCase();
    if (!q) {
      return localSuggestions.slice(0, 7);
    }
    return localSuggestions
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [localSuggestions, locationName]);

  // Debounced OpenStreetMap Nominatim search across Peru when typing online
  useEffect(() => {
    const q = locationName.trim();
    if (!showLocationDropdown || !isOnline || q.length < 3) {
      setRemoteSuggestions([]);
      setSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchingRemote(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=pe&limit=5&addressdetails=1&q=${encodeURIComponent(
            q
          )}`,
          {
            signal: controller.signal,
            headers: {
              'Accept-Language': lang === 'en' ? 'en' : 'es',
            },
          }
        );
        if (!res.ok) {
          setRemoteSuggestions([]);
          return;
        }
        const rows = (await res.json()) as Array<{
          place_id?: number;
          name?: string;
          display_name?: string;
          lat?: string;
          lon?: string;
        }>;
        const mapped: LocationSuggestion[] = rows
          .map((row): LocationSuggestion | null => {
            const lat = Number(row.lat);
            const lng = Number(row.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
            const parts = String(row.display_name || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            const primary = row.name?.trim() || parts[0] || q;
            const secondary = parts.slice(1, 4).join(', ') || 'Perú';
            return {
              id: `osm-${row.place_id ?? `${lat}_${lng}`}`,
              label: primary.slice(0, 90),
              subtitle: secondary.slice(0, 90),
              latitude: lat,
              longitude: lng,
              cityId: findNearestCityId(lat, lng, allCities),
            };
          })
          .filter((item): item is LocationSuggestion => item !== null);
        setRemoteSuggestions(mapped);
      } catch {
        setRemoteSuggestions([]);
      } finally {
        setSearchingRemote(false);
      }
    }, 450);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [locationName, showLocationDropdown, isOnline, lang, allCities]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!showLocationDropdown) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (
        locationBoxRef.current &&
        !locationBoxRef.current.contains(ev.target as Node)
      ) {
        setShowLocationDropdown(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [showLocationDropdown]);

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return approvedPhotos.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (cityFilter !== 'all') {
        const itemCity = item.cityId || DEFAULT_CITY_ID;
        if (itemCity !== cityFilter) return false;
      }
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.locationName.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [approvedPhotos, categoryFilter, cityFilter, searchQuery]);

  const visiblePhotos = useMemo(
    () => filteredPhotos.slice(0, visibleCount),
    [filteredPhotos, visibleCount]
  );
  const hasMorePhotos = filteredPhotos.length > visibleCount;

  const pendingOrRejectedMine = useMemo(
    () => mySubmissions.filter((item) => item.status !== 'approved'),
    [mySubmissions]
  );

  const handleSelectLocationSuggestion = (item: LocationSuggestion) => {
    setLocationName(item.label);
    setSelectedCoords({ latitude: item.latitude, longitude: item.longitude });
    setSelectedCityId(item.cityId || findNearestCityId(item.latitude, item.longitude, allCities));
    setShowLocationDropdown(false);
  };

  const resolvePlaceLabelFromCoords = async (
    lat: number,
    lng: number,
    fallbackLabel: string
  ): Promise<string> => {
    let bestPreset: { item: LocationSuggestion; km: number } | null = null;
    for (const s of localSuggestions) {
      const km = haversineKm(
        { latitude: lat, longitude: lng },
        { latitude: s.latitude, longitude: s.longitude }
      );
      if (km <= 3.5 && (!bestPreset || km < bestPreset.km)) {
        bestPreset = { item: s, km };
      }
    }
    if (bestPreset) {
      return bestPreset.item.label;
    }

    if (navigator.onLine) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(
            6
          )}&lon=${lng.toFixed(6)}`,
          {
            headers: {
              'Accept-Language': lang === 'en' ? 'en' : 'es',
            },
          }
        );
        if (res.ok) {
          const data = (await res.json()) as {
            name?: string;
            display_name?: string;
            address?: {
              attraction?: string;
              village?: string;
              town?: string;
              city?: string;
              suburb?: string;
              state?: string;
            };
          };
          const area =
            data.name?.trim() ||
            data.address?.attraction ||
            data.address?.suburb ||
            data.address?.town ||
            data.address?.village ||
            data.address?.city;
          const region = data.address?.city || data.address?.town || data.address?.state;
          if (area && region && area !== region) {
            return `${area}, ${region}`.slice(0, 120);
          }
          if (area) return area.slice(0, 120);
          if (data.display_name) {
            return data.display_name
              .split(',')
              .slice(0, 2)
              .map((s) => s.trim())
              .join(', ')
              .slice(0, 120);
          }
        }
      } catch {
        // fallback below
      }
    }
    return fallbackLabel;
  };

  const handleUseMyGps = () => {
    if (!navigator.geolocation) {
      setToastMsg(t.nearMeErrorUnavailable);
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setSelectedCoords({ latitude, longitude });
        const nearCityId = findNearestCityId(latitude, longitude, allCities);
        if (nearCityId) {
          setSelectedCityId(nearCityId);
        }
        setShowLocationDropdown(false);
        const fallback = `${activeCity.name} (${latitude.toFixed(4)}, ${longitude.toFixed(
          4
        )})`;
        void resolvePlaceLabelFromCoords(latitude, longitude, fallback).then(
          (resolved) => {
            setLocationName(resolved);
            setLocatingGps(false);
          }
        );
      },
      () => {
        setLocatingGps(false);
        setToastMsg(t.nearMeErrorDenied);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    );
  };

  const handleMapCoordinatesPicked = (lat: number, lng: number) => {
    setSelectedCoords({ latitude: lat, longitude: lng });
    const nearCityId = findNearestCityId(lat, lng, allCities);
    if (nearCityId) {
      setSelectedCityId(nearCityId);
    }
    if (!locationName.trim() || /\(-?\d+\.\d+,\s*-?\d+\.\d+\)/.test(locationName)) {
      const fallback = `${getCityById(nearCityId || activeCityId).name} (${lat.toFixed(
        4
      )}, ${lng.toFixed(4)})`;
      void resolvePlaceLabelFromCoords(lat, lng, fallback).then((resolved) => {
        setLocationName((curr) =>
          !curr.trim() || /\(-?\d+\.\d+,\s*-?\d+\.\d+\)/.test(curr) ? resolved : curr
        );
      });
    }
  };

  const resetComposer = () => {
    setEditingPhotoId(null);
    setCapturedMedia(null);
    setTitle('');
    setLocationName('');
    setSelectedCoords(null);
    setSelectedCityId(activeCityId);
    setShowMapPicker(false);
    setShowLocationDropdown(false);
    setCategory('viewpoint');
    setDescription('');
    setConfirmedTouristOnly(false);
    setFormError(null);
    setShowComposer(false);
  };

  const handleStartEditPhoto = (item: CommunityPhotoRecord) => {
    setEditingPhotoId(item.id);
    setCapturedMedia({
      dataUrl: item.imageDataUrl,
      is360: item.is360,
      width: 0,
      height: 0,
    });
    setTitle(item.title);
    setLocationName(item.locationName);
    setSelectedCoords(
      typeof item.latitude === 'number' && typeof item.longitude === 'number'
        ? { latitude: item.latitude, longitude: item.longitude }
        : null
    );
    setSelectedCityId(item.cityId || activeCityId);
    setCategory(item.category);
    setDescription(item.description);
    setConfirmedTouristOnly(true);
    setShowMapPicker(false);
    setShowLocationDropdown(false);
    setFormError(null);
    setShowComposer(true);
    window.setTimeout(() => {
      composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleOpenCamera = async () => {
    if (!user) {
      const signed = await signInWithGoogle();
      if (!signed) return;
    }
    if (!editingPhotoId) {
      setCapturedMedia(null);
    }
    setShowComposer(true);
    setShowCameraModal(true);
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(true);
    setShowComposer(true);
    setFormError(null);
    try {
      const uploaded = await uploadHighResPhotoWithFallback(
        file,
        'community',
        editingPhotoId || title || 'community'
      );
      setCapturedMedia({
        dataUrl: uploaded.imageUrl,
        is360: uploaded.is360,
        width: uploaded.width,
        height: uploaded.height,
      });
    } catch {
      setFormError(t.communityErrorPhoto);
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleTriggerUpload = async () => {
    if (!user) {
      const signed = await signInWithGoogle();
      if (!signed) return;
    }
    fileInputRef.current?.click();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) return;

    if (!capturedMedia) {
      setFormError(t.communityErrorPhoto);
      return;
    }
    const cleanTitle = title.trim();
    const cleanLocation = locationName.trim();
    const cleanDesc = description.trim();

    if (cleanTitle.length < 3) {
      setFormError(t.communityPlaceTitleLabel);
      return;
    }
    if (cleanLocation.length < 2) {
      setFormError(t.communityLocationLabel);
      return;
    }
    const modTitle = moderateComment(cleanTitle, lang);
    if (!modTitle.allowed) {
      setFormError(modTitle.message);
      return;
    }
    const modDesc = moderateComment(cleanDesc, lang);
    if (!modDesc.allowed) {
      setFormError(modDesc.message);
      return;
    }
    if (cleanDesc.length < 3) {
      setFormError(
        lang === 'en'
          ? 'Please write at least 3 characters in your caption.'
          : 'Escribe al menos 3 caracteres en tu comentario o descripción.'
      );
      return;
    }
    if (!confirmedTouristOnly) {
      setFormError(t.communityErrorConfirm);
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    const derivedCityId =
      selectedCityId ||
      (selectedCoords
        ? findNearestCityId(selectedCoords.latitude, selectedCoords.longitude, allCities)
        : undefined) ||
      activeCityId;

    if (editingPhotoId) {
      try {
        const updatePayload: Record<string, unknown> = {
          title: cleanTitle.slice(0, 90),
          description: modDesc.cleanText.slice(0, 500),
          locationName: cleanLocation.slice(0, 120),
          category,
          imageDataUrl: capturedMedia.dataUrl,
          is360: capturedMedia.is360,
        };
        if (derivedCityId) {
          updatePayload.cityId = derivedCityId;
        }
        if (selectedCoords) {
          updatePayload.latitude = selectedCoords.latitude;
          updatePayload.longitude = selectedCoords.longitude;
        } else {
          updatePayload.latitude = deleteField();
          updatePayload.longitude = deleteField();
        }
        if (isAdmin) {
          updatePayload.reviewedAt = serverTimestamp();
        }

        await updateDoc(doc(db, 'community_photos', editingPhotoId), updatePayload);
        resetComposer();
        setToastMsg(t.communityToastUpdated);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `community_photos/${editingPhotoId}`);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const photoId = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const payload: QueuedCommunitySubmission = {
      id: photoId,
      cityId: derivedCityId,
      title: cleanTitle.slice(0, 90),
      description: modDesc.cleanText.slice(0, 500),
      locationName: cleanLocation.slice(0, 120),
      ...(selectedCoords
        ? {
            latitude: selectedCoords.latitude,
            longitude: selectedCoords.longitude,
          }
        : {}),
      category,
      imageDataUrl: capturedMedia.dataUrl,
      is360: capturedMedia.is360,
      authorUid: user.uid,
      authorName: (user.displayName || user.email?.split('@')[0] || 'Visitante').slice(
        0,
        100
      ),
      authorPhoto: (user.photoURL || '').slice(0, 500),
      createdAtMs: Date.now(),
    };

    if (!navigator.onLine) {
      try {
        await enqueueCommunitySubmission(payload);
        setQueuedSubmissions(await listQueuedCommunitySubmissions(user.uid));
        resetComposer();
        setToastMsg(t.communityToastQueued);
      } catch {
        setFormError(t.communityErrorPhoto);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    try {
      const docPayload: Record<string, unknown> = {
        title: payload.title,
        description: payload.description,
        locationName: payload.locationName,
        category: payload.category,
        imageDataUrl: payload.imageDataUrl,
        is360: payload.is360,
        authorUid: payload.authorUid,
        authorName: payload.authorName,
        authorPhoto: payload.authorPhoto,
        status: 'approved',
        rejectionReason: '',
        createdAt: serverTimestamp(),
        reviewedAt: serverTimestamp(),
      };
      if (payload.cityId) {
        docPayload.cityId = payload.cityId;
      }
      if (
        typeof payload.latitude === 'number' &&
        typeof payload.longitude === 'number'
      ) {
        docPayload.latitude = payload.latitude;
        docPayload.longitude = payload.longitude;
      }

      await setDoc(doc(db, 'community_photos', photoId), docPayload);

      resetComposer();
      setToastMsg(t.communityToastSubmitted);
    } catch (error) {
      if (!navigator.onLine) {
        await enqueueCommunitySubmission(payload);
        setQueuedSubmissions(await listQueuedCommunitySubmissions(user.uid));
        resetComposer();
        setToastMsg(t.communityToastQueued);
      } else {
        handleFirestoreError(error, OperationType.CREATE, `community_photos/${photoId}`);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleLike = async (item: CommunityPhotoRecord) => {
    const activeUser = user;
    if (!activeUser) {
      const signed = await signInWithGoogle();
      if (!signed) {
        setToastMsg(t.communitySignInToInteract);
        return;
      }
      return;
    }
    if (!activeUser.emailVerified || likingPhotoId === item.id) return;

    const likeId = `${item.id}_${activeUser.uid}`;
    const existingLikes = likesByPhoto[item.id] ?? [];
    const alreadyLiked = existingLikes.some((l) => l.uid === activeUser.uid);

    setLikingPhotoId(item.id);
    try {
      if (alreadyLiked) {
        await deleteDoc(doc(db, 'community_likes', likeId));
      } else {
        await setDoc(doc(db, 'community_likes', likeId), {
          photoId: item.id,
          uid: activeUser.uid,
          authorName: (
            activeUser.displayName ||
            activeUser.email?.split('@')[0] ||
            'Visitante'
          ).slice(0, 100),
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(
        error,
        alreadyLiked ? OperationType.DELETE : OperationType.CREATE,
        `community_likes/${likeId}`
      );
    } finally {
      setLikingPhotoId(null);
    }
  };

  const handleAddComment = async (item: CommunityPhotoRecord, e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!user.emailVerified) return;

    const rawText = commentDrafts[item.id] ?? '';
    const mod = moderateComment(rawText, lang);
    if (!mod.allowed) {
      setCommentErrors((prev) => ({ ...prev, [item.id]: mod.message }));
      return;
    }

    const cleanText = mod.cleanText.slice(0, 400);
    if (cleanText.length < 2) {
      setCommentErrors((prev) => ({
        ...prev,
        [item.id]:
          lang === 'en'
            ? 'Please write at least 2 characters.'
            : 'Escribe al menos 2 caracteres.',
      }));
      return;
    }

    setCommentErrors((prev) => ({ ...prev, [item.id]: null }));
    setSubmittingCommentId(item.id);
    const commentId = `cc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    try {
      await setDoc(doc(db, 'community_comments', commentId), {
        photoId: item.id,
        authorUid: user.uid,
        authorName: (user.displayName || user.email?.split('@')[0] || 'Visitante').slice(
          0,
          100
        ),
        authorPhoto: (user.photoURL || '').slice(0, 500),
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      setCommentDrafts((prev) => ({ ...prev, [item.id]: '' }));
      setOpenCommentsIds((prev) => ({ ...prev, [item.id]: true }));
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `community_comments/${commentId}`);
    } finally {
      setSubmittingCommentId(null);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteDoc(doc(db, 'community_comments', commentId));
      setToastMsg(t.toastCommentDeleted);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `community_comments/${commentId}`);
    }
  };

  const handleSharePhoto = async (item: CommunityPhotoRecord) => {
    const shareUrl = `${window.location.origin}/share/community/${encodeURIComponent(
      item.id
    )}`;
    const shareText = `${item.title} (${item.locationName}) — Perú en 360°`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${item.title} – Perú en 360°`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or native share unsupported; fall back to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
      setToastMsg(t.communityToastLinkCopied);
    } catch {
      setToastMsg(t.toastShareError);
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'community_photos', id));
      setToastMsg(t.communityToastDeleted);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `community_photos/${id}`);
    }
  };

  const handleDeleteQueued = async (id: string) => {
    await removeQueuedCommunitySubmission(id);
    if (user) {
      setQueuedSubmissions(await listQueuedCommunitySubmissions(user.uid));
    }
    setToastMsg(t.communityToastDeleted);
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] px-4 pt-5 pb-24 text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2] sm:px-6">
      <div className="mx-auto max-w-5xl">
        {/* Editorial Social Header */}
        <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold tracking-wider text-[#D92D4C] uppercase dark:text-[#f3cf1f]">
              Perú en 360° · Red de viajeros
            </p>
            <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#161517] dark:text-[#F7F6F2] sm:text-3xl">
              {t.communityTitle}
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
              {t.communitySubtitle}
            </p>
          </div>
        </header>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFilePicked(e)}
          className="hidden"
        />

        {/* Composer / Share Bar */}
        {!user ? (
          <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.communitySignInCardTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE] sm:text-sm">
                {t.communitySignInCardDesc}
              </p>
              {authError && (
                <p className="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  {authError}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void signInWithGoogle()}
              className="flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-sm font-semibold text-white whitespace-nowrap shadow-[0_6px_18px_rgba(244,43,110,0.28)] transition-all hover:brightness-110 disabled:opacity-60 cursor-pointer"
            >
              <Camera size={17} />
              <span>{isSigningIn ? t.signingIn : t.communitySignInBtn}</span>
            </button>
          </div>
        ) : (
          <div
            ref={composerRef}
            className="mb-6 rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Usuario'}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#FF5412] to-[#F42B6E] text-sm font-bold text-white">
                    {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {user.displayName || user.email}
                  </p>
                  <p className="text-xs text-[#6F6A7A] dark:text-[#948F9E]">
                    {t.communityRuleBanner}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenCamera()}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-semibold text-white whitespace-nowrap transition-all hover:brightness-110 cursor-pointer"
                >
                  <Camera size={16} />
                  <span>{t.communityOpenCamera}</span>
                </button>
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => void handleTriggerUpload()}
                  className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-semibold text-[#161517] whitespace-nowrap transition-colors hover:border-[#FF5412]/60 hover:bg-[#E5E0D6] disabled:opacity-60 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A] cursor-pointer"
                >
                  <ImagePlus size={16} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  <span>
                    {uploadingMedia
                      ? t.communityPhotoUploading
                      : editingPhotoId
                        ? t.communityChangePhoto
                        : t.communityUploadPhoto}
                  </span>
                </button>
              </div>
            </div>

            {showComposer && (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="mt-4 space-y-3 border-t border-[#ECE8F0] pt-4 dark:border-[#2A2830]"
              >
                {editingPhotoId && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] px-3 py-2 text-xs font-bold text-[#785C00] dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
                    <span className="flex items-center gap-1.5">
                      <Pencil size={13} />
                      <span>{t.communityEditFormTitle}</span>
                    </span>
                    <button
                      type="button"
                      onClick={resetComposer}
                      className="text-[11px] font-semibold underline-offset-2 hover:underline cursor-pointer"
                    >
                      {t.adminCancelEdit}
                    </button>
                  </div>
                )}

                {capturedMedia && (
                  <div className="space-y-2">
                    <div className="relative overflow-hidden rounded-xl border border-[#E2DFE7] bg-[#161517] dark:border-[#34313A]">
                      <img
                        src={capturedMedia.dataUrl}
                        alt={title || t.cameraPreviewTitle}
                        className="h-56 w-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setCapturedMedia(null)}
                        aria-label={t.closeLabel}
                        className="absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] backdrop-blur-md hover:bg-[#28262C] cursor-pointer"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                      <input
                        type="checkbox"
                        checked={capturedMedia.is360}
                        onChange={(e) =>
                          setCapturedMedia((prev) =>
                            prev ? { ...prev, is360: e.target.checked } : prev
                          )
                        }
                        className="h-4 w-4 accent-[#FF5412] dark:accent-[#f3cf1f]"
                      />
                      <span>{t.communityIs360Toggle}</span>
                    </label>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {t.communityPlaceTitleLabel}
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={90}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={t.communityPlaceTitlePlaceholder}
                      className="w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3.5 py-2.5 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                    />
                  </div>
                  <div ref={locationBoxRef} className="relative">
                    <label className="mb-1 block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {t.communityLocationLabel}
                    </label>
                    <div className="relative">
                      <MapPin
                        size={15}
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#FF5412] dark:text-[#f3cf1f]"
                      />
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={locationName}
                        onFocus={() => setShowLocationDropdown(true)}
                        onChange={(e) => {
                          setLocationName(e.target.value);
                          setShowLocationDropdown(true);
                        }}
                        placeholder={t.communityLocationPlaceholder}
                        className="w-full rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] py-2.5 pr-9 pl-9 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                      />
                      {locationName && (
                        <button
                          type="button"
                          onClick={() => {
                            setLocationName('');
                            setSelectedCoords(null);
                            setShowLocationDropdown(true);
                          }}
                          aria-label={t.communityClearLocationPin}
                          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-md p-1 text-[#6F6A7A] hover:bg-[#E5E0D6] hover:text-[#161517] dark:text-[#948F9E] dark:hover:bg-[#34313A] dark:hover:text-[#F7F6F2] cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    {showLocationDropdown &&
                      (matchingLocalSuggestions.length > 0 ||
                        remoteSuggestions.length > 0 ||
                        searchingRemote) && (
                        <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#E2DFE7] bg-white p-1.5 shadow-[0_12px_28px_rgba(22,21,23,0.14)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_12px_28px_rgba(0,0,0,0.55)]">
                          {matchingLocalSuggestions.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectLocationSuggestion(item)}
                              className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[#EFECE6] dark:hover:bg-[#28262C] cursor-pointer"
                            >
                              <MapPin
                                size={15}
                                className="mt-0.5 shrink-0 text-[#FF5412] dark:text-[#f3cf1f]"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                                  {item.label}
                                </p>
                                <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                                  {item.subtitle}
                                </p>
                              </div>
                            </button>
                          ))}

                          {remoteSuggestions.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleSelectLocationSuggestion(item)}
                              className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[#EFECE6] dark:hover:bg-[#28262C] cursor-pointer"
                            >
                              <MapPin
                                size={15}
                                className="mt-0.5 shrink-0 text-[#6F6A7A] dark:text-[#948F9E]"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                                  {item.label}
                                </p>
                                <p className="truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                                  {item.subtitle}
                                </p>
                              </div>
                            </button>
                          ))}

                          {searchingRemote && (
                            <div className="px-3 py-2 text-[11px] font-medium text-[#6F6A7A] dark:text-[#948F9E]">
                              {t.communitySearchingPlaces}
                            </div>
                          )}
                        </div>
                      )}

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={locatingGps}
                        onClick={handleUseMyGps}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5BD0F] bg-[#FFF7DF] px-2.5 text-[11px] font-bold text-[#785C00] transition-colors hover:bg-[#FCEFB8] disabled:opacity-60 dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f] dark:hover:bg-[#f3cf1f]/20 cursor-pointer"
                      >
                        <LocateFixed size={13} />
                        <span>
                          {locatingGps
                            ? t.communityLocatingGps
                            : t.communityUseMyGps}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowLocationDropdown(false);
                          if (!selectedCoords) {
                            setSelectedCoords(activeCity.center);
                          }
                          setShowMapPicker((prev) => !prev);
                        }}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                          showMapPicker
                            ? 'border-[#f3cf1f] bg-[#f3cf1f] text-[#161517]'
                            : 'border-[#E2DFE7] bg-[#EFECE6] text-[#161517] hover:border-[#FF5412]/60 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A]'
                        }`}
                      >
                        <MapIcon
                          size={13}
                          className={showMapPicker ? 'text-[#161517]' : 'text-[#FF5412] dark:text-[#f3cf1f]'}
                        />
                        <span>
                          {showMapPicker
                            ? t.communityHideMap
                            : t.communityPickOnMap}
                        </span>
                      </button>

                      {selectedCoords && (
                        <button
                          type="button"
                          onClick={() => setSelectedCoords(null)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E2DFE7] bg-[#EFECE6] px-2 text-[11px] font-semibold text-[#4A4752] hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:bg-[#34313A] cursor-pointer"
                        >
                          <span className="tabular-nums">
                            {t.communityPinAttachedLabel} ({selectedCoords.latitude.toFixed(3)},{' '}
                            {selectedCoords.longitude.toFixed(3)})
                          </span>
                          <X size={12} className="text-[#6F6A7A] dark:text-[#948F9E]" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {showMapPicker && (
                  <div className="rounded-xl border border-[#E2DFE7] bg-[#EFECE6] p-3 dark:border-[#34313A] dark:bg-[#28262C]">
                    <p className="mb-2 text-xs font-medium text-[#4A4752] dark:text-[#C6C2CE]">
                      {t.communityMapPinHint}
                    </p>
                    <LocationPickerMap
                      latitude={selectedCoords?.latitude ?? activeCity.center.latitude}
                      longitude={selectedCoords?.longitude ?? activeCity.center.longitude}
                      onChangeCoords={handleMapCoordinatesPicked}
                    />
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.communityCategoryLabel}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      ['viewpoint', 'nature', 'culture', 'religious'] as CommunityCategory[]
                    ).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`min-h-[40px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          category === cat
                            ? 'bg-[#f3cf1f] text-[#161517]'
                            : 'border border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:border-[#FF5412]/60 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                        }`}
                      >
                        {categoryLabels[cat]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {t.communityDescriptionLabel}
                  </label>
                  <textarea
                    required
                    maxLength={500}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t.communityDescriptionPlaceholder}
                    className="w-full resize-y rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3 text-sm text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                  <input
                    type="checkbox"
                    checked={confirmedTouristOnly}
                    onChange={(e) => setConfirmedTouristOnly(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#FF5412] dark:accent-[#f3cf1f]"
                  />
                  <span>{t.communityConfirmTourist}</span>
                </label>

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-800/60 dark:bg-red-950/60 dark:text-red-300"
                  >
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetComposer}
                    className="min-h-[44px] rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-semibold text-[#4A4752] transition-colors hover:bg-[#E5E0D6] hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:bg-[#34313A] dark:hover:text-[#F7F6F2] cursor-pointer"
                  >
                    {t.adminCancelEdit}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-semibold text-white transition-all hover:brightness-110 disabled:opacity-55 cursor-pointer"
                  >
                    <Send size={15} />
                    <span>
                      {editingPhotoId
                        ? isSubmitting
                          ? t.communitySavingEdit
                          : t.communitySaveEditBtn
                        : isSubmitting
                          ? t.communitySubmitting
                          : t.communitySubmitBtn}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* User's own queued/pending/rejected submissions */}
        {(queuedSubmissions.length > 0 || pendingOrRejectedMine.length > 0) && (
          <section className="mb-6">
            <h2 className="mb-2.5 text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
              {t.communityMySubmissions}
            </h2>
            <div className="space-y-2.5">
              {queuedSubmissions.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5BD0F] bg-[#FFF7DF] p-3 dark:border-[#f3cf1f]/40 dark:bg-[#1F1E22]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-[#EFECE6] dark:bg-[#28262C]">
                      <ResilientImage
                        src={item.imageDataUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                        retryLabel={t.retryLabel}
                        errorLabel={t.imageLoadError}
                        compact
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[#785C00] dark:text-[#f3cf1f]">
                        <CloudOff size={12} className="text-[#9E7B00] dark:text-[#f3cf1f]" />
                        <span>{t.communityQueuedOffline}</span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteQueued(item.id)}
                    aria-label={t.deleteComment}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}

              {pendingOrRejectedMine.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E2DFE7] bg-white p-3 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-[#EFECE6] dark:bg-[#28262C]">
                      <ResilientImage
                        src={item.imageDataUrl}
                        alt={item.title}
                        className="h-full w-full object-cover"
                        retryLabel={t.retryLabel}
                        errorLabel={t.imageLoadError}
                        compact
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold">
                        {item.status === 'pending' ? (
                          <span className="inline-flex items-center gap-1 text-[#9E7B00] dark:text-[#f3cf1f]">
                            <Clock size={12} className="text-[#9E7B00] dark:text-[#f3cf1f]" /> {t.communityStatusPending}
                          </span>
                        ) : (
                          <span className="text-red-600 dark:text-red-400">
                            {t.communityStatusRejected}
                            {item.rejectionReason ? `: ${item.rejectionReason}` : ''}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {item.status !== 'rejected' && (
                      <button
                        type="button"
                        onClick={() => handleStartEditPhoto(item)}
                        aria-label={t.communityEditPost}
                        title={t.communityEditPost}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-[#6F6A7A] hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#948F9E] dark:hover:bg-[#28262C] dark:hover:text-[#f3cf1f] cursor-pointer"
                      >
                        <Pencil size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteSubmission(item.id)}
                      aria-label={t.deleteComment}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Search + Peru / Cities + Category Filter Strip */}
        <div className="mb-5 flex flex-col gap-2.5">
          <div className="relative">
            <Search
              size={17}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#6F6A7A] dark:text-[#948F9E]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.communitySearchPlaceholder}
              className="w-full rounded-2xl border border-[#E2DFE7] bg-white py-3 pr-10 pl-10 text-sm text-[#161517] shadow-[0_6px_20px_rgba(22,21,23,0.06)] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_8px_24px_rgba(0,0,0,0.32)] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1 text-[#6F6A7A] hover:bg-[#EFECE6] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCityFilter('all')}
              className={`min-h-[38px] shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                cityFilter === 'all'
                  ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                  : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/60 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
              }`}
            >
              {t.communityFilterAllPeru}
            </button>

            {allCities.map((city) => {
              const active = cityFilter === city.id;
              return (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => {
                    setCityFilter(city.id);
                    onSelectCity?.(city.id);
                  }}
                  className={`flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                      : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/60 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                  }`}
                >
                  <MapPin
                    size={12}
                    className={active ? 'text-white' : 'text-[#FF5412] dark:text-[#f3cf1f]'}
                  />
                  <span>{city.shortName}</span>
                </button>
              );
            })}
          </div>

          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            {(
              ['all', 'viewpoint', 'nature', 'culture', 'religious'] as const
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] shrink-0 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#f3cf1f] text-[#161517]'
                    : 'border border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/60 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                }`}
              >
                {cat === 'all' ? t.communityCatAll : categoryLabels[cat]}
              </button>
            ))}
          </div>
        </div>

        {/* Social Photo Feed */}
        {loadingFeed ? (
          <div className="rounded-2xl border border-[#E2DFE7] bg-white p-10 text-center text-sm text-[#6F6A7A] shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#948F9E] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            {t.loading360}
          </div>
        ) : feedError && approvedPhotos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-8 text-center shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            <WifiOff size={32} className="text-[#FF5412] dark:text-[#f3cf1f]" />
            <div>
              <p className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.dataLoadError}
              </p>
              <p className="mt-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                {t.offlineRetryHint}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFeedRetryTick((n) => n + 1)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white transition-all hover:brightness-110 cursor-pointer"
            >
              <RefreshCw size={14} />
              <span>{t.retryLabel}</span>
            </button>
          </div>
        ) : filteredPhotos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-10 text-center text-sm text-[#4A4752] shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            <p>{t.communityEmpty}</p>
            {(cityFilter !== 'all' || categoryFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setCityFilter('all');
                  setCategoryFilter('all');
                  setSearchQuery('');
                }}
                className="rounded-xl bg-[#f3cf1f] px-4 py-2 text-xs font-bold text-[#161517] hover:bg-[#DFBC12] cursor-pointer"
              >
                {t.resetFiltersBtn}
              </button>
            )}
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {visiblePhotos.map((item) => {
              const canDeletePost = Boolean(
                isAdmin || (user && user.uid === item.authorUid)
              );
              const isConfirmingDelete = confirmDeleteId === item.id;
              const postLikes = likesByPhoto[item.id] ?? [];
              const postComments = commentsByPhoto[item.id] ?? [];
              const isLikedByMe = Boolean(
                user && postLikes.some((l) => l.uid === user.uid)
              );
              const isCommentsOpen = Boolean(openCommentsIds[item.id]);
              const draftText = commentDrafts[item.id] ?? '';
              const draftErr = commentErrors[item.id];
              const hasPinnedCoords =
                typeof item.latitude === 'number' &&
                typeof item.longitude === 'number';

              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-[#E2DFE7] bg-white shadow-[0_6px_20px_rgba(22,21,23,0.06)] transition-colors hover:border-[#FF5412]/60 dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_8px_24px_rgba(0,0,0,0.35)] dark:hover:border-[#f3cf1f]/60"
                >
                  {/* Card Author Header */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {item.authorPhoto ? (
                        <img
                          src={item.authorPhoto}
                          alt={item.authorName}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5BD0F] bg-[#FFF7DF] text-xs font-bold text-[#785C00] dark:border-[#f3cf1f]/40 dark:bg-[#28262C] dark:text-[#f3cf1f]">
                          {item.authorName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                          {item.authorName}
                        </p>
                        <div className="flex items-center gap-1 truncate text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                          {hasPinnedCoords ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLocationViewerTarget({
                                  title: item.title,
                                  locationName: item.locationName,
                                  latitude: item.latitude as number,
                                  longitude: item.longitude as number,
                                })
                              }
                              title={t.communityLocationTapHint}
                              className="inline-flex min-w-0 items-center gap-1 truncate font-semibold text-[#D92D4C] underline-offset-2 hover:underline dark:text-[#f3cf1f] cursor-pointer"
                            >
                              <MapPin size={11} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
                              <span className="truncate">{item.locationName}</span>
                            </button>
                          ) : (
                            <span className="inline-flex min-w-0 items-center gap-1 truncate">
                              <MapPin size={11} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
                              <span className="truncate">{item.locationName}</span>
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{formatDate(item.createdAtMs, lang)}</span>
                        </div>
                      </div>
                    </div>

                    {canDeletePost &&
                      (isConfirmingDelete ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void handleDeleteSubmission(item.id);
                            }}
                            className="min-h-[34px] rounded-lg bg-red-600 px-2.5 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                          >
                            {t.communityDeletePost}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            aria-label={t.adminCancelEdit}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E2DFE7] bg-[#EFECE6] text-[#4A4752] hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:bg-[#34313A] cursor-pointer"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1">
                          {(isAdmin || (user && user.uid === item.authorUid && item.status !== 'rejected')) && (
                            <button
                              type="button"
                              onClick={() => handleStartEditPhoto(item)}
                              aria-label={t.communityEditPost}
                              title={t.communityEditPost}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6F6A7A] transition-colors hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#948F9E] dark:hover:bg-[#28262C] dark:hover:text-[#f3cf1f] cursor-pointer"
                            >
                              <Pencil size={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={t.communityDeletePost}
                            title={t.communityDeletePost}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6F6A7A] transition-colors hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                  </div>

                  {/* Photo Frame */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      setViewerItem({
                        title: item.title,
                        subtitle: `${item.locationName} · ${categoryLabels[item.category]}`,
                        description: item.description,
                        imageUrl: item.imageDataUrl,
                        authorName: item.authorName,
                        authorPhoto: item.authorPhoto,
                        is360: item.is360,
                      })
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setViewerItem({
                          title: item.title,
                          subtitle: `${item.locationName} · ${categoryLabels[item.category]}`,
                          description: item.description,
                          imageUrl: item.imageDataUrl,
                          authorName: item.authorName,
                          authorPhoto: item.authorPhoto,
                          is360: item.is360,
                        });
                      }
                    }}
                    className="group relative block h-64 w-full overflow-hidden bg-[#161517] text-left cursor-pointer"
                  >
                    <ResilientImage
                      src={item.imageDataUrl}
                      alt={item.title}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      retryLabel={t.retryLabel}
                      errorLabel={t.imageLoadError}
                      insideInteractive
                    />
                    {item.is360 && (
                      <span className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full border border-[#f3cf1f]/40 bg-[#161517]/85 px-2.5 py-0.5 text-[11px] font-bold text-[#f3cf1f] backdrop-blur-sm">
                        <Compass size={11} />
                        360°
                      </span>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-[#161517]/90 via-[#161517]/40 to-transparent px-4 py-2.5 text-white">
                      <span className="flex items-center gap-1.5 text-xs font-semibold">
                        {item.is360 ? (
                          <Compass size={14} className="text-[#f3cf1f]" />
                        ) : (
                          <Camera size={14} className="text-[#f3cf1f]" />
                        )}
                        {item.is360 ? t.communityOpen360Real : t.communityOpen360}
                      </span>
                    </div>
                  </div>

                  {/* Social Action Strip: Like, Comment, Share */}
                  <div className="flex items-center justify-between gap-1 border-b border-[#ECE8F0] px-3 py-1.5 dark:border-[#2A2830]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={likingPhotoId === item.id}
                        onClick={() => void handleToggleLike(item)}
                        aria-label={isLikedByMe ? t.communityLiked : t.communityLike}
                        className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isLikedByMe
                            ? 'bg-[#F42B6E]/15 text-[#D92D4C] dark:text-[#F42B6E]'
                            : 'text-[#4A4752] hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2]'
                        }`}
                      >
                        <Heart
                          size={17}
                          className={
                            isLikedByMe
                              ? 'text-[#F42B6E]'
                              : 'text-[#4A4752] dark:text-[#C6C2CE]'
                          }
                          fill={isLikedByMe ? '#F42B6E' : 'none'}
                        />
                        <span className="tabular-nums">{postLikes.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsIds((prev) => ({
                            ...prev,
                            [item.id]: !prev[item.id],
                          }))
                        }
                        aria-expanded={isCommentsOpen}
                        aria-label={t.communityCommentsBtn}
                        className={`flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isCommentsOpen
                            ? 'bg-[#FFF7DF] text-[#785C00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]'
                            : 'text-[#4A4752] hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2]'
                        }`}
                      >
                        <MessageCircle
                          size={17}
                          className={
                            isCommentsOpen
                              ? 'text-[#9E7B00] dark:text-[#f3cf1f]'
                              : 'text-[#4A4752] dark:text-[#C6C2CE]'
                          }
                        />
                        <span className="tabular-nums">{postComments.length}</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleSharePhoto(item)}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#4A4752] transition-colors hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2] cursor-pointer"
                    >
                      <Share2 size={16} className="text-[#4A4752] dark:text-[#C6C2CE]" />
                      <span>{t.communityShareBtn}</span>
                    </button>
                  </div>

                  {/* Title, Unboxed Metadata & Caption */}
                  <div className="px-4 py-3.5">
                    <div className="text-xs font-semibold text-[#D92D4C] dark:text-[#f3cf1f]">
                      {categoryLabels[item.category]}
                    </div>
                    <h2 className="font-display mt-0.5 text-lg font-bold leading-snug text-[#161517] dark:text-[#F7F6F2]">
                      {item.title}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                      {item.description}
                    </p>
                  </div>

                  {/* Expandable Inline Comments Thread */}
                  {isCommentsOpen && (
                    <div className="border-t border-[#ECE8F0] bg-[#F7F6F2] px-4 py-3.5 dark:border-[#2A2830] dark:bg-[#161517]/70">
                      {postComments.length === 0 ? (
                        <p className="mb-3 text-xs text-[#6F6A7A] dark:text-[#948F9E]">
                          {t.communityNoComments}
                        </p>
                      ) : (
                        <div className="mb-3 max-h-56 space-y-2.5 overflow-y-auto pr-1">
                          {postComments.map((cmt) => {
                            const canDeleteComment = Boolean(
                              isAdmin || (user && user.uid === cmt.authorUid)
                            );
                            return (
                              <div
                                key={cmt.id}
                                className="flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="flex min-w-0 items-start gap-2">
                                  {cmt.authorPhoto ? (
                                    <img
                                      src={cmt.authorPhoto}
                                      alt={cmt.authorName}
                                      referrerPolicy="no-referrer"
                                      className="mt-0.5 h-6 w-6 shrink-0 rounded-full object-cover"
                                    />
                                  ) : (
                                    <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#E5BD0F] bg-[#FFF7DF] text-[10px] font-bold text-[#785C00] dark:border-[#f3cf1f]/40 dark:bg-[#28262C] dark:text-[#f3cf1f]">
                                      {cmt.authorName.charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="leading-snug text-[#161517] dark:text-[#F7F6F2]">
                                      <span className="mr-1.5 font-bold">
                                        {cmt.authorName}
                                      </span>
                                      <span className="text-[#4A4752] dark:text-[#C6C2CE]">
                                        {cmt.text}
                                      </span>
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-[#6F6A7A] dark:text-[#948F9E]">
                                      {formatDate(cmt.createdAtMs, lang)}
                                    </p>
                                  </div>
                                </div>
                                {canDeleteComment && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteComment(cmt.id)}
                                    aria-label={t.deleteComment}
                                    className="shrink-0 rounded-md p-1 text-[#6F6A7A] hover:bg-red-50 hover:text-red-600 dark:text-[#948F9E] dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {!user ? (
                        <button
                          type="button"
                          onClick={() => void signInWithGoogle()}
                          className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-white px-3 text-xs font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/60 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A] cursor-pointer"
                        >
                          <MessageCircle size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                          <span>{t.communitySignInToInteract}</span>
                        </button>
                      ) : (
                        <form onSubmit={(e) => void handleAddComment(item, e)}>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={400}
                              value={draftText}
                              onChange={(e) => {
                                setCommentDrafts((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }));
                                if (draftErr) {
                                  setCommentErrors((prev) => ({
                                    ...prev,
                                    [item.id]: null,
                                  }));
                                }
                              }}
                              placeholder={t.communityCommentPlaceholder}
                              className="min-w-0 flex-1 rounded-xl border border-[#E2DFE7] bg-white px-3 py-2 text-xs text-[#161517] placeholder:text-[#6F6A7A] focus:border-[#FF5412] focus:outline-none dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:placeholder:text-[#948F9E] dark:focus:border-[#f3cf1f]"
                            />
                            <button
                              type="submit"
                              disabled={
                                submittingCommentId === item.id ||
                                draftText.trim().length === 0
                              }
                              className="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3.5 text-xs font-semibold text-white transition-all hover:brightness-110 disabled:opacity-45 cursor-pointer"
                            >
                              <Send size={13} />
                              <span>{t.communityCommentSend}</span>
                            </button>
                          </div>
                          {draftErr && (
                            <p className="mt-1.5 text-[11px] font-medium text-red-600 dark:text-red-400">
                              {draftErr}
                            </p>
                          )}
                        </form>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          {hasMorePhotos && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((prev) => prev + COMMUNITY_PAGE_SIZE)}
                className="min-h-[44px] rounded-xl border border-[#E2DFE7] bg-white px-6 text-xs font-bold text-[#161517] shadow-xs transition-colors hover:border-[#FF5412]/60 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C] cursor-pointer"
              >
                {t.communityLoadMore} ({filteredPhotos.length - visiblePhotos.length})
              </button>
            </div>
          )}
          </>
        )}
      </div>

      <PanoramicCameraModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onCaptured={(result) => {
          setCapturedMedia(result);
          setShowCameraModal(false);
          setShowComposer(true);
        }}
        lang={lang}
      />

      <PanoramaModal
        item={viewerItem}
        onClose={() => setViewerItem(null)}
        lang={lang}
      />

      <CommunityLocationViewerModal
        target={locationViewerTarget}
        onClose={() => setLocationViewerTarget(null)}
        closeLabel={t.closeLabel}
        directionsLabel={t.directions}
        coordsLabel={t.communityLocationModalCoords}
      />

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 w-[90%] max-w-md -translate-x-1/2 rounded-xl border border-[#E5BD0F] bg-white/95 px-4 py-3 text-center text-xs font-semibold text-[#161517] shadow-xl backdrop-blur-md dark:border-[#f3cf1f]/40 dark:bg-[#1F1E22]/95 dark:text-[#F7F6F2]"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
