import { Images, Info } from 'lucide-react';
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
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-white px-4 py-8">
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenAbout}
          aria-label={t.aboutButton}
          className="flex items-center gap-1.5 rounded-full border border-[#e5e5e5] bg-[#faf9f8] px-3 py-1 text-xs font-bold text-[#555555] hover:bg-neutral-100 cursor-pointer"
        >
          <Info size={14} className="text-[#ef8606]" />
          <span>{t.aboutButton}</span>
        </button>

        <div className="flex items-center rounded-full border border-[#e5e5e5] bg-[#faf9f8] p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => onChangeLang('es')}
            className={`rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
              lang === 'es' ? 'bg-[#ef8606] text-white' : 'text-[#666666]'
            }`}
          >
            ES
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={`rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
              lang === 'en' ? 'bg-[#ef8606] text-white' : 'text-[#666666]'
            }`}
          >
            EN
          </button>
        </div>
      </div>

      <div className="flex w-full max-w-md flex-col items-center">
        <img
          src="/assets/logo-grande.png"
          alt="Motupe360"
          className="mb-8 h-52 w-52 object-contain sm:h-64 sm:w-64"
        />

        <div className="mb-8 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-[#231a0f]">
            {t.welcomeTitle}
          </h1>
          <p className="mt-2 text-base text-[#555555]">{t.welcomeSubtitle}</p>
        </div>

        <div className="flex w-full flex-col gap-3">
          <button
            type="button"
            onClick={onEnterGallery}
            className="flex w-full items-center justify-center gap-3 rounded-full bg-[#ef8606] py-4 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#d97704] active:scale-[0.99] cursor-pointer"
          >
            <Images size={24} />
            <span>{t.galleryButton}</span>
          </button>

          <PWAInstallButton variant="full" lang={lang} />
        </div>
      </div>
    </main>
  );
};
