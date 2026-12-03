import { MapPin, MessageCircle, Navigation, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Language, uiText } from '../i18n/translations';
import { PanoramaViewer } from './PanoramaViewer';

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

type PanoramaModalProps = {
  item: PanoramaModalItem | null;
  onClose: () => void;
  lang: Language;
};

export const PanoramaModal: React.FC<PanoramaModalProps> = ({
  item,
  onClose,
  lang,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const t = uiText[lang];

  useEffect(() => {
    setIsFullscreen(false);
  }, [item?.imageUrl, item?.title]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, isFullscreen, onClose]);

  if (!item) return null;

  const cleanWhatsapp = item.whatsapp ? item.whatsapp.replace(/[^0-9]/g, '') : '';
  const hasCoords =
    typeof item.latitude === 'number' &&
    typeof item.longitude === 'number' &&
    !Number.isNaN(item.latitude) &&
    !Number.isNaN(item.longitude);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/75 p-0 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white sm:h-[90dvh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-[#E7E5E4]">
        {/* 360° Interactive Canvas */}
        <div
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 h-[100dvh] bg-[#1C1917] touch-none overscroll-contain'
              : 'relative h-[52dvh] min-h-[260px] w-full bg-[#1C1917] touch-none overscroll-contain'
          }
        >
          {item.is360 === false ? (
            <img
              src={item.imageUrl}
              alt={item.title}
              className="h-full w-full bg-[#1C1917] object-contain"
            />
          ) : (
            <PanoramaViewer
              imageUrl={item.imageUrl}
              previewUrl={item.previewUrl}
              thumbnailUrl={item.thumbnailUrl}
              alt={item.title}
              isFullscreen={isFullscreen}
              lang={lang}
            />
          )}

          <div className="pointer-events-none absolute top-[max(0.875rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-[max(1rem,env(safe-area-inset-left))] z-20 flex items-center justify-between gap-2">
            <div className="pointer-events-auto max-w-[70%] rounded-2xl border border-white/15 bg-[#1C1917]/55 px-3.5 py-2 text-white shadow-[0_8px_24px_rgba(28,25,23,0.28)] backdrop-blur-md">
              <div className="font-display truncate text-xs font-bold sm:text-sm">
                {item.title}
              </div>
              {item.subtitle && (
                <div className="truncate text-[11px] text-white/80">{item.subtitle}</div>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsFullscreen((prev) => !prev)}
                className="min-h-[40px] rounded-full border border-white/15 bg-[#1C1917]/55 px-3 text-xs font-bold text-white backdrop-blur-md transition-colors hover:bg-[#1C1917]/75 cursor-pointer"
              >
                {isFullscreen ? t.exitFullscreen : t.fullscreenLabel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsFullscreen(false);
                  onClose();
                }}
                aria-label={t.closeLabel}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#1C1917]/55 text-white backdrop-blur-md transition-colors hover:bg-[#1C1917]/75 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        </div>

        {/* Details Body */}
        {!isFullscreen && (
          <div className="flex-1 overflow-y-auto bg-[#FAF9F6] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            {item.authorName && (
              <div className="mb-4 flex items-center gap-2.5 border-b border-[#E7E5E4] pb-3.5">
                {item.authorPhoto ? (
                  <img
                    src={item.authorPhoto}
                    alt={item.authorName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#FDBA74] bg-[#FFF7ED] text-sm font-bold text-[#EA580C]">
                    {item.authorName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-[#1C1917]">
                    {item.authorName}
                  </p>
                  <p className="text-[11px] text-[#78716C]">
                    {t.communityCreatedBy}
                  </p>
                </div>
              </div>
            )}

            <p className="whitespace-pre-line text-sm leading-relaxed text-[#57534E]">
              {item.description}
            </p>

            {(item.address || item.schedule) && (
              <div className="mt-4 space-y-1.5 border-t border-[#E7E5E4] pt-3 text-xs text-[#57534E]">
                {item.address && (
                  <p className="flex items-center gap-1.5 font-medium text-[#1C1917]">
                    <MapPin size={14} className="shrink-0 text-[#F97316]" />
                    <span>{item.address}</span>
                  </p>
                )}
                {item.schedule && (
                  <p className="text-[#57534E]">{item.schedule}</p>
                )}
              </div>
            )}

            {(cleanWhatsapp || hasCoords) && (
              <div className="mt-5 flex flex-wrap gap-2.5">
                {cleanWhatsapp && (
                  <a
                    href={`https://wa.me/${cleanWhatsapp}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1C1917] px-4 text-xs font-bold text-white transition-colors hover:bg-[#292524]"
                  >
                    <MessageCircle size={16} className="text-[#F97316]" />
                    <span>WhatsApp</span>
                  </a>
                )}
                {hasCoords && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 text-xs font-bold text-[#EA580C] transition-colors hover:bg-[#FFEDD5]"
                  >
                    <Navigation size={16} />
                    <span>{t.directions}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
