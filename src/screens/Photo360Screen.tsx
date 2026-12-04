import {
  ArrowLeft,
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Footprints,
  Heart,
  Loader2,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  MoreVertical,
  Navigation,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Share2,
  Sparkles,
  Square,
  Store,
  Sun,
  Volume2,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LocationMap } from '../components/LocationMap';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { PanoramaViewer } from '../components/PanoramaViewer';
import { PlaceComments } from '../components/PlaceComments';
import { PlaceRatingCard } from '../components/PlaceRatingCard';
import { QRCodeModal } from '../components/QRCodeModal';
import { useAuth } from '../context/AuthContext';
import { getCityById, useAllCities } from '../data/cities';
import { extractGoogleMapsEmbedSrc, getCoordinates, getPlaceText } from '../data/places';
import { db } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { trackVisit } from '../utils/analytics';
import { pushUserProgressToCloud } from '../utils/cloudSync';
import {
  formatDistanceCompact,
  haversineKm,
  useAllPlaces,
} from '../utils/customPlaces';
import {
  getCachedAudioBlob,
  loadBusinessesCache,
  saveCachedAudioBlob,
} from '../utils/offlineCache';
import {
  BusinessRecord,
  mapBusinessDoc,
  parseBusinessPlanTier,
} from '../utils/businesses';
import {
  isPlaceSaved,
  isPlaceVisited,
  STORAGE_UPDATED_EVENT,
  toggleSavedPlace,
  toggleVisitedPlace,
} from '../utils/storage';

type Photo360ScreenProps = {
  placeId: string;
  onBack: () => void;
  onSelectPlace: (placeId: string) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  isTourActive: boolean;
  onSetTourActive: (active: boolean) => void;
};

const TOUR_SECONDS_PER_STOP = 18;
const LOW_DATA_STORAGE_KEY = 'motupe360_low_data_mode';

function getInitialLowDataMode(): boolean {
  try {
    const saved = window.localStorage.getItem(LOW_DATA_STORAGE_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    if (nav.connection?.saveData) return true;
    if (nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g') {
      return true;
    }
  } catch {
    // ignore storage/network api errors
  }
  return false;
}

function pickPreferredVoice(lang: Language): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const preferredLangs =
    lang === 'en'
      ? ['en-US', 'en-GB', 'en']
      : ['es-PE', 'es-419', 'es-MX', 'es-ES', 'es'];

  for (const tag of preferredLangs) {
    const match = voices.find((v) =>
      v.lang.toLowerCase().startsWith(tag.toLowerCase())
    );
    if (match) return match;
  }
  return null;
}

