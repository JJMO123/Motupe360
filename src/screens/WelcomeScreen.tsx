import { Compass, Info } from 'lucide-react';
import React from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { Language, uiText } from '../i18n/translations';

type WelcomeScreenProps = {
  onEnterGallery: () => void;
  onOpenAbout: () => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onEnterGallery,
  onOpenAbout,
  lang,
  onChangeLang,
}) => {
  const t = uiText[lang];

  return (
    <main className="relative flex min-h-screen flex-col justify-between bg-[#f8f7f4] px-4 py-6 sm:px-8 sm:py-8">
      {/* Clean Single-Row Top Bar */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <span className="font-display text-lg font-semibold tracking-tight text-[#1c1611] whitespace-nowrap">
          Motupe<span className="text-[#ef8606]">360°</span>
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenAbout}
            className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#e5e0d8] bg-white px-3 text-xs font-semibold text-[#1c1611] whitespace-nowrap transition-colors hover:bg-[#f1eee8] cursor-pointer"
          >
            <Info size={14} className="text-[#ef8606]" />
            <span>{t.aboutButton}</span>
          </button>

          <div className="flex items-center rounded-lg border border-[#e5e0d8] bg-white p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onChangeLang('es')}
              className={`rounded-md px-2.5 py-1.5 transition-colors cursor-pointer ${
                lang === 'es' ? 'bg-[#1c1611] text-white' : 'text-[#6e655b]'
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`rounded-md px-2.5 py-1.5 transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-[#1c1611] text-white' : 'text-[#6e655b]'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>

      {/* Main Editorial Centerpiece */}
      <div className="mx-auto my-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 py-8 md:grid-cols-12 md:gap-12">
        <div className="flex flex-col items-center text-center md:col-span-6 md:items-start md:text-left">
          <p className="text-xs font-semibold tracking-widest text-[#ef8606] uppercase">
            Lambayeque · Perú
          </p>
          <h1 className="font-display mt-2 text-4xl font-semibold tracking-tight text-[#1c1611] sm:text-5xl">
            {t.welcomeTitle}
          </h1>
          <p className="mt-3 max-w-md text-base leading-relaxed text-[#5c5349] sm:text-lg">
            {t.welcomeSubtitle}
          </p>

          <div className="mt-6 flex w-full max-w-sm flex-col gap-3 sm:flex-row md:max-w-md">
            <button
              type="button"
              onClick={onEnterGallery}
              className="flex min-h-[48px] flex-1 items-center justify-center gap-2.5 rounded-xl bg-[#ef8606] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#d97704] active:scale-[0.99] cursor-pointer"
            >
              <Compass size={19} />
              <span>{t.galleryButton}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAbout}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#dcd6cc] bg-white px-5 text-sm font-semibold text-[#1c1611] transition-colors hover:bg-[#f1eee8] cursor-pointer"
            >
              <span>{t.aboutButton}</span>
            </button>
          </div>

          <div className="mt-3 w-full max-w-sm md:max-w-md">
            <PWAInstallButton variant="full" lang={lang} />
          </div>
        </div>

        <div className="flex flex-col items-center md:col-span-6">
          <div className="relative flex w-full max-w-sm items-center justify-center rounded-3xl border border-[#eae6df] bg-white p-8 shadow-xs sm:p-10">
            <img
              src="/assets/logo-grande.png"
              alt="Motupe360"
              className="h-52 w-52 object-contain sm:h-64 sm:w-64"
            />
          </div>
        </div>
      </div>

      {/* Subtle Editorial Footer */}
      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between border-t border-[#eae6df] pt-4 text-xs text-[#7c7267]">
        <span>Motupe360°</span>
        <span>{lang === 'en' ? 'Cultural & 360° Visual Guide' : 'Guía Cultural e Inmersiva 360°'}</span>
      </footer>
    </main>
  );
};
