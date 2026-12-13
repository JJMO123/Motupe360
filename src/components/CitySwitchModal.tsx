import { ArrowRight, LocateFixed, MapPin, X } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import { CityGuideConfig } from '../data/cities';
import { Language, uiText } from '../i18n/translations';
import { ResilientImage } from './ResilientImage';

type CitySwitchModalProps = {
  activeCity: CityGuideConfig;
  suggestedCity: CityGuideConfig | null;
  suggestedCityHas360?: boolean;
  lang: Language;
  onAccept: (nextCityId: string) => void;
  onDismiss: (suggestedCityId: string) => void;
};

export const CitySwitchModal: React.FC<CitySwitchModalProps> = ({
  activeCity,
  suggestedCity,
  suggestedCityHas360 = true,
  lang,
  onAccept,
  onDismiss,
}) => {
  const t = uiText[lang];
  const isOpen = Boolean(suggestedCity && suggestedCity.id !== activeCity.id);
  const pushedHistoryRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const suggestedId = suggestedCity?.id ?? '';

  // Predictive back (Android 17) & Escape key handling
  useEffect(() => {
    if (!isOpen || !suggestedId) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismissRef.current(suggestedId);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    try {
      window.history.pushState(
        { ...(window.history.state || {}), __citySwitchModal: suggestedId },
        ''
      );
      pushedHistoryRef.current = true;
    } catch {
      pushedHistoryRef.current = false;
    }

    const onPopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        onDismissRef.current(suggestedId);
      }
    };
    window.addEventListener('popstate', onPopState);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        try {
          if (window.history.state?.__citySwitchModal === suggestedId) {
            window.history.back();
          }
        } catch {
          // ignore history errors
        }
      }
    };
  }, [isOpen, suggestedId]);

  if (!isOpen || !suggestedCity) return null;

  const titleText = t.citySwitchModalTitle.replace('{city}', suggestedCity.name);
  const descText = t.citySwitchModalDesc
    .replace('{prev}', activeCity.shortName)
    .replace(/\{next\}/g, suggestedCity.name);
  const acceptText = t.citySwitchAccept.replace('{city}', suggestedCity.shortName);
  const keepText = t.citySwitchKeep.replace('{city}', activeCity.shortName);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#161517]/65 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="city-switch-modal-title"
      onClick={() => onDismiss(suggestedCity.id)}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#E2DFE7] bg-white shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* City visual header */}
        <div className="relative h-40 w-full overflow-hidden bg-[#161517] sm:h-44">
          <ResilientImage
            src={suggestedCity.heroImage}
            alt={suggestedCity.name}
            loading="eager"
            className="h-full w-full object-cover"
            retryLabel={t.retryLabel}
            errorLabel={t.imageLoadError}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#161517] via-[#161517]/35 to-black/25"
          />
          <button
            type="button"
            onClick={() => onDismiss(suggestedCity.id)}
            aria-label={t.closeLabel}
            className="absolute top-3 right-3 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#161517]/75 text-[#F7F6F2] backdrop-blur-md transition-colors hover:bg-[#161517] cursor-pointer"
          >
            <X size={19} />
          </button>

          <div className="absolute right-4 bottom-3.5 left-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#f3cf1f] uppercase">
              <LocateFixed size={13} className="shrink-0" />
              <span>{t.citySwitchModalKicker}</span>
            </p>
            <h2
              id="city-switch-modal-title"
              className="font-display mt-0.5 text-xl font-bold leading-tight text-white sm:text-2xl"
            >
              {titleText}
            </h2>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6">
          {/* Clean inline transition row (before -> current) */}
          <div className="flex items-center justify-between gap-2 border-b border-[#ECE8F0] pb-3.5 dark:border-[#2E2B34]">
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold tracking-wide text-[#6F6A7A] uppercase dark:text-[#948F9E]">
                {t.citySwitchPreviousLabel}
              </span>
              <span className="block truncate text-sm font-semibold text-[#4A4752] dark:text-[#C6C2CE]">
                {activeCity.shortName}
              </span>
            </div>

            <ArrowRight
              size={18}
              className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]"
              aria-hidden="true"
            />

            <div className="min-w-0 text-right">
              <span className="block text-[11px] font-semibold tracking-wide text-[#D92D4C] uppercase dark:text-[#f3cf1f]">
                {t.citySwitchCurrentLabel}
              </span>
              <span className="inline-flex max-w-full items-center justify-end gap-1 truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                <MapPin size={13} className="shrink-0 text-[#FF5412] dark:text-[#f3cf1f]" />
                <span className="truncate">
                  {suggestedCity.name} · {suggestedCity.department}
                </span>
              </span>
            </div>
          </div>

          <p className="mt-3.5 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
            {descText}
          </p>

          <p className="mt-2 text-xs font-medium text-[#6F6A7A] dark:text-[#948F9E]">
            {suggestedCity.heroSubtitle[lang]}
          </p>

          {!suggestedCityHas360 && (
            <p className="mt-3 rounded-xl border border-[#E5BD0F]/60 bg-[#FFF7DF] px-3 py-2 text-xs font-semibold leading-relaxed text-[#785C00] dark:border-[#f3cf1f]/35 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f]">
              {t.citySwitchModalSoonNote.replace('{city}', suggestedCity.shortName)}
            </p>
          )}

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onAccept(suggestedCity.id)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(244,43,110,0.45)] transition-opacity hover:opacity-95 active:scale-[0.99] cursor-pointer sm:text-base"
            >
              <MapPin size={18} />
              <span>{acceptText}</span>
            </button>

            <button
              type="button"
              onClick={() => onDismiss(suggestedCity.id)}
              className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-sm font-semibold text-[#4A4752] transition-colors hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2] cursor-pointer"
            >
              {keepText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
