import { MapPin, MessageCircle, Navigation, X } from 'lucide-react';
import React, { useState } from 'react';
import { Language, uiText } from '../i18n/translations';
import { PanoramaViewer } from './PanoramaViewer';

export type PanoramaModalItem = {
  title: string;
  subtitle?: string;
  description: string;
  imageUrl: string;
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

  if (!item) return null;

  const cleanWhatsapp = item.whatsapp ? item.whatsapp.replace(/[^0-9]/g, '') : '';
  const hasCoords =
    typeof item.latitude === 'number' &&
    typeof item.longitude === 'number' &&
    !Number.isNaN(item.latitude) &&
    !Number.isNaN(item.longitude);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-0 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      <div className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-[90vh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-[#e5e7ec]">
        {/* 360° Interactive Canvas */}
        <div
          className={
            isFullscreen
              ? 'fixed inset-0 z-50 bg-black'
              : 'relative h-[52vh] min-h-[280px] w-full bg-black'
          }
        >
          {item.is360 === false ? (
            <img
              src={item.imageUrl}
              alt={item.title}
              className="h-full w-full bg-black object-contain"
            />
          ) : (
            <PanoramaViewer
              imageUrl={item.imageUrl}
              alt={item.title}
              isFullscreen={isFullscreen}
              lang={lang}
            />
          )}

          <div className="pointer-events-none absolute top-4 left-4 right-4 z-20 flex items-center justify-between gap-2">
            <div className="pointer-events-auto max-w-[75%] rounded-2xl bg-black/70 px-3.5 py-2 text-white backdrop-blur-md">
              <div className="truncate text-xs font-extrabold sm:text-sm">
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
                className="min-h-[40px] rounded-full bg-black/65 px-3 text-xs font-bold text-white hover:bg-black/85 cursor-pointer"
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
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white hover:bg-black/85 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>
        </div>

        {/* Details Body */}
        {!isFullscreen && (
          <div className="flex-1 overflow-y-auto bg-[#f7f7f8] p-5">
            {item.authorName && (
              <div className="mb-4 flex items-center gap-2.5 border-b border-[#eceef2] pb-3.5">
                {item.authorPhoto ? (
                  <img
                    src={item.authorPhoto}
                    alt={item.authorName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#ef8606]/25 bg-[#fff6eb] text-sm font-bold text-[#9a4d00]">
                    {item.authorName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-[#111318]">
                    {item.authorName}
                  </p>
                  <p className="text-[11px] text-[#6e7585]">
                    {t.communityCreatedBy}
                  </p>
                </div>
              </div>
            )}

            <p className="whitespace-pre-line text-sm leading-relaxed text-[#4a505c]">
              {item.description}
            </p>

            {(item.address || item.schedule) && (
              <div className="mt-4 space-y-1.5 border-t border-[#eceef2] pt-3 text-xs text-[#4a505c]">
                {item.address && (
                  <p className="flex items-center gap-1.5 font-medium text-[#111318]">
                    <MapPin size={14} className="shrink-0 text-[#ef8606]" />
                    <span>{item.address}</span>
                  </p>
                )}
                {item.schedule && (
                  <p className="text-[#4a505c]">{item.schedule}</p>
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
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#111318] px-4 text-xs font-bold text-white transition-colors hover:bg-[#222733]"
                  >
                    <MessageCircle size={16} className="text-[#ef8606]" />
                    <span>WhatsApp</span>
                  </a>
                )}
                {hasCoords && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#ef8606] bg-white px-4 text-xs font-bold text-[#ef8606] transition-colors hover:bg-[#fff6eb]"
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
