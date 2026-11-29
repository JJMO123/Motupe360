import {
  ChevronRight,
  Compass,
  MapPin,
  Square,
  Store,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { Language, uiText } from '../i18n/translations';

const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_fast.mp4';

type WelcomeScreenProps = {
  onEnterGallery: () => void;
  onOpenMap: () => void;
  onOpenBusinesses: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  canPlayVideo?: boolean;
  lang: Language;
  onChangeLang: (lang: Language) => void;
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onEnterGallery,
  onOpenMap,
  onOpenBusinesses,
  largeText,
  onToggleLargeText,
  canPlayVideo = true,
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
      accent: 'black' as const,
      title: t.welcomeCard2Title,
      description: t.welcomeCard2Desc,
      onClick: onOpenMap,
    },
    {
      key: 'businesses',
      icon: Store,
      accent: 'orange' as const,
      title: t.welcomeCard3Title,
      description: t.welcomeCard3Desc,
      onClick: onOpenBusinesses,
    },
  ];

  return (
    <main className="relative flex min-h-screen flex-col justify-between bg-white px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-[#111318] sm:px-8 sm:py-7">
      {/* Luxury Single-Row Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#ef8606]" aria-hidden="true" />
          <span className="font-display text-xl font-semibold tracking-tight text-[#111318] whitespace-nowrap">
            Motupe<span className="text-[#ef8606]">360°</span>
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
                ? 'border-[#111318] bg-[#111318] text-white'
                : 'border-[#e6e7eb] bg-[#f7f7f8] text-[#111318] hover:border-[#111318]/25 hover:bg-[#efeff2]'
            }`}
          >
            <Type size={15} className="text-[#ef8606]" />
            <span>{largeText ? t.textSizeNormal : t.textSizeLarge}</span>
          </button>

          <div className="flex min-h-[42px] items-center rounded-xl border border-[#e6e7eb] bg-[#f7f7f8] p-1 text-xs font-bold">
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
                  ? 'bg-[#111318] text-white shadow-2xs'
                  : 'text-[#525866] hover:text-[#111318]'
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
                  ? 'bg-[#111318] text-white shadow-2xs'
                  : 'text-[#525866] hover:text-[#111318]'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero & Quick-Start Guide */}
      <div className="mx-auto my-auto w-full max-w-5xl py-6 sm:py-9">
        <div className="grid grid-cols-1 items-center gap-7 md:grid-cols-12 md:gap-12">
          {/* Animated Logo Column (Seamless White Canvas, Zero Box Seam) */}
          <div className="order-1 flex flex-col items-center md:order-2 md:col-span-6">
            <div className="relative flex w-full max-w-md items-center justify-center">
              {/* Subtle ambient warm halo that never reads as a rectangular card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle,rgba(239,134,6,0.06)_0%,transparent_70%)]"
              />
              {canPlayVideo && !videoFailed ? (
                <>
                  <div className="motupe-logo-mask relative w-full overflow-hidden bg-white">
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
                    className="absolute right-2 bottom-2 flex h-10 w-10 items-center justify-center rounded-full border border-[#e6e7eb] bg-white/95 text-[#111318] shadow-[0_6px_16px_rgba(17,19,24,0.1)] backdrop-blur-xs transition-all hover:border-[#111318]/30 hover:bg-white cursor-pointer"
                  >
                    {videoMuted ? (
                      <Volume2 size={17} className="text-[#111318]" />
                    ) : (
                      <VolumeX size={17} className="text-[#ef8606]" />
                    )}
                  </button>
                </>
              ) : (
                <div className="aspect-video w-full bg-white" />
              )}
            </div>

            {/* Clean Unboxed Creator Attribution */}
            <div className="mt-2 flex items-center gap-3 px-2 py-1">
              <img
                src="/assets/logo_junior_mattos.png"
                alt="Junior Mattos"
                className="h-10 w-10 shrink-0 rounded-full border border-[#e6e7eb] object-cover shadow-2xs"
              />
              <div className="min-w-0 text-left">
                <p className="text-[11px] font-bold tracking-wider text-[#ef8606] uppercase">
                  {lang === 'en' ? 'Created by' : 'Creada por'}
                </p>
                <p className="font-display truncate text-sm font-semibold text-[#111318]">
                  Junior Mattos
                </p>
                <p className="truncate text-xs text-[#525866]">
                  {lang === 'en'
                    ? 'Development & 360° photography'
                    : 'Desarrollo, diseño y fotografía 360°'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Welcome & Action Column */}
          <div className="order-2 flex flex-col items-center text-center md:order-1 md:col-span-6 md:items-start md:text-left">
            <div className="flex items-center gap-2.5">
              <span className="hidden h-[2px] w-6 bg-[#ef8606] md:inline-block" aria-hidden="true" />
              <p className="text-xs font-bold tracking-[0.16em] text-[#111318] uppercase">
                Lambayeque · Perú
              </p>
            </div>

            <h1 className="font-display mt-2.5 text-3xl font-semibold tracking-tight text-[#111318] sm:text-5xl sm:leading-[1.1]">
              {t.welcomeTitle}
            </h1>
            <p className="mt-3.5 max-w-lg text-base leading-relaxed font-medium text-[#525866] sm:text-lg">
              {t.welcomeSubtitle}
            </p>

            <div className="mt-7 flex w-full max-w-md flex-col gap-3">
              <button
                type="button"
                onClick={onEnterGallery}
                className="flex min-h-[56px] w-full items-center justify-center gap-3 rounded-2xl bg-[#ef8606] px-6 text-base font-bold text-white shadow-[0_12px_28px_-8px_rgba(239,134,6,0.5)] transition-all hover:-translate-y-0.5 hover:bg-[#d97704] active:scale-[0.99] sm:text-lg cursor-pointer"
              >
                <Compass size={22} />
                <span>{t.galleryButton}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleWelcomeVoice}
                className={`flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border px-5 text-sm font-bold transition-colors sm:text-base cursor-pointer ${
                  isSpeaking
                    ? 'border-[#111318] bg-[#111318] text-white shadow-sm'
                    : 'border-[#e6e7eb] bg-[#f7f7f8] text-[#111318] hover:border-[#111318]/30 hover:bg-[#efeff2]'
                }`}
              >
                {isSpeaking ? (
                  <Square size={17} className="fill-current text-[#ef8606]" />
                ) : (
                  <Volume2 size={20} className="text-[#ef8606]" />
                )}
                <span>{isSpeaking ? t.welcomeAudioStop : t.welcomeAudioPlay}</span>
              </button>

              <PWAInstallButton variant="full" lang={lang} />
            </div>
          </div>
        </div>

        {/* Luxury 3-Card Quick Start */}
        <section aria-labelledby="welcome-quick-heading" className="mt-10 sm:mt-12">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="welcome-quick-heading"
              className="font-display text-lg font-semibold text-[#111318] sm:text-xl"
            >
              {t.welcomeQuickTitle}
            </h2>
            <span className="hidden h-px flex-1 bg-[#eceef2] sm:block sm:ml-4" aria-hidden="true" />
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {quickActions.map((item) => {
              const Icon = item.icon;
              const isBlack = item.accent === 'black';
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="group flex min-h-[98px] w-full items-center gap-4 rounded-2xl border border-[#e6e7eb] bg-white p-4 text-left shadow-[0_2px_10px_rgba(17,19,24,0.03)] transition-all hover:-translate-y-0.5 hover:border-[#ef8606] hover:shadow-[0_14px_30px_-14px_rgba(17,19,24,0.14)] active:scale-[0.99] cursor-pointer"
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      isBlack
                        ? 'bg-[#111318] text-[#ef8606] group-hover:bg-[#ef8606] group-hover:text-white'
                        : 'bg-[#fff5e8] text-[#ef8606] group-hover:bg-[#ef8606] group-hover:text-white'
                    }`}
                  >
                    <Icon size={23} strokeWidth={2.1} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold text-[#111318]">
                      {item.title}
                    </p>
                    <p className="mt-1 text-sm leading-snug text-[#525866]">
                      {item.description}
                    </p>
                  </div>
                  <ChevronRight
                    size={20}
                    className="shrink-0 text-[#9ca3af] transition-transform group-hover:translate-x-1 group-hover:text-[#ef8606]"
                  />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Clear Editorial Footer */}
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-1.5 border-t border-[#eceef2] pt-4 text-center text-xs font-medium text-[#525866] sm:flex-row sm:text-left">
        <span>
          Motupe<strong className="font-bold text-[#111318]">360°</strong> ·{' '}
          {lang === 'en' ? 'Cultural & 360° Guide' : 'Guía Cultural e Inmersiva 360°'}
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
