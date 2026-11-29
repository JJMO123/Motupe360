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
      <div className="flex h-full w-full flex-col overflow-hidden bg-white dark:bg-[#141820] sm:h-[90vh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-[#e5e7eb] sm:dark:border-[#242a36]">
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
          <div className="flex-1 overflow-y-auto bg-[#f6f7f9] p-5 dark:bg-[#0f131a]">
            {item.authorName && (
              <div className="mb-4 flex items-center gap-2.5 border-b border-[#e5e7eb] pb-3.5 dark:border-[#242a36]">
                {item.authorPhoto ? (
                  <img
                    src={item.authorPhoto}
                    alt={item.authorName}
                    referrerPolicy="no-referrer"
                    className="h-9 w-9 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ef8606]/15 text-sm font-bold text-[#ef8606]">
                    {item.authorName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-[#111318] dark:text-white">
                    {item.authorName}
                  </p>
                  <p className="text-[11px] text-[#6b7280] dark:text-[#9ca3af]">
                    {t.communityCreatedBy}
                  </p>
                </div>
              </div>
            )}

            <p className="whitespace-pre-line text-sm leading-relaxed text-[#374151] dark:text-[#d1d5db]">
              {item.description}
            </p>

            {(item.address || item.schedule) && (
              <div className="mt-4 space-y-1.5 border-t border-[#e5e7eb] pt-3 text-xs text-[#4b5563] dark:border-[#242a36] dark:text-[#9ca3af]">
                {item.address && (
                  <p className="flex items-center gap-1.5 font-medium text-[#111318] dark:text-white">
                    <MapPin size={14} className="shrink-0 text-[#ef8606]" />
                    <span>{item.address}</span>
                  </p>
                )}
                {item.schedule && (
                  <p className="text-[#4b5563] dark:text-[#9ca3af]">{item.schedule}</p>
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
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#0d9488] px-4 text-xs font-bold text-white hover:bg-[#0f766e]"
                  >
                    <MessageCircle size={16} />
                    <span>WhatsApp</span>
                  </a>
                )}
                {hasCoords && (
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${item.latitude},${item.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#ef8606] bg-white px-4 text-xs font-bold text-[#ef8606] hover:bg-[#fff7ed] dark:bg-[#141820] dark:hover:bg-[#1c212c]"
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
