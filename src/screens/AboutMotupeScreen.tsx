import {
  Bus,
  Calendar,
  Compass,
  QrCode,
  Sun,
  Utensils,
} from 'lucide-react';
import React from 'react';
import { Language, uiText } from '../i18n/translations';

type AboutMotupeScreenProps = {
  onExplore: () => void;
  onOpenAppQR: () => void;
  lang: Language;
};

export const AboutMotupeScreen: React.FC<AboutMotupeScreenProps> = ({
  onExplore,
  onOpenAppQR,
  lang,
}) => {
  const t = uiText[lang];

  return (
    <div className="min-h-screen bg-[#faf9f8] px-4 pt-2 pb-24">
      <div className="mx-auto max-w-2xl space-y-4">
        {/* Hero Card */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-[0_4px_12px_rgba(0,0,0,0.08)]">
          <div className="relative h-52 w-full sm:h-60">
            <img
              src="/assets/thumbnails/plaza_frontis_iglesia.png"
              alt={t.aboutTitle}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
            <div className="absolute right-4 bottom-4 left-4 text-white">
              <h1 className="text-2xl font-extrabold">{t.aboutTitle}</h1>
              <p className="mt-1 text-xs text-white/90 sm:text-sm">
                {t.aboutHeroSubtitle}
              </p>
            </div>
          </div>

          <div className="p-4">
            <p className="text-sm leading-relaxed text-[#444444]">
              {t.aboutIntro}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#eeeeee] pt-3 text-center">
              <div className="rounded-xl bg-[#faf9f8] px-2 py-2">
                <div className="text-xs font-bold text-[#ef8606]">360°</div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#231a0f]">
                  {t.aboutStatPlaces}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf9f8] px-2 py-2">
                <div className="text-xs font-bold text-[#ef8606]">1 Día</div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#231a0f]">
                  {t.aboutStatRoutes}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf9f8] px-2 py-2">
                <div className="text-xs font-bold text-[#ef8606]">79 km</div>
                <div className="mt-0.5 text-[11px] font-semibold text-[#231a0f]">
                  {t.aboutStatDrive}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Guide Sections */}
        <div className="space-y-3">
          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Bus size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutTransitTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutTransitText}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Calendar size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutFestivitiesTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutFestivitiesText}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Sun size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutClimateTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutClimateText}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5 rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ef8606]/12 text-[#ef8606]">
              <Utensils size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutFoodTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#555555] sm:text-sm">
                {t.aboutFoodText}
              </p>
            </div>
          </div>
        </div>

        {/* Credits & Diffusion Card */}
        <div className="rounded-2xl bg-white p-4 shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="flex items-center gap-3">
            <img
              src="/assets/logo_junior_mattos.png"
              alt="Junior Mattos"
              className="h-12 w-12 shrink-0 rounded-full border border-[#eeeeee] object-cover"
            />
            <div>
              <h2 className="text-sm font-bold text-[#231a0f]">
                {t.aboutCreditsTitle}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[#555555]">
                {t.aboutCreditsText}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={onExplore}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#ef8606] py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
            >
              <Compass size={16} />
              <span>{t.aboutExploreCTA}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAppQR}
              className="flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-[#ef8606] bg-white py-2.5 text-xs font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] cursor-pointer"
            >
              <QrCode size={16} />
              <span>{t.aboutAppQR}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
