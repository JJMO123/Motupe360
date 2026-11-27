import { Heart, Maximize2, Minimize2, MoreVertical, Share2, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { LocationMap } from '../components/LocationMap';
import { PanoramaViewer } from '../components/PanoramaViewer';
import { getCoordinates, places } from '../data/places';
import {
  getPlaceNote,
  isPlaceSaved,
  savePlaceNote,
  toggleSavedPlace,
} from '../utils/storage';

type Photo360ScreenProps = {
  placeId: string;
  onBack: () => void;
};

export const Photo360Screen: React.FC<Photo360ScreenProps> = ({ placeId, onBack }) => {
  const place = useMemo(() => places.find((p) => p.id === placeId), [placeId]);
  const coordinates = useMemo(() => getCoordinates(place?.link), [place]);

  const [isSaved, setIsSaved] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [note, setNote] = useState('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showInfoMenu, setShowInfoMenu] = useState(false);

  useEffect(() => {
    if (!place) return;
    setIsSaved(isPlaceSaved(place.id));
    setNote(getPlaceNote(place.id));
    setIsFullscreen(false);
    setShowInfoMenu(false);
  }, [place]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  const handleSaveFavorite = () => {
    if (!place) return;
    const savedNow = toggleSavedPlace({
      id: place.id,
      name: place.name,
      thumbnail: place.thumbnail,
    });
    setIsSaved(savedNow);
    showToast(
      savedNow
        ? '¡Este lugar ha sido guardado en tus favoritos!'
        : 'Este lugar ha sido eliminado de tus favoritos.'
    );
  };

  const handleShare = async () => {
    if (!place) return;
    const shareText = `¡Mira este increíble lugar en Motupe: ${place.name}!`;
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: place.name,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // user cancelled or share unavailable; fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      showToast('Enlace copiado al portapapeles.');
    } catch {
      showToast('No se pudo compartir el lugar.');
    }
  };

  const handleSaveNote = () => {
    if (!place) return;
    savePlaceNote(place.id, note);
    showToast('Tus notas personales han sido guardadas.');
  };

  if (!place || !coordinates) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-white">
        <p className="text-base">Lugar no encontrado.</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-4 rounded-full bg-[#ef8606] px-6 py-2.5 text-sm font-bold text-white cursor-pointer"
        >
          Volver
        </button>
      </div>
    );
  }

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
          alt={place.name}
          isFullscreen={isFullscreen}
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
              onClick={() => setShowInfoMenu((prev) => !prev)}
              aria-label="Más opciones"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-xs transition-colors hover:bg-black/70 cursor-pointer"
            >
              <MoreVertical size={22} />
            </button>

            <button
              type="button"
              onClick={onBack}
              aria-label="Cerrar vista 360"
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
                  <span>{isSaved ? 'Quitar de guardados' : 'Guardar lugar'}</span>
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
                  <span>Compartir lugar</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Fullscreen Bottom Overlay vs Normal Fullscreen Toggle */}
        {isFullscreen ? (
          <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center justify-between bg-black/50 p-4 backdrop-blur-xs">
            <div className="min-w-0 flex-1 pr-4">
              <h2 className="truncate text-lg font-bold text-white">{place.name}</h2>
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
          <div className="border-b border-[#eeeeee] bg-white p-5">
            <h1 className="mb-5 text-center text-2xl font-bold text-black">
              {place.name}
            </h1>

            <div className="flex items-center justify-around">
              <button
                type="button"
                onClick={handleSaveFavorite}
                className="flex flex-col items-center gap-2 rounded-lg px-4 py-1 transition-colors hover:bg-neutral-50 cursor-pointer"
              >
                <Heart
                  size={28}
                  color="#ef8606"
                  fill={isSaved ? '#ef8606' : 'none'}
                />
                <span className="text-sm font-semibold text-black">
                  {isSaved ? 'Guardado' : 'Guardar'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="flex flex-col items-center gap-2 rounded-lg px-4 py-1 transition-colors hover:bg-neutral-50 cursor-pointer"
              >
                <Share2 size={28} color="#ef8606" />
                <span className="text-sm font-semibold text-black">Compartir</span>
              </button>
            </div>
          </div>

          <div className="p-5">
            <h2 className="mb-3 text-xl font-bold text-[#333333]">Descripción</h2>
            <p className="mb-6 text-base leading-6 text-[#555555]">
              {place.description_long}
            </p>

            <h2 className="mb-3 text-xl font-bold text-[#333333]">Ubicación</h2>
            <div className="mb-6 overflow-hidden rounded-xl shadow-xs">
              <LocationMap coordinates={coordinates} placeName={place.name} />
            </div>

            <h2 className="mb-3 text-xl font-bold text-[#333333]">Mis Notas</h2>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Escribe tus notas personales aquí..."
              rows={4}
              className="mb-3 w-full resize-y rounded-lg border border-[#dddddd] bg-white p-3 text-base text-[#1d1d1d] placeholder:text-[#999999] focus:border-[#ef8606] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSaveNote}
              className="w-full rounded-full bg-[#ef8606] py-3 text-base font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
            >
              Guardar Nota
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
