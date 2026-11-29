import {
  BadgeCheck,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Footprints,
  Heart,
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
  Square,
  Store,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LocationMap } from '../components/LocationMap';
import { PanoramaModal, PanoramaModalItem } from '../components/PanoramaModal';
import { PanoramaViewer } from '../components/PanoramaViewer';
import { PlaceComments } from '../components/PlaceComments';
import { PlaceRatingCard } from '../components/PlaceRatingCard';
import { QRCodeModal } from '../components/QRCodeModal';
import { useAuth } from '../context/AuthContext';
import { getCoordinates, getPlaceText } from '../data/places';
import { db } from '../firebase';
import { Language, uiText } from '../i18n/translations';
import { trackVisit } from '../utils/analytics';
import { pushUserProgressToCloud } from '../utils/cloudSync';
import {
  formatDistanceCompact,
  haversineKm,
  useAllPlaces,
} from '../utils/customPlaces';
import { loadBusinessesCache } from '../utils/offlineCache';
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

  const placeIndex = useMemo(
    () => allPlaces.findIndex((p) => p.id === placeId),
    [allPlaces, placeId]
  );
  const place = placeIndex >= 0 ? allPlaces[placeIndex] : undefined;
  const coordinates = useMemo(() => getCoordinates(place?.link), [place]);

  const prevPlace = useMemo(
    () =>
      placeIndex >= 0 && allPlaces.length > 0
        ? allPlaces[(placeIndex - 1 + allPlaces.length) % allPlaces.length]
        : null,
    [allPlaces, placeIndex]
  );
  const nextPlace = useMemo(
    () =>
      placeIndex >= 0 && allPlaces.length > 0
        ? allPlaces[(placeIndex + 1) % allPlaces.length]
        : null,
    [allPlaces, placeIndex]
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

  const { user } = useAuth();
  const t = uiText[lang];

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
    const baseCoords = coordinates ?? { latitude: -6.153, longitude: -79.714 };
    return touristBusinesses
      .map((biz) => ({
        biz,
        distKm: haversineKm(baseCoords, {
          latitude: biz.latitude,
          longitude: biz.longitude,
        }),
      }))
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 3);
  }, [touristBusinesses, coordinates]);
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const speakPlace = useCallback(
    (targetName: string, targetDesc: string, extraHint?: string) => {
      if (!speechSupported) return;
      window.speechSynthesis.cancel();
      const script = extraHint
        ? `${targetName}. ${targetDesc} ${extraHint}`
        : `${targetName}. ${targetDesc}`;
      const utterance = new SpeechSynthesisUtterance(script);
      utterance.lang = lang === 'en' ? 'en-US' : 'es-PE';
      const voice = pickPreferredVoice(lang);
      if (voice) utterance.voice = voice;
      utterance.rate = 0.96;
      utterance.onend = () => {
        setIsSpeaking(false);
        setIsPausedSpeech(false);
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        setIsPausedSpeech(false);
      };
      setIsSpeaking(true);
      setIsPausedSpeech(false);
      window.speechSynthesis.speak(utterance);
    },
    [lang, speechSupported]
  );

  useEffect(() => {
    if (!place) return;
    setIsSaved(isPlaceSaved(place.id));
    setIsVisited(isPlaceVisited(place.id));
    setShowInfoMenu(false);
    setTourSecondsLeft(TOUR_SECONDS_PER_STOP);

    if (speechSupported) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsPausedSpeech(false);
    }

    if (isTourActive) {
      const text = getPlaceText(place, lang);
      speakPlace(text.name, text.descriptionLong);
    }
  }, [place, isTourActive, lang, speechSupported, speakPlace]);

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
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speechSupported]);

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

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  if (!place && loadingCustom) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f8] px-4 text-[#111318]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#ef8606] border-t-transparent" />
        <p className="mt-3 text-sm font-medium text-[#4a505c]">{t.loading360}</p>
      </div>
    );
  }

  if (!place || !coordinates) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f8] px-4 text-[#111318]">
        <div className="w-full max-w-sm rounded-2xl border border-[#e5e7ec] bg-white p-6 text-center shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
          <p className="text-base font-medium text-[#4a505c]">{t.placeNotFound}</p>
          <button
            type="button"
            onClick={() => {
              onSetTourActive(false);
              onBack();
            }}
            className="mt-4 min-h-[44px] rounded-xl bg-[#ef8606] px-6 text-sm font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
          >
            {t.back}
          </button>
        </div>
      </div>
    );
  }

  const localized = getPlaceText(place, lang);
  const directUrl = `${window.location.origin}/#/place/${encodeURIComponent(place.id)}`;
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
          title: `${localized.name} – Motupe360`,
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
    if (!speechSupported) {
      setShowScriptDrawer(true);
      return;
    }
    if (isSpeaking && !isPausedSpeech) {
      window.speechSynthesis.pause();
      setIsPausedSpeech(true);
      return;
    }
    if (isSpeaking && isPausedSpeech) {
      window.speechSynthesis.resume();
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
    if (!speechSupported) return;
    const extra =
      lang === 'en'
        ? `Recommended time: ${localized.duration}. Best time: ${localized.bestTime}.`
        : `Duración recomendada: ${localized.duration}. Mejor horario: ${localized.bestTime}.`;
    speakPlace(localized.name, localized.descriptionLong, extra);
  };

  const handleStopAudioGuide = () => {
    if (!speechSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setIsPausedSpeech(false);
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
    <div className="flex min-h-screen flex-col bg-[#f7f7f8]">
      {/* 360 Panorama Viewer Container */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-black'
            : 'relative h-[56vh] min-h-[320px] w-full bg-black'
        }
      >
        <PanoramaViewer
          imageUrl={place.panoramaImage}
          alt={localized.name}
          isFullscreen={isFullscreen}
          hotspots={place.hotspots}
          lang={lang}
          externalAutoRotate={isTourActive}
        />

        {/* Floating Top Overlay Header */}
        <div className="pointer-events-none absolute top-4 left-4 right-4 z-20 flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-white/20 bg-gradient-to-r from-[#111318]/90 via-[#222733]/85 to-black/75 py-1.5 pl-1.5 pr-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.38)] backdrop-blur-md">
            <div className="h-9 w-9 shrink-0 rounded-full bg-gradient-to-tr from-[#ef8606] to-[#f8ba5c] p-[1.5px] shadow-xs">
              <img
                src="/assets/logo_junior_mattos.png"
                alt={place.author || 'JUNIOR MATTOS'}
                className="h-full w-full rounded-full bg-white object-contain p-1"
              />
            </div>
            <div className="min-w-0">
              <div className="text-[9px] font-bold tracking-[0.14em] text-[#f8ba5c] uppercase leading-none">
                {lang === 'en' ? '360° Capture' : 'Captura 360°'}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-xs font-extrabold tracking-wide text-white sm:text-sm leading-tight">
                <span className="truncate">{place.author || 'Junior Mattos'}</span>
                <BadgeCheck size={14} className="shrink-0 text-[#ef8606]" />
              </div>
            </div>
          </div>

          <div className="pointer-events-auto relative flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTour}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-white backdrop-blur-xs transition-colors cursor-pointer ${
                isTourActive
                  ? 'bg-[#ef8606] hover:bg-[#d97704]'
                  : 'bg-black/50 hover:bg-black/70'
              }`}
            >
              {isTourActive ? <Pause size={14} /> : <Play size={14} />}
              <span className="hidden sm:inline">
                {isTourActive ? t.tourStop : t.tourStart}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onChangeLang(lang === 'es' ? 'en' : 'es')}
              className="rounded-full bg-black/50 px-2.5 py-1.5 text-xs font-bold text-white backdrop-blur-xs transition-colors hover:bg-black/70 cursor-pointer"
            >
              {lang.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setShowInfoMenu((prev) => !prev)}
              aria-label="Más opciones"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/70 cursor-pointer"
            >
              <MoreVertical size={20} />
            </button>

            <button
              type="button"
              onClick={() => {
                onSetTourActive(false);
                onBack();
              }}
              aria-label={t.back}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/70 cursor-pointer"
            >
              <X size={20} />
            </button>

            {showInfoMenu && (
              <div className="absolute top-11 right-0 w-52 rounded-2xl border border-[#e5e7ec] bg-white p-2 text-sm text-[#111318] shadow-[0_12px_32px_rgba(17,19,24,0.12)]">
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    handleSaveFavorite();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#f1f2f5] cursor-pointer"
                >
                  <Heart
                    size={16}
                    className={isSaved ? 'text-[#ef8606]' : 'text-[#4a505c]'}
                    fill={isSaved ? '#ef8606' : 'none'}
                  />
                  <span>{isSaved ? t.menuUnsave : t.menuSave}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    void handleShare();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#f1f2f5] cursor-pointer"
                >
                  <Share2 size={16} className="text-[#4a505c]" />
                  <span>{t.menuShare}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    setShowQRModal(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left transition-colors hover:bg-[#f1f2f5] cursor-pointer"
                >
                  <QrCode size={16} className="text-[#4a505c]" />
                  <span>{t.menuQR}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Active Guided Tour Banner */}
        {isTourActive && nextPlace && (
          <div className="absolute top-16 left-4 z-20 flex items-center gap-2 rounded-full bg-[#111318]/90 px-3.5 py-1.5 text-xs text-white shadow-md backdrop-blur-xs">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#ef8606]" />
            <span>
              {t.tourActiveBanner} <strong className="tabular-nums">{tourSecondsLeft}s</strong>
            </span>
            <button
              type="button"
              onClick={() => onSelectPlace(nextPlace.id)}
              className="ml-1 rounded-full bg-[#ef8606] px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-[#d97704] cursor-pointer"
            >
              {t.tourNextNow}
            </button>
          </div>
        )}

        {/* Fullscreen Bottom Overlay vs Normal Fullscreen Toggle */}
        {isFullscreen ? (
          <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center justify-between bg-black/50 p-4 backdrop-blur-xs">
            <div className="min-w-0 flex-1 pr-4">
              <h2 className="font-display truncate text-lg font-semibold text-white">
                {localized.name}
              </h2>
              <p className="text-sm text-white/90">Motupe, Lambayeque</p>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              aria-label="Salir de pantalla completa"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 cursor-pointer"
            >
              <Minimize2 size={24} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            aria-label="Pantalla completa"
            className="absolute bottom-4 right-4 z-20 flex h-12 w-12 items-center justify-center rounded-full bg-black/50 text-white transition-colors hover:bg-black/70 cursor-pointer"
          >
            <Maximize2 size={24} />
          </button>
        )}
      </div>

      {/* Scrollable Place Details */}
      {!isFullscreen && (
        <div className="mx-auto w-full max-w-4xl flex-1 pb-12">
          {/* Quick Previous / Next Place Bar */}
          {prevPlace && nextPlace && allPlaces.length > 1 && (
            <div className="flex items-center justify-between border-b border-[#e5e7ec] bg-white px-4 py-3 text-xs sm:px-6">
              <button
                type="button"
                onClick={() => onSelectPlace(prevPlace.id)}
                className="flex max-w-[40%] items-center gap-1 font-semibold text-[#4a505c] transition-colors hover:text-[#ef8606] cursor-pointer"
              >
                <ChevronLeft size={16} className="shrink-0" />
                <span className="truncate">{getPlaceText(prevPlace, lang).name}</span>
              </button>

              <span className="font-bold tabular-nums text-[#6e7585]">
                {placeIndex + 1} / {allPlaces.length}
              </span>

              <button
                type="button"
                onClick={() => onSelectPlace(nextPlace.id)}
                className="flex max-w-[40%] items-center gap-1 font-semibold text-[#4a505c] transition-colors hover:text-[#ef8606] cursor-pointer"
              >
                <span className="truncate">{getPlaceText(nextPlace, lang).name}</span>
                <ChevronRight size={16} className="shrink-0" />
              </button>
            </div>
          )}

          <div className="border-b border-[#e5e7ec] bg-white px-5 py-6 sm:px-6">
            <h1 className="font-display mb-5 text-center text-2xl font-semibold text-[#111318] sm:text-3xl">
              {localized.name}
            </h1>

            <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center sm:justify-around">
              <button
                type="button"
                onClick={handleSaveFavorite}
                className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#f1f2f5] cursor-pointer"
              >
                <Heart
                  size={22}
                  color={isSaved ? '#ef8606' : '#111318'}
                  fill={isSaved ? '#ef8606' : 'none'}
                />
                <span
                  className={`text-xs font-semibold ${
                    isSaved ? 'text-[#ef8606]' : 'text-[#111318]'
                  }`}
                >
                  {isSaved ? t.saved : t.save}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleVisited}
                className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#f1f2f5] cursor-pointer"
              >
                <CheckCircle2
                  size={22}
                  color={isVisited ? '#ef8606' : '#111318'}
                  fill={isVisited ? '#fff6eb' : 'none'}
                />
                <span
                  className={`text-xs font-semibold ${
                    isVisited ? 'text-[#ef8606]' : 'text-[#111318]'
                  }`}
                >
                  {isVisited ? t.markedVisited : t.markVisited}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleAudioGuide}
                className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#f1f2f5] cursor-pointer"
              >
                {isSpeaking && !isPausedSpeech ? (
                  <Pause size={22} color="#ef8606" />
                ) : (
                  <Volume2
                    size={22}
                    color={isSpeaking ? '#ef8606' : '#111318'}
                  />
                )}
                <span
                  className={`text-xs font-semibold ${
                    isSpeaking ? 'text-[#ef8606]' : 'text-[#111318]'
                  }`}
                >
                  {isSpeaking && !isPausedSpeech ? t.audioGuidePause : t.listenGuide}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowQRModal(true)}
                className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-2 transition-colors hover:bg-[#f1f2f5] cursor-pointer"
              >
                <QrCode size={22} color="#111318" />
                <span className="text-xs font-semibold text-[#111318]">
                  QR
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="col-span-4 mt-2 flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[#e5e7ec] py-2 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#f1f2f5] sm:col-span-1 sm:mt-0 sm:flex-col sm:gap-1.5 sm:border-0 sm:px-3 sm:py-2 cursor-pointer"
              >
                <Share2 size={20} color="#111318" />
                <span>{t.share}</span>
              </button>
            </div>
          </div>

          <div className="space-y-6 p-5 sm:p-6">
            {/* Interactive Offline Audio Guide Player */}
            <section className="rounded-2xl border border-[#e5e7ec] bg-white p-4 shadow-[0_2px_10px_rgba(17,19,24,0.03)] sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isSpeaking && !isPausedSpeech
                        ? 'bg-[#ef8606] text-white'
                        : 'bg-[#fff6eb] text-[#ef8606]'
                    }`}
                  >
                    <Volume2 size={19} className={isSpeaking && !isPausedSpeech ? 'animate-pulse' : ''} />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-semibold text-[#111318]">
                      {t.audioGuideTitle}
                    </h2>
                    <p className="text-xs text-[#6e7585]">
                      {t.audioGuideOfflineHint}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {speechSupported && (
                    <>
                      <button
                        type="button"
                        onClick={handleToggleAudioGuide}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#ef8606] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
                      >
                        {isSpeaking && !isPausedSpeech ? (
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
                            className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] text-[#111318] transition-colors hover:bg-[#f1f2f5] cursor-pointer"
                          >
                            <RotateCcw size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={handleStopAudioGuide}
                            aria-label={t.stopGuide}
                            className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] text-red-600 transition-colors hover:bg-red-50 cursor-pointer"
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
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e5e7ec] bg-white px-3 text-xs font-semibold text-[#111318] transition-colors hover:bg-[#f1f2f5] cursor-pointer"
                  >
                    <BookOpen size={14} className="text-[#ef8606]" />
                    <span>
                      {showScriptDrawer ? t.audioGuideHideScript : t.audioGuideReadScript}
                    </span>
                  </button>
                </div>
              </div>

              {showScriptDrawer && (
                <div className="mt-3.5 rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] p-3.5 text-xs leading-relaxed text-[#4a505c] sm:text-sm">
                  {audioScriptText}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#e5e7ec] bg-white p-5 shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
              <h2 className="font-display mb-2.5 text-lg font-semibold text-[#111318]">
                {t.description}
              </h2>
              <p className="text-sm leading-relaxed text-[#4a505c] sm:text-base">
                {localized.descriptionLong}
              </p>
            </section>

            {/* Practical Visitor Info Grid */}
            <section>
              <h2 className="font-display mb-3 text-lg font-semibold text-[#111318]">
                {t.visitorInfo}
              </h2>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-2xl border border-[#e5e7ec] bg-white p-4 shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] text-[#ef8606]">
                    <Sun size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6e7585]">
                      {t.bestTime}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#111318]">
                      {localized.bestTime}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#e5e7ec] bg-white p-4 shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] text-[#ef8606]">
                    <Clock size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6e7585]">
                      {t.duration}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#111318]">
                      {localized.duration}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#e5e7ec] bg-white p-4 shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] text-[#ef8606]">
                    <Footprints size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6e7585]">
                      {t.access}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#111318]">
                      {localized.access}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[#e5e7ec] bg-white p-4 shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e5e7ec] bg-[#f7f7f8] text-[#ef8606]">
                    <MapPin size={18} />
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[#6e7585]">
                      {t.distance}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold text-[#111318]">
                      {localized.distance}
                    </dd>
                  </div>
                </div>
              </dl>
            </section>

            <section>
              <h2 className="font-display mb-3 text-lg font-semibold text-[#111318]">
                {t.location}
              </h2>
              <div className="mb-3 overflow-hidden rounded-2xl border border-[#e5e7ec] shadow-[0_2px_10px_rgba(17,19,24,0.03)]">
                <LocationMap coordinates={coordinates} placeName={localized.name} />
              </div>
              <a
                href={googleMapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#ef8606] bg-white text-sm font-semibold text-[#ef8606] transition-colors hover:bg-[#fff6eb]"
              >
                <Navigation size={17} />
                <span>{t.directions}</span>
              </a>
            </section>

            {nearbyTouristBusinesses.length > 0 && (
              <section>
                <div className="mb-3">
                  <h2 className="font-display text-lg font-semibold text-[#111318]">
                    {t.businessesNearbyTouristTitle}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6e7585]">
                    {t.businessesNearbyTouristHint}
                  </p>
                </div>
                <div className="space-y-3">
                  {nearbyTouristBusinesses.map(({ biz, distKm }) => {
                    const cleanWa = biz.whatsapp.replace(/[^0-9]/g, '');
                    return (
                      <div
                        key={biz.id}
                        className="flex flex-col gap-3 rounded-2xl border border-[#e5e7ec] bg-white p-3.5 shadow-[0_2px_10px_rgba(17,19,24,0.03)] sm:flex-row sm:items-center"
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
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#9a4d00]">
                              <Store size={12} className="text-[#ef8606]" />
                              <span>{t.businessesTouristBadge}</span>
                              <span className="text-[#6e7585]">·</span>
                              <span className="font-bold tabular-nums text-[#111318]">
                                {formatDistanceCompact(distKm, lang)}
                              </span>
                            </div>
                            <h3 className="font-display truncate text-sm font-semibold text-[#111318]">
                              {biz.name}
                            </h3>
                            <p className="line-clamp-1 text-xs text-[#4a505c]">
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
                            className="flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#111318] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#222733]"
                          >
                            <MessageCircle size={14} className="text-[#ef8606]" />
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
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#111318] px-5 py-2.5 text-sm font-medium text-white shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};
