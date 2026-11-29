import {
  ChevronRight,
  Compass,
  MapPin,
  Monitor,
  Moon,
  Square,
  Store,
  Sun,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { Language, uiText } from '../i18n/translations';

export type ThemeMode = 'auto' | 'light' | 'dark';

const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_fast.mp4';

type WelcomeScreenProps = {
  onEnterGallery: () => void;
  onOpenMap: () => void;
  onOpenBusinesses: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  themeMode: ThemeMode;
  onCycleTheme: () => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onEnterGallery,
  onOpenMap,
  onOpenBusinesses,
  largeText,
  onToggleLargeText,
  themeMode,
  onCycleTheme,
  lang,
  onChangeLang,
}) => {
  const t = uiText[lang];
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleWelcomeVoice = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    const synth = window.speechSynthesis;
    if (isSpeaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }

    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(t.welcomeAudioScript);
    utterance.lang = lang === 'en' ? 'en-US' : 'es-PE';
    utterance.rate = 0.94;
    utterance.pitch = 1;

    const voices = synth.getVoices();
    const preferredPrefix = lang === 'en' ? 'en' : 'es';
    const preferredVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'en' ? 'en-us' : 'es-pe')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang === 'en' ? 'en' : 'es-419')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(preferredPrefix));
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    setIsSpeaking(true);
    synth.speak(utterance);
  };

  const quickActions = [
    {
      key: 'explore',
      icon: Compass,
      accent: 'orange' as const,
      title: t.welcomeCard1Title,
      description: t.welcomeCard1Desc,
      onClick: onEnterGallery,
    },
    {
      key: 'map',
      icon: MapPin,
      accent: 'teal' as const,
      title: t.welcomeCard2Title,
      description: t.welcomeCard2Desc,
      onClick: onOpenMap,
    },
    {
      key: 'businesses',
      icon: Store,
      accent: 'teal' as const,
      title: t.welcomeCard3Title,
      description: t.welcomeCard3Desc,
      onClick: onOpenBusinesses,
    },
  ];

  const themeLabel =
    themeMode === 'dark'
      ? t.themeDark
      : themeMode === 'light'
        ? t.themeLight
        : t.themeAuto;

  return (
    <main className="relative flex min-h-screen flex-col justify-between bg-white px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#111318] transition-colors sm:px-8 sm:py-7 dark:bg-[#0b0d11] dark:text-[#f3f4f6]">
      {/* Clean Single-Row Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <span className="font-display text-xl font-semibold tracking-tight text-[#111318] whitespace-nowrap dark:text-white">
          Motupe<span className="text-[#ef8606]">360°</span>
        </span>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onCycleTheme}
            aria-label={`${t.themeLabel}: ${themeLabel}`}
            title={`${t.themeLabel}: ${themeLabel}`}
            className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] px-2.5 text-xs font-bold text-[#111318] whitespace-nowrap transition-colors hover:bg-[#ebedf2] dark:border-[#262c38] dark:bg-[#151922] dark:text-[#f3f4f6] dark:hover:bg-[#1e2430] cursor-pointer"
          >
            {themeMode === 'dark' ? (
              <Moon size={15} className="text-[#ef8606]" />
            ) : themeMode === 'light' ? (
              <Sun size={15} className="text-[#ef8606]" />
            ) : (
              <Monitor size={15} className="text-[#0d9488] dark:text-[#2dd4bf]" />
            )}
            <span className="hidden xs:inline sm:inline">{themeLabel}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLargeText}
            aria-pressed={largeText}
            title={largeText ? t.textSizeNormal : t.textSizeLarge}
            className={`flex min-h-[42px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              largeText
                ? 'border-[#111318] bg-[#111318] text-white dark:border-[#ef8606] dark:bg-[#ef8606] dark:text-white'
                : 'border-[#e4e7ec] bg-[#f6f7f9] text-[#111318] hover:bg-[#ebedf2] dark:border-[#262c38] dark:bg-[#151922] dark:text-[#f3f4f6] dark:hover:bg-[#1e2430]'
            }`}
          >
            <Type size={15} className={largeText ? 'text-[#ef8606] dark:text-white' : 'text-[#0d9488] dark:text-[#2dd4bf]'} />
            <span>{largeText ? t.textSizeNormal : t.textSizeLarge}</span>
          </button>

          <div className="flex min-h-[42px] items-center rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] p-1 text-xs font-bold dark:border-[#262c38] dark:bg-[#151922]">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  setIsSpeaking(false);
                }
                onChangeLang('es');
              }}
              className={`min-h-[32px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'es'
                  ? 'bg-[#111318] text-white dark:bg-[#ef8606] dark:text-white'
                  : 'text-[#4b5563] hover:text-[#111318] dark:text-[#9ca3af] dark:hover:text-white'
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  setIsSpeaking(false);
                }
                onChangeLang('en');
              }}
              className={`min-h-[32px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'en'
                  ? 'bg-[#111318] text-white dark:bg-[#ef8606] dark:text-white'
                  : 'text-[#4b5563] hover:text-[#111318] dark:text-[#9ca3af] dark:hover:text-white'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero & Quick-Start Guide */}
      <div className="mx-auto my-auto w-full max-w-5xl py-5 sm:py-8">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10">
          {/* Animated Logo Column (Seamless, No Card/Box Overlay) */}
          <div className="order-1 flex flex-col items-center md:order-2 md:col-span-6">
            <div className="relative flex w-full max-w-md items-center justify-center">
              <div
                aria-hidden="true"
                className="pointer-events-none hidden dark:block absolute inset-x-3 inset-y-1 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.98)_40%,rgba(244,245,247,0.82)_62%,transparent_80%)]"
              />
              {!videoFailed ? (
                <>
                  <video
                    ref={heroVideoRef}
                    src={LOGO_VIDEO_SRC}
                    poster="/assets/logo-grande.png"
                    autoPlay
                    loop
                    muted={videoMuted}
                    playsInline
                    preload="auto"
                    onError={() => setVideoFailed(true)}
                    className="motupe-logo-mask relative aspect-video w-full object-contain mix-blend-multiply dark:mix-blend-normal"
                  />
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
                    className="absolute right-2 bottom-2 flex h-10 w-10 items-center justify-center rounded-full border border-[#e4e7ec] bg-white/90 text-[#111318] shadow-xs backdrop-blur-xs transition-colors hover:bg-white dark:border-[#2a3140] dark:bg-[#141820]/90 dark:text-white cursor-pointer"
                  >
                    {videoMuted ? (
                      <Volume2 size={17} className="text-[#0d9488] dark:text-[#2dd4bf]" />
                    ) : (
                      <VolumeX size={17} className="text-[#ef8606]" />
                    )}
                  </button>
                </>
              ) : (
                <div className="flex items-center justify-center py-4">
                  <img
                    src="/assets/logo-grande.png"
                    alt="Motupe360"
                    className="motupe-logo-animated h-44 w-44 object-contain sm:h-52 sm:w-52"
                  />
                </div>
              )}
            </div>

            {/* Clean Unboxed Creator Attribution */}
            <div className="mt-2 flex items-center gap-3 px-2 py-1">
              <img
                src="/assets/logo_junior_mattos.png"
                alt="Junior Mattos"
                className="h-10 w-10 shrink-0 rounded-full border border-[#e4e7ec] object-cover dark:border-[#2a3140]"
              />
              <div className="min-w-0 text-left">
                <p className="text-[11px] font-bold text-[#0d9488] dark:text-[#2dd4bf]">
                  {lang === 'en' ? 'Created by' : 'Creada por'}
                </p>
                <p className="font-display truncate text-sm font-semibold text-[#111318] dark:text-white">
                  Junior Mattos
                </p>
                <p className="truncate text-xs text-[#4b5563] dark:text-[#9ca3af]">
                  {lang === 'en'
                    ? 'Development & 360° photography'
                    : 'Desarrollo, diseño y fotografía 360°'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Welcome & Action Column */}
          <div className="order-2 flex flex-col items-center text-center md:order-1 md:col-span-6 md:items-start md:text-left">
            <p className="text-sm font-bold tracking-wide text-[#0d9488] dark:text-[#2dd4bf]">
              Lambayeque · Perú
            </p>
            <h1 className="font-display mt-1.5 text-3xl font-semibold tracking-tight text-[#111318] sm:text-5xl dark:text-white">
              {t.welcomeTitle}
            </h1>
            <p className="mt-3 max-w-lg text-base leading-relaxed font-medium text-[#374151] sm:text-lg dark:text-[#cbd5e1]">
              {t.welcomeSubtitle}
            </p>

            <div className="mt-6 flex w-full max-w-md flex-col gap-3">
              <button
                type="button"
                onClick={onEnterGallery}
                className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl bg-[#ef8606] px-6 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#d97704] active:scale-[0.99] sm:text-lg cursor-pointer"
              >
                <Compass size={22} />
                <span>{t.galleryButton}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleWelcomeVoice}
                className={`flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border px-5 text-sm font-bold transition-colors sm:text-base cursor-pointer ${
                  isSpeaking
                    ? 'border-[#0d9488] bg-[#0d9488] text-white'
                    : 'border-[#d6dbe3] bg-[#f6f7f9] text-[#111318] hover:bg-[#ebedf2] dark:border-[#2a3140] dark:bg-[#151922] dark:text-[#f3f4f6] dark:hover:bg-[#1e2430]'
                }`}
              >
                {isSpeaking ? (
                  <Square size={17} className="fill-current text-white" />
                ) : (
                  <Volume2 size={20} className="text-[#0d9488] dark:text-[#2dd4bf]" />
                )}
                <span>{isSpeaking ? t.welcomeAudioStop : t.welcomeAudioPlay}</span>
              </button>

              <PWAInstallButton variant="full" lang={lang} />
            </div>
          </div>
        </div>

        {/* Interactive 3-Card Quick Start */}
        <section aria-labelledby="welcome-quick-heading" className="mt-8 sm:mt-10">
          <h2
            id="welcome-quick-heading"
            className="font-display text-lg font-semibold text-[#111318] sm:text-xl dark:text-white"
          >
            {t.welcomeQuickTitle}
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {quickActions.map((item) => {
              const Icon = item.icon;
              const isTeal = item.accent === 'teal';
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="group flex min-h-[96px] w-full items-center gap-4 rounded-2xl border border-[#e4e7ec] bg-[#f8f9fb] p-4 text-left transition-all hover:border-[#ef8606] hover:bg-white hover:shadow-sm active:scale-[0.99] dark:border-[#242a36] dark:bg-[#141820] dark:hover:border-[#ef8606] dark:hover:bg-[#191f2a] cursor-pointer"
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isTeal
                        ? 'bg-[#e6f7f5] text-[#0d9488] group-hover:bg-[#0d9488] group-hover:text-white dark:bg-[#0d9488]/20 dark:text-[#2dd4bf] dark:group-hover:bg-[#0d9488] dark:group-hover:text-white'
                        : 'bg-[#fff3e3] text-[#ef8606] group-hover:bg-[#ef8606] group-hover:text-white dark:bg-[#ef8606]/20 dark:text-[#fb923c] dark:group-hover:bg-[#ef8606] dark:group-hover:text-white'
                    }`}
                  >
                    <Icon size={24} strokeWidth={2.1} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold text-[#111318] dark:text-white">
                      {item.title}
                    </p>
                    <p className="mt-1 text-sm leading-snug text-[#4b5563] dark:text-[#9ca3af]">
                      {item.description}
                    </p>
                  </div>
                  <ChevronRight
                    size={20}
                    className="shrink-0 text-[#6b7280] transition-transform group-hover:translate-x-0.5 group-hover:text-[#ef8606] dark:text-[#9ca3af]"
                  />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Clear Editorial Footer */}
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-1.5 border-t border-[#e4e7ec] pt-4 text-center text-xs font-medium text-[#4b5563] sm:flex-row sm:text-left dark:border-[#242a36] dark:text-[#9ca3af]">
        <span>
          Motupe360° · {lang === 'en' ? 'Cultural & 360° Guide' : 'Guía Cultural e Inmersiva 360°'}
        </span>
        <span>
          {lang === 'en'
            ? `© ${new Date().getFullYear()} Junior Mattos · All rights reserved.`
            : `© ${new Date().getFullYear()} Junior Mattos · Todos los derechos reservados.`}
        </span>
      </footer>
    </main>
  );
};
