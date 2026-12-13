import {
  Coffee,
  Compass,
  Mail,
  Monitor,
  Moon,
  Sun,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SupportCreatorModal } from '../components/SupportCreatorModal';
import { useMusic } from '../context/MusicContext';
import { Language, uiText } from '../i18n/translations';

const LOGO_VIDEO_DARK_SRC = '/assets/aistudio/gemini_generated_video_8ded94e3_a06bf6d5.mp4';
const LOGO_VIDEO_LIGHT_SRC = '/assets/aistudio/gemini_generated_video_983e2d89_6feb4583.mp4';
const LOGO_IMAGE_SRC = '/assets/aistudio/1796369095407_0b722a82.jpg';

type WelcomeScreenProps = {
  onEnterGallery: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  theme?: 'auto' | 'light' | 'dark';
  resolvedTheme?: 'light' | 'dark';
  onToggleTheme?: () => void;
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onEnterGallery,
  largeText,
  onToggleLargeText,
  lang,
  onChangeLang,
  theme = 'auto',
  resolvedTheme = 'light',
  onToggleTheme,
}) => {
  const t = uiText[lang];
  const { setVideoSoundActive } = useMusic();
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const videoSrc =
    resolvedTheme === 'dark' ? LOGO_VIDEO_DARK_SRC : LOGO_VIDEO_LIGHT_SRC;

  useEffect(() => {
    setVideoFailed(false);
  }, [videoSrc]);

  useEffect(() => {
    return () => setVideoSoundActive(false);
  }, [setVideoSoundActive]);

  return (
    <main className="relative flex min-h-[100dvh] flex-col justify-between bg-[#F7F6F2] text-[#161517] dark:bg-[#161517] dark:text-[#F7F6F2] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-8 sm:py-7">
      {/* Luxury Single-Row Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-[#E2DFE7] bg-white p-0.5 shadow-sm dark:border-[#34313A]">
            <img
              src={LOGO_IMAGE_SRC}
              alt="Perú en 360°"
              width={36}
              height={36}
              className="h-full w-full object-contain"
            />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-[#161517] dark:text-[#F7F6F2] whitespace-nowrap">
            Perú en{' '}
            <span className="inline-block rounded-md bg-[#161517] px-1.5 py-0.5 text-[#f3cf1f] dark:bg-transparent dark:px-0 dark:py-0">
              360°
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                theme === 'auto'
                  ? t.themeToggleToLight
                  : theme === 'light'
                    ? t.themeToggleToDark
                    : t.themeToggleToAuto
              }
              title={`${t.themeLabel}: ${
                theme === 'auto'
                  ? t.themeAuto
                  : theme === 'light'
                    ? t.themeLight
                    : t.themeDark
              }`}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-white px-3 text-xs font-bold text-[#161517] shadow-xs transition-colors hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#f3cf1f] dark:hover:border-[#f3cf1f]/60 cursor-pointer"
            >
              {theme === 'auto' ? (
                <Monitor size={16} />
              ) : theme === 'dark' ? (
                <Moon size={16} />
              ) : (
                <Sun size={16} />
              )}
              <span className="hidden sm:inline">
                {theme === 'auto'
                  ? t.themeAuto
                  : theme === 'dark'
                    ? t.themeDark
                    : t.themeLight}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLargeText}
            aria-pressed={largeText}
            title={largeText ? t.textSizeNormal : t.textSizeLarge}
            className={`flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              largeText
                ? 'border-[#E5BD0F] bg-[#f3cf1f] text-[#161517]'
                : 'border-[#E2DFE7] bg-white text-[#4A4752] shadow-xs hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2]'
            }`}
          >
            <Type
              size={15}
              className={largeText ? 'text-[#161517]' : 'text-[#FF5412] dark:text-[#f3cf1f]'}
            />
            <span className="hidden xs:inline sm:inline">
              {largeText ? t.textSizeNormal : t.textSizeLarge}
            </span>
          </button>

          <div className="flex min-h-[42px] items-center rounded-xl border border-[#E2DFE7] bg-white p-1 text-xs font-bold shadow-xs dark:border-[#34313A] dark:bg-[#1F1E22]">
            <button
              type="button"
              onClick={() => onChangeLang('es')}
              className={`min-h-[32px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'es'
                  ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                  : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => onChangeLang('en')}
              className={`min-h-[32px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'en'
                  ? 'bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white'
                  : 'text-[#4A4752] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#F7F6F2]'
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
          {/* Animated Video Logo Column */}
          <div className="order-1 flex flex-col items-center md:order-2 md:col-span-6">
            <div className="relative flex w-full max-w-md items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(243,207,31,0.18)_0%,rgba(244,43,110,0.1)_45%,transparent_72%)]"
              />
              {!videoFailed ? (
                <>
                  <div className="relative w-full overflow-hidden rounded-3xl border border-[#E2DFE7] bg-[#F7F6F2] shadow-[0_18px_40px_rgba(22,21,23,0.14)] dark:border-[#34313A] dark:bg-[#161517] dark:shadow-none">
                    <video
                      key={videoSrc}
                      ref={heroVideoRef}
                      src={videoSrc}
                      autoPlay
                      loop
                      muted={videoMuted}
                      playsInline
                      preload="auto"
                      onError={() => setVideoFailed(true)}
                      className="relative aspect-video w-full object-contain"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMuted = !videoMuted;
                      setVideoMuted(nextMuted);
                      setVideoSoundActive(!nextMuted);
                      if (heroVideoRef.current) {
                        heroVideoRef.current.muted = nextMuted;
                      }
                    }}
                    aria-label={videoMuted ? t.splashUnmute : t.splashMute}
                    title={videoMuted ? t.splashUnmute : t.splashMute}
                    className="absolute right-2.5 bottom-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/85 text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.4)] backdrop-blur-md transition-all hover:border-[#f3cf1f] cursor-pointer"
                  >
                    {videoMuted ? (
                      <Volume2 size={17} className="text-[#f3cf1f]" />
                    ) : (
                      <VolumeX size={17} className="text-[#FF5412]" />
                    )}
                  </button>
                </>
              ) : (
                <div className="overflow-hidden rounded-3xl border border-[#E2DFE7] bg-white p-4 shadow-xl dark:border-[#34313A]">
                  <img
                    src={LOGO_IMAGE_SRC}
                    alt="Perú en 360°"
                    width={176}
                    height={176}
                    className="h-44 w-44 object-contain"
                  />
                </div>
              )}
            </div>

            {/* Clean Creator Attribution */}
            <div className="mt-3 flex items-center gap-3 px-2 py-1">
              <img
                src="/assets/logo_junior_mattos.png"
                alt="Junior Mattos"
                width={40}
                height={40}
                className="h-10 w-10 shrink-0 rounded-full border border-[#E2DFE7] object-cover dark:border-[#34313A]"
              />
              <div className="min-w-0 text-left">
                <p className="text-[11px] font-bold tracking-wider text-[#D92D4C] dark:text-[#f3cf1f] uppercase">
                  {lang === 'en' ? 'App created by' : 'App creada por'}
                </p>
                <p className="font-display truncate text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
                  Junior Mattos
                </p>
                <p className="truncate text-xs text-[#4A4752] dark:text-[#C6C2CE]">
                  {lang === 'en'
                    ? 'App design & development'
                    : 'Diseño y desarrollo de la app'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Welcome & Action Column */}
          <div className="order-2 flex flex-col items-center text-center md:order-1 md:col-span-6 md:items-start md:text-left">
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#161517] dark:text-[#F7F6F2] sm:text-5xl sm:leading-[1.1]">
              {t.welcomeTitle}
            </h1>
            <p className="mt-3.5 max-w-lg text-base leading-relaxed font-medium text-[#4A4752] dark:text-[#C6C2CE] sm:text-lg">
              {t.welcomeSubtitle}
            </p>

            <div className="mt-7 flex w-full max-w-md flex-col gap-3">
              <button
                type="button"
                onClick={onEnterGallery}
                className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-6 text-base font-bold text-white shadow-[0_12px_30px_-8px_rgba(244,43,110,0.45)] transition-all hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.99] sm:text-lg cursor-pointer"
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
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-2 border-t border-[#E2DFE7] pt-4 text-center text-xs font-medium text-[#6F6A7A] dark:border-[#2A2830] dark:text-[#948F9E] sm:flex-row sm:text-left">
        <span>
          Perú en{' '}
          <strong className="rounded bg-[#161517] px-1 py-0.5 font-bold text-[#f3cf1f] dark:bg-transparent dark:p-0">
            360°
          </strong>{' '}
          · {lang === 'en' ? 'Cultural & 360° Guide' : 'Guía Cultural e Inmersiva 360°'}
        </span>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setShowSupportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5BD0F] bg-[#FFF7DF] px-3 py-1 font-semibold text-[#785C00] transition-colors hover:bg-[#f3cf1f] hover:text-[#161517] dark:border-[#f3cf1f]/40 dark:bg-[#f3cf1f]/10 dark:text-[#f3cf1f] cursor-pointer"
          >
            <Coffee size={13} />
            <span>{t.coffeeBtn}</span>
          </button>
          <a
            href="mailto:jjunior.mattos23@gmail.com?subject=Peru%20en%20360%20-%20Contacto"
            className="inline-flex items-center gap-1 font-semibold text-[#4A4752] transition-colors hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:text-[#f3cf1f]"
          >
            <Mail size={13} className="text-[#FF5412]" />
            <span>{t.contactCreatorBtn}</span>
          </a>
          <span aria-hidden="true" className="text-[#E2DFE7] dark:text-[#34313A]">·</span>
          <span>
            {`© ${new Date().getFullYear()} Junior Mattos`}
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
