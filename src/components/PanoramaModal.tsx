import { Maximize2, Minimize2, MapPin, MessageCircle, Navigation, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { Language, uiText } from '../i18n/translations';
import type { PanoramaModalItem } from '../types/app';
import { PanoramaViewer } from './PanoramaViewer';
import { ResilientImage } from './ResilientImage';

export type { PanoramaModalItem };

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
  const [viewerControlsVisible, setViewerControlsVisible] = useState(true);
  const t = uiText[lang];

  useEffect(() => {
    setIsFullscreen(false);
    setViewerControlsVisible(true);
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/85 p-0 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-white dark:bg-[#1F1E22] sm:h-[90dvh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-[#E2DFE7] dark:sm:border-[#34313A]">
        {/* 360° Interactive Canvas */}
        <div
          onClick={
            item.is360 === false
              ? () => setViewerControlsVisible((prev) => !prev)
              : undefined
          }
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 h-[100dvh] bg-[#161517] touch-none overscroll-contain'
              : 'relative h-[52dvh] min-h-[260px] w-full bg-[#161517] touch-none overscroll-contain'
          }
        >
          {item.is360 === false ? (
            <ResilientImage
              src={item.imageUrl}
              alt={item.title}
              loading="eager"
              retryLabel={t.retryLabel}
              errorLabel={t.imageLoadError}
              wrapperClassName="relative h-full w-full bg-[#161517]"
              className="h-full w-full bg-[#161517] object-contain"
            />
          ) : (
            <PanoramaViewer
              imageUrl={item.imageUrl}
              previewUrl={item.previewUrl}
              thumbnailUrl={item.thumbnailUrl}
              alt={item.title}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
              lang={lang}
              controlsVisible={viewerControlsVisible}
              onControlsVisibleChange={setViewerControlsVisible}
            />
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className={`pointer-events-none absolute top-[max(0.875rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-[max(1rem,env(safe-area-inset-left))] z-20 flex items-center justify-between gap-2 transition-all duration-200 ${
              viewerControlsVisible ? 'opacity-100 visible' : 'opacity-0 invisible'
            }`}
          >
            <div
              className={`${viewerControlsVisible ? 'pointer-events-auto' : 'pointer-events-none'} max-w-[72%] rounded-2xl border border-[#34313A] bg-[#161517]/75 px-3.5 py-2 text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md`}
            >
              <div className="font-display truncate text-xs font-bold sm:text-sm">
                {item.title}
              </div>
              {item.subtitle && (
                <div className="truncate text-[11px] text-[#f3cf1f]">{item.subtitle}</div>
              )}
            </div>

            <div className={`${viewerControlsVisible ? 'pointer-events-auto' : 'pointer-events-none'} flex items-center gap-2`}>
              {item.is360 === false && (
                <button
                  type="button"
                  onClick={() => setIsFullscreen((prev) => !prev)}
                  aria-label={isFullscreen ? t.exitFullscreen : t.fullscreenLabel}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/75 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#28262C] cursor-pointer"
                >
                  {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsFullscreen(false);
                  onClose();
                }}
                aria-label={t.closeLabel}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/75 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#28262C] cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        </div>

        {/* Details Body */}
        {!isFullscreen && (
          <div className="flex-1 overflow-y-auto bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#161517] dark:bg-[#1F1E22] dark:text-[#F7F6F2]">
            {item.authorName && (
              <div className="mb-4 flex items-center gap-2.5 border-b border-[#ECE8F0] pb-3.5 dark:border-[#2A2830]">
                {item.authorPhoto ? (
                  <img
                    src={item.authorPhoto}
                    alt={item.authorName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5BD0F] bg-[#FFF7DF] text-sm font-bold text-[#9E7B00] dark:border-[#f3cf1f]/40 dark:bg-[#28262C] dark:text-[#f3cf1f]">
                    {item.authorName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-[#161517] dark:text-[#F7F6F2]">
                    {item.authorName}
                  </p>
                  <p className="text-[11px] text-[#6F6A7A] dark:text-[#948F9E]">
                    {t.communityCreatedBy}
                  </p>
                </div>
              </div>
            )}

            <p className="whitespace-pre-line text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
              {item.description}
            </p>

            {(item.address || item.schedule) && (
              <div className="mt-4 space-y-1.5 border-t border-[#ECE8F0] pt-3 text-xs text-[#4A4752] dark:border-[#2A2830] dark:text-[#C6C2CE]">
                {item.address && (
                  <p className="flex items-center gap-1.5 font-medium text-[#161517] dark:text-[#F7F6F2]">
                    <MapPin size={14} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>{item.address}</span>
                  </p>
                )}
                {item.schedule && (
                  <p className="text-[#4A4752] dark:text-[#C6C2CE]">{item.schedule}</p>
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
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A]"
                  >
                    <MessageCircle size={16} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    <span>WhatsApp</span>
                  </a>
                )}
                {hasCoords && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white transition-all hover:brightness-110"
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
