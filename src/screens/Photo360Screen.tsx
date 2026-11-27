import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Footprints,
  Heart,
  MapPin,
  Maximize2,
  Minimize2,
  MoreVertical,
  Navigation,
  Share2,
  Square,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { LocationMap } from '../components/LocationMap';
import { PanoramaViewer } from '../components/PanoramaViewer';
import { getCoordinates, getPlaceText, places } from '../data/places';
import { Language, uiText } from '../i18n/translations';
import {
  getPlaceNote,
  isPlaceSaved,
  savePlaceNote,
  toggleSavedPlace,
} from '../utils/storage';

type Photo360ScreenProps = {
  placeId: string;
  onBack: () => void;
  onSelectPlace: (placeId: string) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
};

export const Photo360Screen: React.FC<Photo360ScreenProps> = ({
  placeId,
  onBack,
  onSelectPlace,
  lang,
  onChangeLang,
}) => {
  const placeIndex = useMemo(() => places.findIndex((p) => p.id === placeId), [placeId]);
  const place = placeIndex >= 0 ? places[placeIndex] : undefined;
  const coordinates = useMemo(() => getCoordinates(place?.link), [place]);

  const prevPlace = useMemo(
    () => (placeIndex >= 0 ? places[(placeIndex - 1 + places.length) % places.length] : null),
    [placeIndex]
  );
  const nextPlace = useMemo(
    () => (placeIndex >= 0 ? places[(placeIndex + 1) % places.length] : null),
    [placeIndex]
  );

  const [isSaved, setIsSaved] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [note, setNote] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showInfoMenu, setShowInfoMenu] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const t = uiText[lang];
  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!place) return;
    setIsSaved(isPlaceSaved(place.id));
    setNote(getPlaceNote(place.id));
    setIsFullscreen(false);
    setShowInfoMenu(false);
    if (speechSupported) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [place, speechSupported]);

  useEffect(() => {
    return () => {
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speechSupported]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  if (!place || !coordinates) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-white">
        <p className="text-base">{t.placeNotFound}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-full bg-[#ef8606] px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
        >
          {t.back}
        </button>
      </div>
    );
  }

  const localized = getPlaceText(place, lang);

  const handleSaveFavorite = () => {
    const savedNow = toggleSavedPlace({
      id: place.id,
      name: place.name,
      thumbnail: place.thumbnail,
    });
    setIsSaved(savedNow);
    showToast(savedNow ? t.toastSaved : t.toastRemoved);
  };

  const handleShare = async () => {
    const directUrl = `${window.location.origin}/#/place/${encodeURIComponent(place.id)}`;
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
    if (!speechSupported) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      `${localized.name}. ${localized.descriptionLong}`
    );
    utterance.lang = lang === 'en' ? 'en-US' : 'es-PE';
    utterance.rate = 0.96;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleSaveNote = () => {
    savePlaceNote(place.id, note);
    showToast(t.toastNoteSaved);
  };

  const googleMapsDirectionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${coordinates.latitude},${coordinates.longitude}`;

  return (
    <div className="flex min-h-screen flex-col bg-[#f5f5f5]">
      {/* 360 Panorama Viewer Container */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-black'
            : 'relative h-[55vh] min-h-[320px] w-full bg-black'
        }
      >
        <PanoramaViewer
          imageUrl={place.panoramaImage}
          alt={localized.name}
          isFullscreen={isFullscreen}
          hotspots={place.hotspots}
          lang={lang}
        />

        {/* Floating Top Overlay Header */}
        <div className="pointer-events-none absolute top-4 left-4 right-4 z-20 flex items-center justify-between">
          <div className="pointer-events-auto flex items-center rounded-full bg-black/50 py-1 pl-1 pr-3 backdrop-blur-xs">
            <img
              src="/assets/logo_junior_mattos.png"
              alt={place.author || 'JUNIOR MATTOS'}
              className="mr-2 h-8 w-8 rounded-full object-cover"
            />
            <span className="text-sm font-bold text-white">
              {place.author || 'JUNIOR MATTOS'}
            </span>
          </div>

          <div className="pointer-events-auto relative flex items-center gap-2">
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
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/70 cursor-pointer"
            >
              <MoreVertical size={22} />
            </button>

            <button
              type="button"
              onClick={onBack}
              aria-label={t.back}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/70 cursor-pointer"
            >
              <X size={22} />
            </button>

            {showInfoMenu && (
              <div className="absolute top-12 right-0 w-52 rounded-xl bg-white p-2 text-sm text-[#1d1d1d] shadow-lg">
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    handleSaveFavorite();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-neutral-100 cursor-pointer"
                >
                  <Heart size={16} className="text-[#ef8606]" />
                  <span>{isSaved ? t.menuUnsave : t.menuSave}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowInfoMenu(false);
                    void handleShare();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-neutral-100 cursor-pointer"
                >
                  <Share2 size={16} className="text-[#ef8606]" />
                  <span>{t.menuShare}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Fullscreen Bottom Overlay vs Normal Fullscreen Toggle */}
        {isFullscreen ? (
          <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center justify-between bg-black/50 p-4 backdrop-blur-xs">
            <div className="min-w-0 flex-1 pr-4">
              <h2 className="truncate text-lg font-bold text-white">{localized.name}</h2>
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
        <div className="mx-auto w-full max-w-3xl flex-1 pb-10">
          {/* Quick Previous / Next Place Bar */}
          {prevPlace && nextPlace && (
            <div className="flex items-center justify-between border-b border-[#eeeeee] bg-[#faf9f8] px-4 py-2.5 text-xs">
              <button
                type="button"
                onClick={() => onSelectPlace(prevPlace.id)}
                className="flex max-w-[40%] items-center gap-1 font-semibold text-[#555555] hover:text-[#ef8606] cursor-pointer"
              >
                <ChevronLeft size={16} className="shrink-0" />
                <span className="truncate">{getPlaceText(prevPlace, lang).name}</span>
              </button>

              <span className="font-bold text-[#888888]">
                {placeIndex + 1} / {places.length}
              </span>

              <button
                type="button"
                onClick={() => onSelectPlace(nextPlace.id)}
                className="flex max-w-[40%] items-center gap-1 font-semibold text-[#555555] hover:text-[#ef8606] cursor-pointer"
              >
                <span className="truncate">{getPlaceText(nextPlace, lang).name}</span>
                <ChevronRight size={16} className="shrink-0" />
              </button>
            </div>
          )}

          <div className="border-b border-[#eeeeee] bg-white p-5">
            <h1 className="mb-5 text-center text-2xl font-bold text-black">
              {localized.name}
            </h1>

            <div className="flex items-center justify-around">
              <button
                type="button"
                onClick={handleSaveFavorite}
                className="flex flex-col items-center gap-2 rounded-lg px-3 py-1 transition-colors hover:bg-neutral-50 cursor-pointer"
              >
                <Heart
                  size={26}
                  color="#ef8606"
                  fill={isSaved ? '#ef8606' : 'none'}
                />
                <span className="text-xs font-semibold text-black sm:text-sm">
                  {isSaved ? t.saved : t.save}
                </span>
              </button>

              {speechSupported && (
                <button
                  type="button"
                  onClick={handleToggleAudioGuide}
                  className="flex flex-col items-center gap-2 rounded-lg px-3 py-1 transition-colors hover:bg-neutral-50 cursor-pointer"
                >
                  {isSpeaking ? (
                    <Square size={26} color="#ef8606" fill="#ef8606" />
                  ) : (
                    <Volume2 size={26} color="#ef8606" />
                  )}
                  <span className="text-xs font-semibold text-black sm:text-sm">
                    {isSpeaking ? t.stopGuide : t.listenGuide}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleShare()}
                className="flex flex-col items-center gap-2 rounded-lg px-3 py-1 transition-colors hover:bg-neutral-50 cursor-pointer"
              >
                <Share2 size={26} color="#ef8606" />
                <span className="text-xs font-semibold text-black sm:text-sm">
                  {t.share}
                </span>
              </button>
            </div>
          </div>

          <div className="p-5">
            <h2 className="mb-3 text-xl font-bold text-[#333333]">{t.description}</h2>
            <p className="mb-6 text-base leading-6 text-[#555555]">
              {localized.descriptionLong}
            </p>

            {/* Practical Visitor Info Card */}
            <h2 className="mb-3 text-xl font-bold text-[#333333]">{t.visitorInfo}</h2>
            <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-xl bg-white p-3.5 shadow-xs">
                <Sun size={20} className="mt-0.5 shrink-0 text-[#ef8606]" />
                <div>
                  <div className="text-xs font-semibold text-[#888888]">{t.bestTime}</div>
                  <div className="text-sm font-semibold text-[#1d1d1d]">
                    {localized.bestTime}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-white p-3.5 shadow-xs">
                <Clock size={20} className="mt-0.5 shrink-0 text-[#ef8606]" />
                <div>
                  <div className="text-xs font-semibold text-[#888888]">{t.duration}</div>
                  <div className="text-sm font-semibold text-[#1d1d1d]">
                    {localized.duration}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-white p-3.5 shadow-xs">
                <Footprints size={20} className="mt-0.5 shrink-0 text-[#ef8606]" />
                <div>
                  <div className="text-xs font-semibold text-[#888888]">{t.access}</div>
                  <div className="text-sm font-semibold text-[#1d1d1d]">
                    {localized.access}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-white p-3.5 shadow-xs">
                <MapPin size={20} className="mt-0.5 shrink-0 text-[#ef8606]" />
                <div>
                  <div className="text-xs font-semibold text-[#888888]">{t.distance}</div>
                  <div className="text-sm font-semibold text-[#1d1d1d]">
                    {localized.distance}
                  </div>
                </div>
              </div>
            </div>

            <h2 className="mb-3 text-xl font-bold text-[#333333]">{t.location}</h2>
            <div className="mb-3 overflow-hidden rounded-xl shadow-xs">
              <LocationMap coordinates={coordinates} placeName={localized.name} />
            </div>
            <a
              href={googleMapsDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mb-6 flex w-full items-center justify-center gap-2 rounded-full border-2 border-[#ef8606] bg-white py-2.5 text-sm font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed]"
            >
              <Navigation size={18} />
              <span>{t.directions}</span>
            </a>

            <h2 className="mb-3 text-xl font-bold text-[#333333]">{t.myNotes}</h2>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.notesPlaceholder}
              rows={4}
              className="mb-3 w-full resize-y rounded-lg border border-[#dddddd] bg-white p-3 text-base text-[#1d1d1d] placeholder:text-[#999999] focus:border-[#ef8606] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveNote}
              className="w-full rounded-full bg-[#ef8606] py-3 text-base font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
            >
              {t.saveNote}
            </button>
          </div>
        </div>
      )}

      {/* Non-intrusive toast feedback */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-[#231a0f] px-5 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};
