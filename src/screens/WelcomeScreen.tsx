import {
  Coffee,
  Compass,
  Mail,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SupportCreatorModal } from '../components/SupportCreatorModal';
import { Language, uiText } from '../i18n/translations';

const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_2_560acad4.mp4';

type WelcomeScreenProps = {
  onEnterGallery: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onEnterGallery,
  largeText,
  onToggleLargeText,
  lang,
  onChangeLang,
}) => {
  const t = uiText[lang];
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);


  return (
    <main className="relative flex min-h-[100dvh] flex-col justify-between bg-[#FAF9F6] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#1C1917] sm:px-8 sm:py-7">
      {/* Luxury Single-Row Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <img
            src="/assets/logo-icon.png"
            alt="Perú en 360°"
            className="h-8 w-8 shrink-0 rounded-lg border border-[#E7E5E4] bg-white p-0.5 object-contain"
          />
          <span className="font-display text-xl font-bold tracking-tight text-[#1C1917] whitespace-nowrap">
            Perú en <span className="text-[#F97316]">360°</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLargeText}
            aria-pressed={largeText}
            title={largeText ? t.textSizeNormal : t.textSizeLarge}
            className={`flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              largeText
                ? 'border-[#1C1917] bg-[#1C1917] text-white'
                : 'border-[#E7E5E4] bg-white text-[#57534E] hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#1C1917]'
            }`}
          >
            <Type size={15} className={largeText ? 'text-[#F97316]' : 'text-[#1C1917]'} />
            <span>{largeText ? t.textSizeNormal : t.textSizeLarge}</span>
          </button>

          <div className="flex min-h-[42px] items-center rounded-xl border border-[#E7E5E4] bg-white p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => onChangeLang('es')}
              className={`min-h-[32px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'es'
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`min-h-[32px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'en'
                  ? 'bg-[#1C1917] text-white'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero */}
      <div className="mx-auto my-auto w-full max-w-5xl py-6 sm:py-9">
        <div className="grid grid-cols-1 items-center gap-7 md:grid-cols-12 md:gap-12">
          {/* Animated Logo Column */}
          <div className="order-1 flex flex-col items-center md:order-2 md:col-span-6">
            <div className="relative flex w-full max-w-md items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(249,115,22,0.08)_0%,transparent_70%)]"
              />
              {!videoFailed ? (
                <>
                  <div className="motupe-logo-mask relative w-full overflow-hidden bg-[#FAF9F6]">
                    <video
                      ref={heroVideoRef}
                      src={LOGO_VIDEO_SRC}
                      autoPlay
                      loop
                      muted={videoMuted}
                      playsInline
                      preload="auto"
                      onError={() => setVideoFailed(true)}
                      className="relative aspect-video w-full object-contain mix-blend-multiply"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !videoMuted;
                      setVideoMuted(nextMuted);
                      if (heroVideoRef.current) {
                        heroVideoRef.current.muted = nextMuted;
                      }
                    }}
                    aria-label={videoMuted ? t.splashUnmute : t.splashMute}
                    title={videoMuted ? t.splashUnmute : t.splashMute}
                    className="absolute right-2 bottom-2 flex h-10 w-10 items-center justify-center rounded-full border border-[#E7E5E4] bg-white/95 text-[#1C1917] shadow-[0_8px_24px_rgba(28,25,23,0.08)] backdrop-blur-md transition-all hover:border-[#FDBA74] hover:bg-white cursor-pointer"
                  >
                    {videoMuted ? (
                      <Volume2 size={17} className="text-[#1C1917]" />
                    ) : (
                      <VolumeX size={17} className="text-[#EA580C]" />
                    )}
                  </button>
                </>
              ) : (
                <img
                  src="/assets/aistudio/motupe360_logo_c2386012.png"
                  alt="Perú en 360°"
                  className="aspect-video w-56 object-contain"
                />
              )}
            </div>

            {/* Clean Unboxed Creator Attribution */}
            <div className="mt-2 flex items-center gap-3 px-2 py-1">
              <img
                src="/assets/logo_junior_mattos.png"
                alt="Junior Mattos"
                className="h-10 w-10 shrink-0 rounded-full border border-[#E7E5E4] object-cover"
              />
              <div className="min-w-0 text-left">
                <p className="text-[11px] font-bold tracking-wider text-[#EA580C] uppercase">
                  {lang === 'en' ? 'App created by' : 'App creada por'}
                </p>
                <p className="font-display truncate text-sm font-bold text-[#1C1917]">
                  Junior Mattos
                </p>
                <p className="truncate text-xs text-[#57534E]">
                  {lang === 'en'
                    ? 'App design & development'
                    : 'Diseño y desarrollo de la app'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Welcome & Action Column */}
          <div className="order-2 flex flex-col items-center text-center md:order-1 md:col-span-6 md:items-start md:text-left">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#1C1917] sm:text-5xl sm:leading-[1.1]">
              {t.welcomeTitle}
            </h1>
            <p className="mt-3.5 max-w-lg text-base leading-relaxed font-medium text-[#57534E] sm:text-lg">
              {t.welcomeSubtitle}
            </p>

            <div className="mt-7 flex w-full max-w-md flex-col gap-3">
              <button
                type="button"
                onClick={onEnterGallery}
                className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl bg-[#EA580C] px-6 text-base font-bold text-white shadow-[0_12px_28px_-8px_rgba(234,88,12,0.45)] transition-all hover:-translate-y-0.5 hover:bg-[#C2410C] active:scale-[0.99] sm:text-lg cursor-pointer"
              >
                <Compass size={22} />
                <span>{t.galleryButton}</span>
              </button>

              <PWAInstallButton variant="full" lang={lang} />
            </div>
          </div>
        </div>
      </div>

      {/* Clear Editorial Footer */}
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 border-t border-[#E7E5E4] pt-4 text-center text-xs font-medium text-[#78716C] sm:flex-row sm:text-left">
        <span>
          Perú en <strong className="font-bold text-[#1C1917]">360°</strong> ·{' '}
          {lang === 'en' ? 'Cultural & 360° Guide' : 'Guía Cultural e Inmersiva 360°'}
        </span>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setShowSupportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FDBA74] bg-[#FFF7ED] px-3 py-1 font-semibold text-[#EA580C] transition-colors hover:bg-[#FFEDD5] cursor-pointer"
          >
            <Coffee size={13} />
            <span>{t.coffeeBtn}</span>
          </button>
          <a
            href="mailto:jjunior.mattos23@gmail.com?subject=Peru%20en%20360%20-%20Contacto"
            className="inline-flex items-center gap-1 font-semibold text-[#57534E] transition-colors hover:text-[#EA580C]"
          >
            <Mail size={13} className="text-[#F97316]" />
            <span>{t.contactCreatorBtn}</span>
          </a>
          <span aria-hidden="true" className="text-[#E7E5E4]">·</span>
          <span>
            {lang === 'en'
              ? `© ${new Date().getFullYear()} Junior Mattos`
              : `© ${new Date().getFullYear()} Junior Mattos`}
          </span>
        </div>
      </footer>

      <SupportCreatorModal
        isOpen={showSupportModal}
        onClose={() => setShowSupportModal(false)}
        lang={lang}
      />
    </main>
  );
};