export const Photo360Screen: React.FC<Photo360ScreenProps> = ({
  placeId,
  onBack,
  onSelectPlace,
  lang,
  onChangeLang,
  isTourActive,
  onSetTourActive,
}) => {
  const { allPlaces, loadingCustom } = useAllPlaces();
  const { allCities } = useAllCities();

  const place = useMemo(
    () => allPlaces.find((p) => p.id === placeId),
    [allPlaces, placeId]
  );
  const placeCityId = place?.cityId || 'motupe';
  const placeCity = useMemo(
    () => allCities.find((c) => c.id === placeCityId) ?? getCityById(placeCityId),
    [allCities, placeCityId]
  );
  const cityPlaces = useMemo(
    () => allPlaces.filter((p) => (p.cityId || 'motupe') === placeCityId),
    [allPlaces, placeCityId]
  );
  const placeIndex = useMemo(
    () => cityPlaces.findIndex((p) => p.id === placeId),
    [cityPlaces, placeId]
  );
  const coordinates = useMemo(() => getCoordinates(place?.link), [place]);
  const googleMapsEmbedSrc = useMemo(
    () =>
      place?.sourceType === 'google_maps'
        ? extractGoogleMapsEmbedSrc(place.googleMapsEmbedUrl || place.link)
        : null,
    [place]
  );
  const externalAuthor = useMemo(() => {
    const raw = place?.author?.trim();
    if (!raw || raw === 'Junior Mattos' || raw === 'Perú en 360°') return null;
    return raw;
  }, [place?.author]);

  const prevPlace = useMemo(
    () =>
      placeIndex >= 0 && cityPlaces.length > 0
        ? cityPlaces[(placeIndex - 1 + cityPlaces.length) % cityPlaces.length]
        : null,
    [cityPlaces, placeIndex]
  );
  const nextPlace = useMemo(
    () =>
      placeIndex >= 0 && cityPlaces.length > 0
        ? cityPlaces[(placeIndex + 1) % cityPlaces.length]
        : null,
    [cityPlaces, placeIndex]
  );

  const [isSaved, setIsSaved] = useState(false);
  const [isVisited, setIsVisited] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showInfoMenu, setShowInfoMenu] = useState(false);
  const [showQRModal, setShowQRModal] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPausedSpeech, setIsPausedSpeech] = useState(false);
  const [showScriptDrawer, setShowScriptDrawer] = useState(false);
  const [tourSecondsLeft, setTourSecondsLeft] = useState(TOUR_SECONDS_PER_STOP);
  const [touristBusinesses, setTouristBusinesses] = useState<BusinessRecord[]>([]);
  const [bizViewerItem, setBizViewerItem] = useState<PanoramaModalItem | null>(null);
  const [lowDataMode, setLowDataMode] = useState<boolean>(() => getInitialLowDataMode());

  const { user } = useAuth();
  const t = uiText[lang];

  const handleToggleLowDataMode = useCallback(() => {
    setLowDataMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(LOW_DATA_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const nearby360Places = useMemo(() => {
    if (!place || !coordinates) return [];
    return cityPlaces
      .filter((p) => p.id !== place.id)
      .map((p) => {
        const coords = getCoordinates(p.link);
        const distKm = coords ? haversineKm(coordinates, coords) : 999;
        return { place: p, distKm };
      })
      .filter((entry) => entry.distKm < 900)
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 2);
  }, [cityPlaces, place, coordinates]);

  useEffect(() => {
    let active = true;
    void loadBusinessesCache().then((cached) => {
      if (active && cached.length > 0) {
        const now = Date.now();
        setTouristBusinesses((prev) =>
          prev.length > 0
            ? prev
            : cached
                .filter(
                  (b) =>
                    b.membershipExpiresAtMs > now &&
                    parseBusinessPlanTier(b.planTier) === 'tourist'
                )
                .map((b) => ({
                  ...b,
                  planTier: parseBusinessPlanTier(b.planTier),
                  is360: typeof b.is360 === 'boolean' ? b.is360 : true,
                }))
        );
      }
    });

    const q = query(collection(db, 'businesses'), where('status', '==', 'active'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        setTouristBusinesses(
          snap.docs
            .map(mapBusinessDoc)
            .filter(
              (b) => b.membershipExpiresAtMs > now && b.planTier === 'tourist'
            )
        );
      },
      () => {
        // fallback to offline cache
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const nearbyTouristBusinesses = useMemo(() => {
    const baseCoords = coordinates ?? placeCity.center;
    return touristBusinesses
      .filter((biz) => (biz.cityId || 'motupe') === placeCityId)
      .map((biz) => ({
        biz,
        distKm: haversineKm(baseCoords, {
          latitude: biz.latitude,
          longitude: biz.longitude,
        }),
      }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 3);
  }, [touristBusinesses, coordinates, placeCity.center, placeCityId]);
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const audioSupported =
    speechSupported || typeof Audio !== 'undefined';

  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const audioRequestIdRef = useRef(0);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioSourceKind, setAudioSourceKind] = useState<'ai' | 'device' | null>(null);

  const stopAllAudio = useCallback(() => {
    audioRequestIdRef.current += 1;
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current.onended = null;
      audioElementRef.current.onerror = null;
      audioElementRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    if (speechSupported) {
      window.speechSynthesis.cancel();
    }
    setLoadingAudio(false);
    setIsSpeaking(false);
    setIsPausedSpeech(false);
    setAudioSourceKind(null);
  }, [speechSupported]);

  const speakWithDeviceSpeech = useCallback(
    (script: string, requestId: number) => {
      if (!speechSupported || requestId !== audioRequestIdRef.current) {
        setLoadingAudio(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(script);
      utterance.lang = lang === 'en' ? 'en-US' : 'es-PE';
      const voice = pickPreferredVoice(lang);
      if (voice) utterance.voice = voice;
      utterance.rate = 0.96;
      utterance.onend = () => {
        setIsSpeaking(false);
        setIsPausedSpeech(false);
        setAudioSourceKind(null);
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        setIsPausedSpeech(false);
        setAudioSourceKind(null);
      };
      setLoadingAudio(false);
      setAudioSourceKind('device');
      setIsSpeaking(true);
      setIsPausedSpeech(false);
      window.speechSynthesis.speak(utterance);
    },
    [lang, speechSupported]
  );

  const speakPlace = useCallback(
    (targetName: string, targetDesc: string, extraHint?: string) => {
      stopAllAudio();
      const requestId = audioRequestIdRef.current;
      const script = extraHint
        ? `${targetName}. ${targetDesc} ${extraHint}`
        : `${targetName}. ${targetDesc}`;

      const playWavBlob = async (blob: Blob): Promise<boolean> => {
        if (requestId !== audioRequestIdRef.current || typeof Audio === 'undefined') {
          return false;
        }
        const objUrl = URL.createObjectURL(blob);
        audioObjectUrlRef.current = objUrl;
        const audio = new Audio(objUrl);
        audioElementRef.current = audio;
        audio.onended = () => {
          stopAllAudio();
        };
        audio.onerror = () => {
          stopAllAudio();
        };
        try {
          await audio.play();
          if (requestId !== audioRequestIdRef.current) {
            stopAllAudio();
            return false;
          }
          setLoadingAudio(false);
          setAudioSourceKind('ai');
          setIsSpeaking(true);
          setIsPausedSpeech(false);
          return true;
        } catch {
          return false;
        }
      };

      const cacheKey = `tts_v1_${place?.id || 'custom'}_${lang}_${targetName.slice(0, 32)}`;

      void (async () => {
        try {
          const cachedBlob = await getCachedAudioBlob(cacheKey);
          if (requestId !== audioRequestIdRef.current) return;
          if (cachedBlob && (await playWavBlob(cachedBlob))) {
            return;
          }

          if (navigator.onLine) {
            setLoadingAudio(true);
            const response = await fetch('/api/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: script,
                lang,
                placeId: place?.id || '',
              }),
              signal: AbortSignal.timeout(18000),
            });

            if (requestId !== audioRequestIdRef.current) return;

            if (response.ok) {
              const payload = (await response.json()) as {
                audioBase64?: string;
                mimeType?: string;
              };
              if (payload.audioBase64) {
                const binary = window.atob(payload.audioBase64);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i += 1) {
                  bytes[i] = binary.charCodeAt(i);
                }
                const wavBlob = new Blob([bytes], {
                  type: payload.mimeType || 'audio/wav',
                });
                void saveCachedAudioBlob(cacheKey, wavBlob);
                if (await playWavBlob(wavBlob)) {
                  return;
                }
              }
            }
          }
        } catch {
          // fallback seamlessly to browser speech synthesis
        }

        speakWithDeviceSpeech(script, requestId);
      })();
    },
    [lang, place?.id, speakWithDeviceSpeech, stopAllAudio]
  );

  useEffect(() => {
    if (!place) return;
    setIsSaved(isPlaceSaved(place.id));
    setIsVisited(isPlaceVisited(place.id));
    setShowInfoMenu(false);
    setTourSecondsLeft(TOUR_SECONDS_PER_STOP);

    stopAllAudio();

    if (isTourActive) {
      const text = getPlaceText(place, lang);
      speakPlace(text.name, text.descriptionLong);
    }
  }, [place, isTourActive, lang, stopAllAudio, speakPlace]);

  useEffect(() => {
    if (!place) return;
    const syncLocal = () => {
      setIsSaved(isPlaceSaved(place.id));
      setIsVisited(isPlaceVisited(place.id));
    };
    window.addEventListener(STORAGE_UPDATED_EVENT, syncLocal);
    return () => window.removeEventListener(STORAGE_UPDATED_EVENT, syncLocal);
  }, [place]);

  useEffect(() => {
    return () => {
      stopAllAudio();
    };
  }, [stopAllAudio]);

  useEffect(() => {
    if (!isTourActive || !nextPlace) return;
    const interval = window.setInterval(() => {
      setTourSecondsLeft((prev) => {
        if (prev <= 1) {
          onSelectPlace(nextPlace.id);
          return TOUR_SECONDS_PER_STOP;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isTourActive, nextPlace, onSelectPlace]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (!place) return;
    const loc = getPlaceText(place, lang);
    const prevTitle = document.title;
    const resolveAbsUrl = (path: string) => {
      if (/^https?:\/\//i.test(path) || path.startsWith('data:')) return path;
      try {
        return new URL(path, window.location.origin).href;
      } catch {
        return path;
      }
    };
    const setMeta = (attr: 'name' | 'property', key: string, value: string) => {
      const el = document.querySelector(`meta[${attr}="${key}"]`);
      if (el) el.setAttribute('content', value);
    };

    const pageTitle = `${loc.name} · ${placeCity.name} | Perú en 360°`;
    const absImage = resolveAbsUrl(place.thumbnail);
    const absUrl = `${window.location.origin}/share/place/${encodeURIComponent(place.id)}`;
    document.title = pageTitle;
    setMeta('name', 'description', loc.description);
    setMeta('property', 'og:url', absUrl);
    setMeta('property', 'og:title', pageTitle);
    setMeta('property', 'og:description', loc.description);
    setMeta('property', 'og:image', absImage);
    setMeta('property', 'og:image:secure_url', absImage);
    setMeta('name', 'twitter:title', pageTitle);
    setMeta('name', 'twitter:description', loc.description);
    setMeta('name', 'twitter:image', absImage);

    return () => {
      document.title = prevTitle;
      const defaultTitle = 'Perú en 360° – Descubre el Perú en Recorridos 360°';
      const defaultDesc =
        'Explora los lugares turísticos e históricos de Motupe, Lambayeque y el Perú con fotografías panorámicas 360°, mapas interactivos y audioguía.';
      const defaultImg = resolveAbsUrl('/assets/thumbnails/plaza_frontis_iglesia.png');
      setMeta('name', 'description', defaultDesc);
      setMeta('property', 'og:url', `${window.location.origin}/`);
      setMeta('property', 'og:title', defaultTitle);
      setMeta('property', 'og:description', defaultDesc);
      setMeta('property', 'og:image', defaultImg);
      setMeta('property', 'og:image:secure_url', defaultImg);
      setMeta('name', 'twitter:title', defaultTitle);
      setMeta('name', 'twitter:description', defaultDesc);
      setMeta('name', 'twitter:image', defaultImg);
    };
  }, [place, placeCity.name, lang]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  if (!place && loadingCustom) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F6F2] px-4 text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#FF5412] border-t-transparent dark:border-[#f3cf1f] dark:border-t-transparent" />
        <p className="mt-3 text-sm font-medium text-[#4A4752] dark:text-[#C6C2CE]">{t.loading360}</p>
      </div>
    );
  }

  if (!place || !coordinates) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F6F2] px-4 text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2]">
        <div className="w-full max-w-sm rounded-2xl border border-[#E2DFE7] bg-white p-6 text-center shadow-[0_10px_28px_rgba(22,21,23,0.08)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
          <p className="text-base font-medium text-[#4A4752] dark:text-[#C6C2CE]">{t.placeNotFound}</p>
          <button
            type="button"
            onClick={() => {
              onSetTourActive(false);
              onBack();
            }}
            className="mt-4 min-h-[44px] rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-6 text-sm font-bold text-white transition-all hover:brightness-110 cursor-pointer"
          >
            {t.back}
          </button>
        </div>
      </div>
    );
  }

  const localized = getPlaceText(place, lang);
  const directUrl = `${window.location.origin}/share/place/${encodeURIComponent(place.id)}`;
  const audioScriptText = `${localized.descriptionLong} ${
    lang === 'en'
      ? `Recommended time: ${localized.duration}. Best time: ${localized.bestTime}.`
      : `Duración recomendada: ${localized.duration}. Mejor horario: ${localized.bestTime}.`
  }`;

  const handleSaveFavorite = () => {
    const savedNow = toggleSavedPlace({
      id: place.id,
      name: place.name,
      thumbnail: place.thumbnail,
    });
    setIsSaved(savedNow);
    showToast(savedNow ? t.toastSaved : t.toastRemoved);
    if (user?.emailVerified) {
      void pushUserProgressToCloud(user.uid).catch((err) => console.warn(err));
    }
  };

  const handleToggleVisited = () => {
    const visitedNow = toggleVisitedPlace(place.id);
    setIsVisited(visitedNow);
    showToast(visitedNow ? t.toastVisitedAdded : t.toastVisitedRemoved);
    if (user?.emailVerified) {
      void pushUserProgressToCloud(user.uid).catch((err) => console.warn(err));
    }
  };

  const handleShare = async () => {
    const shareText = `${t.shareMessagePrefix}: ${localized.name}!`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${localized.name} – Perú en 360°`,
          text: shareText,
          url: directUrl,
        });
        return;
      } catch {
        // user cancelled or share unavailable; fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} ${directUrl}`);
      showToast(t.toastLinkCopied);
    } catch {
      showToast(t.toastShareError);
    }
  };

  const handleToggleAudioGuide = () => {
    if (loadingAudio) {
      stopAllAudio();
      return;
    }
    if (!audioSupported) {
      setShowScriptDrawer(true);
      return;
    }
    if (isSpeaking && !isPausedSpeech) {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      } else if (speechSupported) {
        window.speechSynthesis.pause();
      }
      setIsPausedSpeech(true);
      return;
    }
    if (isSpeaking && isPausedSpeech) {
      if (audioElementRef.current) {
        void audioElementRef.current.play();
      } else if (speechSupported) {
        window.speechSynthesis.resume();
      }
      setIsPausedSpeech(false);
      return;
    }
    const extra =
      lang === 'en'
        ? `Recommended time: ${localized.duration}. Best time: ${localized.bestTime}.`
        : `Duración recomendada: ${localized.duration}. Mejor horario: ${localized.bestTime}.`;
    speakPlace(localized.name, localized.descriptionLong, extra);
  };

  const handleRestartAudioGuide = () => {
    if (!audioSupported) return;
    const extra =
      lang === 'en'
        ? `Recommended time: ${localized.duration}. Best time: ${localized.bestTime}.`
        : `Duración recomendada: ${localized.duration}. Mejor horario: ${localized.bestTime}.`;
    speakPlace(localized.name, localized.descriptionLong, extra);
  };

  const handleStopAudioGuide = () => {
    stopAllAudio();
  };

  const handleToggleTour = () => {
    if (isTourActive) {
      onSetTourActive(false);
      handleStopAudioGuide();
    } else {
      setTourSecondsLeft(TOUR_SECONDS_PER_STOP);
      onSetTourActive(true);
    }
  };

  const googleMapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${coordinates.latitude},${coordinates.longitude}`;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#F7F6F2] text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2]">
      {/* 360 Panorama Viewer Container */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 h-[100dvh] bg-[#161517] touch-none overscroll-contain'
            : 'relative h-[56dvh] min-h-[300px] w-full bg-[#161517] touch-none overscroll-contain'
        }
      >
        {googleMapsEmbedSrc ? (
          <iframe
            src={googleMapsEmbedSrc}
            title={localized.name}
            className="h-full w-full border-0"
            allowFullScreen
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <PanoramaViewer
            imageUrl={place.panoramaImage}
            previewUrl={place.previewImage}
            thumbnailUrl={place.thumbnail}
            alt={localized.name}
            isFullscreen={isFullscreen}
            hotspots={place.hotspots}
            lang={lang}
            externalAutoRotate={isTourActive}
            lowDataMode={lowDataMode}
            onToggleLowDataMode={handleToggleLowDataMode}
          />
        )}

        {/* Floating Glassmorphic Top Overlay Header */}
        <div className="pointer-events-none absolute top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-[max(1rem,env(safe-area-inset-left))] z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSetTourActive(false);
                onBack();
              }}
              aria-label={t.back}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#34313A] bg-[#161517]/80 px-3.5 text-xs font-bold text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
            >
              <ArrowLeft size={15} />
              <span>{t.back}</span>
            </button>

            <div className="hidden min-w-0 items-center gap-2 rounded-2xl border border-[#34313A] bg-[#161517]/75 py-1 pl-1 pr-3 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md sm:flex">
              <div className="h-8 w-8 shrink-0 rounded-full bg-gradient-to-tr from-[#FF5412] via-[#F42B6E] to-[#f3cf1f] p-[1.5px] shadow-xs">
                <img
                  src="/assets/logo_junior_mattos.png"
                  alt={externalAuthor || 'Junior Mattos'}
                  className="h-full w-full rounded-full bg-white object-contain p-0.5"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[9px] font-bold tracking-[0.14em] text-[#f3cf1f] uppercase leading-none">
                  {externalAuthor
                    ? googleMapsEmbedSrc
                      ? lang === 'en'
                        ? '360° Credit · Google Maps'
                        : 'Crédito 360° · Google Maps'
                      : lang === 'en'
                        ? '360° Credit'
                        : 'Crédito 360°'
                    : lang === 'en'
                      ? 'App created by'
                      : 'App creada por'}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-xs font-extrabold tracking-wide text-white leading-tight">
                  {externalAuthor && place.authorUrl ? (
                    <a
                      href={place.authorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate underline-offset-2 hover:underline"
                    >
                      {externalAuthor}
                    </a>
                  ) : (
                    <span className="truncate">{externalAuthor || 'Junior Mattos'}</span>
                  )}
                  <BadgeCheck size={13} className="shrink-0 text-[#f3cf1f]" />
                </div>
              </div>
            </div>
          </div>

          <div className="pointer-events-auto relative flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTour}
              className={`flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-bold backdrop-blur-md transition-all cursor-pointer ${
                isTourActive
                  ? 'border-[#F42B6E]/60 bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                  : 'border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22]'
              }`}
            >
              {isTourActive ? <Pause size={14} /> : <Play size={14} className="text-[#f3cf1f]" />}
              <span className="hidden sm:inline">
                {isTourActive ? t.tourStop : t.tourStart}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeLang(lang === 'es' ? 'en' : 'es')}
              className="flex h-10 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 px-3 text-xs font-bold text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
            >
              {lang.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setShowInfoMenu((prev) => !prev)}
              aria-label="Más opciones"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
            >
              <MoreVertical size={18} />
            </button>

            {showInfoMenu && (
              <div className="absolute top-11 right-0 w-52 rounded-2xl border border-[#34313A] bg-[#1F1E22]/95 p-2 text-sm text-[#F7F6F2] shadow-[0_14px_34px_rgba(0,0,0,0.55)] backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    handleSaveFavorite();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#28262C] cursor-pointer"
                >
                  <Heart
                    size={16}
                    className={isSaved ? 'text-[#F42B6E]' : 'text-[#C6C2CE]'}
                    fill={isSaved ? '#F42B6E' : 'none'}
                  />
                  <span>{isSaved ? t.menuUnsave : t.menuSave}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    void handleShare();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#28262C] cursor-pointer"
                >
                  <Share2 size={16} className="text-[#f3cf1f]" />
                  <span>{t.menuShare}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    setShowQRModal(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#28262C] cursor-pointer"
                >
                  <QrCode size={16} className="text-[#f3cf1f]" />
                  <span>{t.menuQR}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Compact Creator Credit Chip */}
        {externalAuthor && !isTourActive && (
          <div className="pointer-events-auto absolute top-16 left-[max(1rem,env(safe-area-inset-left))] z-20 flex max-w-[calc(100%-5rem)] items-center gap-1.5 rounded-full border border-[#34313A] bg-[#161517]/80 px-3 py-1 text-[11px] font-bold text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md sm:hidden">
            <BadgeCheck size={13} className="shrink-0 text-[#f3cf1f]" />
            <span className="text-[#f3cf1f]">
              {lang === 'en' ? '360° by' : '360° por'}
            </span>
            {place.authorUrl ? (
              <a
                href={place.authorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate underline-offset-2 hover:underline"
              >
                {externalAuthor}
              </a>
            ) : (
              <span className="truncate">{externalAuthor}</span>
            )}
          </div>
        )}

        {/* Active Guided Tour Banner */}
        {isTourActive && nextPlace && (
          <div className="absolute top-16 left-4 z-20 flex items-center gap-2 rounded-full border border-[#34313A] bg-[#161517]/85 px-3.5 py-1.5 text-xs text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#f3cf1f]" />
            <span>
              {t.tourActiveBanner} <strong className="tabular-nums text-[#f3cf1f]">{tourSecondsLeft}s</strong>
            </span>
            <button
              type="button"
              onClick={() => onSelectPlace(nextPlace.id)}
              className="ml-1 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-2.5 py-0.5 text-[11px] font-bold text-white hover:brightness-110 cursor-pointer"
            >
              {t.tourNextNow}
            </button>
          </div>
        )}

        {/* Fullscreen Glassmorphic Bottom Title Panel vs Normal Fullscreen Toggle */}
        {isFullscreen ? (
          <div className="pointer-events-none absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] z-20 flex items-center justify-between gap-3">
            <div className="pointer-events-auto min-w-0 flex-1 rounded-2xl border border-[#34313A] bg-[#161517]/80 px-4 py-3 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md">
              <h2 className="font-display truncate text-base font-bold text-white sm:text-lg">
                {localized.name}
              </h2>
              <p className="text-xs text-[#f3cf1f]">
                {placeCity.name}, {placeCity.department}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              aria-label="Salir de pantalla completa"
              className="pointer-events-auto flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-white backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
            >
              <Minimize2 size={22} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            aria-label="Pantalla completa"
            className="absolute bottom-4 right-4 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-white backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
          >
            <Maximize2 size={22} />
          </button>
        )}
      </div>

      {/* Scrollable Place Details */}
      {!isFullscreen && (
        <div className="mx-auto w-full max-w-4xl flex-1 pb-12">
          {/* Quick Key Locations Jump Bar */}
          {cityPlaces.length > 1 && (
            <div className="border-b border-[#ECE8F0] bg-[#F7F6F2] px-4 py-3 dark:border-[#2A2830] dark:bg-[#161517] sm:px-6">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#4A4752] uppercase dark:text-[#C6C2CE]">
                  <Compass size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  <span>{t.quickAccessTitle} · {placeCity.shortName}</span>
                </div>
                <span className="text-[11px] font-bold tabular-nums text-[#6F6A7A] dark:text-[#948F9E]">
                  {placeIndex + 1} / {cityPlaces.length}
                </span>
              </div>
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                {cityPlaces.map((item) => {
                  const isCurrent = item.id === place.id;
                  const itemText = getPlaceText(item, lang);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectPlace(item.id)}
                      className={`flex shrink-0 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-xs font-semibold transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-[#f3cf1f] bg-[#f3cf1f] font-bold text-[#161517]'
                          : 'border-[#E2DFE7] bg-white text-[#4A4752] hover:border-[#FF5412]/60 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
                      }`}
                    >
                      <img
                        src={item.thumbnail}
                        alt={itemText.name}
                        className="h-6 w-6 shrink-0 rounded-full object-cover"
                      />
                      <span className="max-w-[140px] truncate">{itemText.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Previous / Next Place Bar */}
          {prevPlace && nextPlace && cityPlaces.length > 1 && (
            <div className="flex items-center justify-between border-b border-[#ECE8F0] bg-white px-4 py-2.5 text-xs dark:border-[#2A2830] dark:bg-[#1F1E22] sm:px-6">
              <button
                type="button"
                onClick={() => onSelectPlace(prevPlace.id)}
                className="flex max-w-[46%] items-center gap-1 font-semibold text-[#4A4752] transition-colors hover:text-[#FF5412] dark:text-[#C6C2CE] dark:hover:text-[#f3cf1f] cursor-pointer"
              >
                <ChevronLeft size={16} className="shrink-0" />
                <span className="truncate">{getPlaceText(prevPlace, lang).name}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectPlace(nextPlace.id)}
                className="flex max-w-[46%] items-center gap-1 font-semibold text-[#4A4752] transition-colors hover:text-[#FF5412] dark:text-[#C6C2CE] dark:hover:text-[#f3cf1f] cursor-pointer"
              >
                <span className="truncate">{getPlaceText(nextPlace, lang).name}</span>
                <ChevronRight size={16} className="shrink-0" />
              </button>
            </div>
          )}

          <div className="border-b border-[#ECE8F0] bg-white px-5 py-6 dark:border-[#2A2830] dark:bg-[#1F1E22] sm:px-6">
            <h1 className="font-display mb-4 text-center text-2xl font-bold text-[#161517] dark:text-[#F7F6F2] sm:text-3xl">
              {localized.name}
            </h1>

            {/* Brief Historical / Cultural & Nearby Context Card */}
            <div className="mx-auto mb-5 max-w-2xl rounded-2xl border border-[#E2DFE7] bg-[#F7F6F2] px-4 py-3.5 dark:border-[#34313A] dark:bg-[#28262C]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wide text-[#D92D4C] uppercase dark:text-[#f3cf1f]">
                  {t.briefContextTitle}
                </span>
                <span className="rounded-full border border-[#FF5412]/40 bg-[#FFEBE8] px-2.5 py-0.5 text-[11px] font-semibold text-[#B32812] dark:bg-[#FF5412]/15 dark:text-[#FF8A5C]">
                  {place.category === 'culture'
                    ? t.catCulture
                    : place.category === 'nature'
                      ? t.catNature
                      : t.catReligious}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE] sm:text-sm">
                {localized.descriptionLong}
              </p>
              {externalAuthor && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-[#E2DFE7] pt-2 text-[11px] font-medium text-[#4A4752] dark:border-[#34313A] dark:text-[#C6C2CE]">
                  <span className="font-semibold text-[#161517] dark:text-[#F7F6F2]">
                    {lang === 'en' ? '360° Photo Credit:' : 'Crédito foto 360°:'} {externalAuthor}
                  </span>
                  {googleMapsEmbedSrc && (
                    <span className="rounded-full border border-[#E5BD0F] bg-[#FFF7DF] px-2 py-0.5 text-[10px] font-bold text-[#785C00] dark:border-[#f3cf1f]/40 dark:bg-[#1F1E22] dark:text-[#f3cf1f]">
                      Google Maps
                    </span>
                  )}
                  {place.authorUrl && (
                    <a
                      href={place.authorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-[#D92D4C] hover:underline dark:text-[#f3cf1f]"
                    >
                      {lang === 'en' ? 'Creator profile' : 'Ver perfil del creador'}
                    </a>
                  )}
                </div>
              )}
              {nearby360Places.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[#E2DFE7] pt-2 text-[11px] dark:border-[#34313A]">
                  <span className="font-semibold text-[#4A4752] dark:text-[#C6C2CE]">{t.nearbyPlacesLabel}</span>
                  {nearby360Places.map(({ place: nearby, distKm }) => (
                    <button
                      key={nearby.id}
                      type="button"
                      onClick={() => onSelectPlace(nearby.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#E2DFE7] bg-white px-2.5 py-0.5 font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/60 hover:text-[#D92D4C] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#f3cf1f] cursor-pointer"
                    >
                      <span className="truncate max-w-[145px]">
                        {getPlaceText(nearby, lang).name}
                      </span>
                      <span className="text-[#9E7B00] tabular-nums dark:text-[#f3cf1f]">
                        ({formatDistanceCompact(distKm, lang)})
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:justify-around">
              <button
                type="button"
                onClick={handleSaveFavorite}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#EFECE6] dark:hover:bg-[#28262C] cursor-pointer ${
                  isSaved ? 'bg-[#EFECE6] dark:bg-[#28262C]' : ''
                }`}
              >
                <Heart
                  size={22}
                  className={isSaved ? 'text-[#F42B6E]' : 'text-[#D92D4C] dark:text-[#f3cf1f]'}
                  fill={isSaved ? '#F42B6E' : 'none'}
                />
                <span className={`text-xs font-semibold ${isSaved ? 'text-[#F42B6E]' : 'text-[#161517] dark:text-[#f3cf1f]'}`}>
                  {isSaved ? t.saved : t.save}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleVisited}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#EFECE6] dark:hover:bg-[#28262C] cursor-pointer ${
                  isVisited ? 'bg-[#FFF7DF] dark:bg-[#28262C]' : ''
                }`}
              >
                <CheckCircle2
                  size={22}
                  className={isVisited ? 'text-[#161517]' : 'text-[#9E7B00] dark:text-[#f3cf1f]'}
                  fill={isVisited ? '#f3cf1f' : 'none'}
                />
                <span className="text-xs font-semibold text-[#161517] dark:text-[#f3cf1f]">
                  {isVisited ? t.markedVisited : t.markVisited}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleAudioGuide}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#EFECE6] dark:hover:bg-[#28262C] cursor-pointer ${
                  isSpeaking ? 'bg-[#EFECE6] dark:bg-[#28262C]' : ''
                }`}
              >
                {isSpeaking && !isPausedSpeech ? (
                  <Pause size={22} className="text-[#F42B6E]" />
                ) : (
                  <Volume2 size={22} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                )}
                <span className={`text-xs font-semibold ${isSpeaking ? 'text-[#F42B6E]' : 'text-[#161517] dark:text-[#f3cf1f]'}`}>
                  {isSpeaking && !isPausedSpeech ? t.audioGuidePause : t.listenGuide}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowQRModal(true)}
                className="flex min-h-[54px] flex-col items-center justify-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#EFECE6] dark:hover:bg-[#28262C] cursor-pointer"
              >
                <QrCode size={22} className="text-[#161517] dark:text-[#f3cf1f]" />
                <span className="text-xs font-semibold text-[#161517] dark:text-[#f3cf1f]">
                  QR
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="col-span-4 mt-2 flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#FF5412]/40 bg-gradient-to-r from-[#FF5412]/10 to-[#F42B6E]/10 py-2 text-xs font-semibold text-[#161517] transition-colors hover:border-[#F42B6E]/70 dark:from-[#FF5412]/15 dark:to-[#F42B6E]/15 dark:text-[#F7F6F2] sm:col-span-1 sm:mt-0 sm:min-h-[54px] sm:flex-col sm:gap-1.5 sm:border-0 sm:bg-transparent sm:px-3 sm:py-2 sm:hover:bg-[#EFECE6] dark:sm:hover:bg-[#28262C] cursor-pointer"
              >
                <Share2 size={20} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                <span className="text-[#161517] dark:text-[#f3cf1f]">{t.share}</span>
              </button>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            {/* Interactive Offline Audio Guide Player */}
            <section className="rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isSpeaking && !isPausedSpeech
                        ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                        : 'border border-[#E2DFE7] bg-[#EFECE6] text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]'
                    }`}
                  >
                    <Volume2 size={19} className={isSpeaking && !isPausedSpeech ? 'animate-pulse' : ''} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {t.audioGuideTitle}
                      </h2>
                      {audioSourceKind === 'ai' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7DF] px-2 py-0.5 text-[10px] font-bold text-[#9E7B00] dark:bg-[#f3cf1f]/15 dark:text-[#f3cf1f]">
                          <Sparkles size={10} />
                          IA
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                      {loadingAudio
                        ? lang === 'en'
                          ? 'Generating natural voice narration…'
                          : 'Preparando voz natural de guía…'
                        : t.audioGuideOfflineHint}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {audioSupported && (
                    <>
                      <button
                        type="button"
                        onClick={handleToggleAudioGuide}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3.5 text-xs font-semibold text-white transition-all hover:brightness-110 cursor-pointer"
                      >
                        {loadingAudio ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            <span>{lang === 'en' ? 'Loading…' : 'Cargando…'}</span>
                          </>
                        ) : isSpeaking && !isPausedSpeech ? (
                          <>
                            <Pause size={14} />
                            <span>{t.audioGuidePause}</span>
                          </>
                        ) : isSpeaking && isPausedSpeech ? (
                          <>
                            <Play size={14} />
                            <span>{t.audioGuideResume}</span>
                          </>
                        ) : (
                          <>
                            <Play size={14} />
                            <span>{t.audioGuidePlay}</span>
                          </>
                        )}
                      </button>

                      {isSpeaking && (
                        <>
                          <button
                            type="button"
                            onClick={handleRestartAudioGuide}
                            aria-label={t.audioGuideRestart}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] text-[#161517] transition-colors hover:border-[#FF5412]/60 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                          >
                            <RotateCcw size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={handleStopAudioGuide}
                            aria-label={t.stopGuide}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-red-300 bg-red-50 text-red-700 transition-colors hover:bg-red-100 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-400 dark:hover:bg-red-900/60 cursor-pointer"
                          >
                            <Square size={13} fill="currentColor" />
                          </button>
                        </>
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowScriptDrawer((prev) => !prev)}
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3 text-xs font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/60 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                  >
                    <BookOpen size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>
                      {showScriptDrawer ? t.audioGuideHideScript : t.audioGuideReadScript}
                    </span>
                  </button>
                </div>
              </div>

              {showScriptDrawer && (
                <div className="mt-3.5 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] p-3.5 text-xs leading-relaxed text-[#4A4752] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#C6C2CE] sm:text-sm">
                  {audioScriptText}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#E2DFE7] bg-white p-5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
              <h2 className="font-display mb-2.5 text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.description}
              </h2>
              <p className="text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE] sm:text-base">
                {localized.descriptionLong}
              </p>
            </section>

            {/* Practical Visitor Info Grid */}
            <section>
              <h2 className="font-display mb-3 text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.visitorInfo}
              </h2>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                    <Sun size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                      {t.bestTime}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {localized.bestTime}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                    <Clock size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                      {t.duration}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {localized.duration}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                    <Footprints size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                      {t.access}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {localized.access}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-4 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] text-[#FF5412] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#f3cf1f]">
                    <MapPin size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6F6A7A] dark:text-[#948F9E]">
                      {t.distance}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#161517] dark:text-[#F7F6F2]">
                      {localized.distance}
                    </dd>
                  </div>
                </div>
              </dl>
            </section>

            <section>
              <h2 className="font-display mb-3 text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                {t.location}
              </h2>
              <div className="mb-3 overflow-hidden rounded-2xl border border-[#E2DFE7] shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                <LocationMap coordinates={coordinates} placeName={localized.name} />
              </div>
              <a
                href={googleMapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-sm font-semibold text-white shadow-[0_6px_18px_rgba(244,43,110,0.28)] transition-all hover:brightness-110"
              >
                <Navigation size={17} />
                <span>{t.directions}</span>
              </a>
            </section>

            {nearbyTouristBusinesses.length > 0 && (
              <section>
                <div className="mb-3">
                  <h2 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {t.businessesNearbyTouristTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                    {t.businessesNearbyTouristHint}
                  </p>
                </div>
                <div className="space-y-3">
                  {nearbyTouristBusinesses.map(({ biz, distKm }) => {
                    const cleanWa = biz.whatsapp.replace(/[^0-9]/g, '');
                    return (
                      <div
                        key={biz.id}
                        className="flex flex-col gap-3 rounded-2xl border border-[#E2DFE7] bg-white p-3.5 shadow-[0_6px_20px_rgba(22,21,23,0.06)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_10px_28px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            void trackVisit({
                              screen: 'businesses',
                              placeId: `biz_view_${biz.id}`,
                              lang,
                              user,
                            });
                            setBizViewerItem({
                              title: biz.name,
                              subtitle: biz.address,
                              description: biz.description,
                              imageUrl: biz.imageDataUrl,
                              is360: biz.is360 !== false,
                              whatsapp: biz.whatsapp,
                              address: biz.address,
                              schedule: biz.schedule,
                              latitude: biz.latitude,
                              longitude: biz.longitude,
                            });
                          }}
                          className="flex flex-1 items-center gap-3 text-left cursor-pointer"
                        >
                          <img
                            src={biz.imageDataUrl}
                            alt={biz.name}
                            className="h-16 w-20 shrink-0 rounded-xl object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9E7B00] dark:text-[#f3cf1f]">
                              <Store size={12} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                              <span>{t.businessesTouristBadge}</span>
                              <span className="text-[#6F6A7A] dark:text-[#948F9E]">·</span>
                              <span className="font-bold tabular-nums text-[#161517] dark:text-[#F7F6F2]">
                                {formatDistanceCompact(distKm, lang)}
                              </span>
                            </div>
                            <h3 className="font-display truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                              {biz.name}
                            </h3>
                            <p className="line-clamp-1 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                              {biz.promoText || biz.passportBenefit || biz.address}
                            </p>
                          </div>
                        </button>

                        {cleanWa && (
                          <a
                            href={`https://wa.me/${cleanWa}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              void trackVisit({
                                screen: 'businesses',
                                placeId: `biz_wa_${biz.id}`,
                                lang,
                                user,
                              });
                            }}
                            className="flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#f3cf1f] px-3.5 text-xs font-bold text-[#161517] transition-colors hover:bg-[#DFBC12]"
                          >
                            <MessageCircle size={14} className="text-[#161517]" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <PlaceRatingCard
              placeId={place.id}
              lang={lang}
              onToast={showToast}
            />

            <PlaceComments
              placeId={place.id}
              placeName={localized.name}
              lang={lang}
              onToast={showToast}
            />
          </div>
        </div>
      )}

      <PanoramaModal
        item={bizViewerItem}
        onClose={() => setBizViewerItem(null)}
        lang={lang}
      />

      <QRCodeModal
        isOpen={showQRModal}
        onClose={() => setShowQRModal(false)}
        url={directUrl}
        label={localized.name}
        lang={lang}
      />

      {/* Non-intrusive toast feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-[#E5BD0F] bg-white px-5 py-2.5 text-sm font-medium text-[#161517] shadow-xl dark:border-[#f3cf1f]/40 dark:bg-[#1F1E22] dark:text-[#F7F6F2]"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};
