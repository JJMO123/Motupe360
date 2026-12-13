import { Clock3, Compass, MapPin } from 'lucide-react';
import React from 'react';
import { CityGuideConfig } from '../data/cities';
import { Language, uiText } from '../i18n/translations';
import { ResilientImage } from './ResilientImage';

type CityComingSoonScreenProps = {
  city: CityGuideConfig;
  enabledCities: CityGuideConfig[];
  lang: Language;
  onSelectCity: (cityId: string) => void;
  onOpenCitySelector: () => void;
};

export const CityComingSoonScreen: React.FC<CityComingSoonScreenProps> = ({
  city,
  enabledCities,
  lang,
  onSelectCity,
  onOpenCitySelector,
}) => {
  const t = uiText[lang];
  const primaryActiveCity = enabledCities[0] ?? null;

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#F7F6F2] px-4 pt-6 pb-16 text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2] sm:px-6 sm:pt-8">
      <div className="mx-auto max-w-2xl space-y-5">
        <section className="overflow-hidden rounded-3xl border border-[#E2DFE7] bg-white shadow-[0_10px_28px_rgba(22,21,23,0.08)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
          {/* City Hero Banner */}
          <div className="relative h-48 w-full overflow-hidden bg-[#161517] sm:h-56">
            <ResilientImage
              src={city.heroImage}
              alt={`${city.name}, ${city.department}`}
              loading="eager"
              className="h-full w-full object-cover"
              retryLabel={t.retryLabel}
              errorLabel={t.imageLoadError}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#161517] via-[#161517]/40 to-black/20"
            />
            {city.heroCredit && (
              <span className="absolute top-3 left-3 rounded-md bg-[#161517]/75 px-2 py-0.5 text-[10px] font-medium text-white/85 backdrop-blur-xs">
                {city.heroCredit}
              </span>
            )}
            <div className="absolute right-5 bottom-4 left-5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#f3cf1f] uppercase">
                <Clock3 size={13} className="shrink-0" />
                <span>{t.cityComingSoonBadge}</span>
              </p>
              <h1 className="font-display mt-1 text-2xl font-bold leading-tight text-white sm:text-3xl">
                {city.name}, {city.department}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-white/85 sm:text-sm">
                {city.tagline[lang]}
              </p>
            </div>
          </div>

          {/* Notice Content */}
          <div className="p-5 sm:p-7">
            <h2 className="font-display text-xl font-bold text-[#161517] dark:text-[#F7F6F2] sm:text-2xl">
              {t.cityComingSoonTitle.replace('{city}', city.shortName)}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4A4752] dark:text-[#C6C2CE] sm:text-[15px]">
              {t.cityComingSoonDesc.replace(/\{city\}/g, city.shortName)}
            </p>

            {/* Primary & Secondary Actions */}
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              {primaryActiveCity && (
                <button
                  type="button"
                  onClick={() => onSelectCity(primaryActiveCity.id)}
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-sm font-bold text-white shadow-[0_8px_20px_-6px_rgba(244,43,110,0.45)] transition-opacity hover:opacity-95 active:scale-[0.99] cursor-pointer"
                >
                  <Compass size={18} />
                  <span>
                    {t.cityComingSoonExploreActive.replace('{city}', primaryActiveCity.shortName)}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenCitySelector}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-5 text-sm font-semibold text-[#161517] transition-colors hover:border-[#FF5412]/50 hover:bg-[#E5E0D6] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#34313A] cursor-pointer"
              >
                <MapPin size={16} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                <span>{t.cityComingSoonChooseCity}</span>
              </button>
            </div>

            {/* Other active cities quick list if more than 1 exist */}
            {enabledCities.length > 1 && (
              <div className="mt-5 border-t border-[#ECE8F0] pt-4 dark:border-[#2E2B34]">
                <div className="flex flex-wrap gap-2">
                  {enabledCities.map((activeCityOption) => (
                    <button
                      key={activeCityOption.id}
                      type="button"
                      onClick={() => onSelectCity(activeCityOption.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3.5 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/60 dark:border-[#34313A] dark:bg-[#161517] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
                    >
                      <MapPin size={13} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                      <span>{activeCityOption.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Planned preview spots list (editorial hairline dividers, no extra tabs) */}
            {city.previewSpots.length > 0 && (
              <div className="mt-6 border-t border-[#ECE8F0] pt-4 dark:border-[#2E2B34]">
                <h3 className="text-xs font-bold tracking-wide text-[#6F6A7A] uppercase dark:text-[#948F9E]">
                  {t.cityComingSoonSpotsTitle.replace('{city}', city.shortName)}
                </h3>
                <ul className="mt-2.5 divide-y divide-[#ECE8F0] dark:divide-[#2E2B34]">
                  {city.previewSpots.map((spot) => (
                    <li key={spot.id} className="py-2.5">
                      <p className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                        {spot.name[lang]}
                      </p>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
                        {spot.summary[lang]}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
