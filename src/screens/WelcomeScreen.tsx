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

const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_a1354e1a.mp4';

type WelcomeScreenProps = {
  onEnterGallery: () => void;
  onOpenMap: () => void;
  onOpenBusinesses: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onEnterGallery,
  onOpenMap,
  onOpenBusinesses,
  largeText,
  onToggleLargeText,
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
      title: t.welcomeCard1Title,
      description: t.welcomeCard1Desc,
      onClick: onEnterGallery,
    },
    {
      key: 'map',
      icon: MapPin,
      title: t.welcomeCard2Title,
      description: t.welcomeCard2Desc,
      onClick: onOpenMap,
    },
    {
      key: 'businesses',
      icon: Store,
      title: t.welcomeCard3Title,
      description: t.welcomeCard3Desc,
      onClick: onOpenBusinesses,
    },
  ];

  return (
    <main className="relative flex min-h-screen flex-col justify-between bg-[#f8f7f4] px-4 py-5 sm:px-8 sm:py-7">
      {/* Clean Single-Row Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <span className="font-display text-xl font-semibold tracking-tight text-[#1c1611] whitespace-nowrap">
          Motupe<span className="text-[#ef8606]">360°</span>
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLargeText}
            aria-pressed={largeText}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              largeText
                ? 'border-[#1c1611] bg-[#1c1611] text-white'
                : 'border-[#dcd6cc] bg-white text-[#1c1611] hover:bg-[#f1eee8]'
            }`}
          >
            <Type size={15} className={largeText ? 'text-[#ef8606]' : 'text-[#d97704]'} />
            <span>{largeText ? t.textSizeNormal : t.textSizeLarge}</span>
          </button>

          <div className="flex min-h-[44px] items-center rounded-xl border border-[#dcd6cc] bg-white p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                  window.speechSynthesis.cancel();
                  setIsSpeaking(false);
                }
                onChangeLang('es');
              }}
              className={`min-h-[34px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'es' ? 'bg-[#1c1611] text-white' : 'text-[#4a4138] hover:text-[#1c1611]'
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
              className={`min-h-[34px] rounded-lg px-2.5 transition-colors cursor-pointer ${
                lang === 'en' ? 'bg-[#1c1611] text-white' : 'text-[#4a4138] hover:text-[#1c1611]'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero & Quick-Start Guide */}
      <div className="mx-auto my-auto w-full max-w-5xl py-6 sm:py-8">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-12 md:gap-10">
          <div className="flex flex-col items-center text-center md:col-span-6 md:items-start md:text-left">
            <p className="text-sm font-bold tracking-wide text-[#d97704]">
              Lambayeque · Perú
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight text-[#1c1611] sm:text-5xl">
              {t.welcomeTitle}
            </h1>
            <p className="mt-3 max-w-lg text-base leading-relaxed font-medium text-[#3f372f] sm:text-lg">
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
                    ? 'border-[#1c1611] bg-[#1c1611] text-white'
                    : 'border-[#dcd6cc] bg-white text-[#1c1611] hover:bg-[#f1eee8]'
                }`}
              >
                {isSpeaking ? (
                  <Square size={17} className="fill-current text-[#ef8606]" />
                ) : (
                  <Volume2 size={20} className="text-[#d97704]" />
                )}
                <span>{isSpeaking ? t.welcomeAudioStop : t.welcomeAudioPlay}</span>
              </button>

              <PWAInstallButton variant="full" lang={lang} />
            </div>
          </div>

          <div className="flex flex-col items-center md:col-span-6">
            <div className="relative flex w-full max-w-md flex-col items-center overflow-hidden rounded-3xl border border-[#e5e0d8] bg-white px-5 pt-5 pb-5 shadow-xs sm:px-6 sm:pt-6 sm:pb-6">
              <div className="relative w-full overflow-hidden rounded-2xl border border-[#efeae1] bg-[#f5f4f2]">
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
                      className="aspect-video w-full object-contain"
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
                      className="absolute right-2.5 bottom-2.5 flex h-10 w-10 items-center justify-center rounded-full border border-[#dcd6cc] bg-white/90 text-[#1c1611] shadow-xs backdrop-blur-xs transition-colors hover:bg-white cursor-pointer"
                    >
                      {videoMuted ? (
                        <Volume2 size={17} className="text-[#d97704]" />
                      ) : (
                        <VolumeX size={17} className="text-[#1c1611]" />
                      )}
                    </button>
                  </>
                ) : (
                  <div className="flex items-center justify-center py-6">
                    <img
                      src="/assets/logo-grande.png"
                      alt="Motupe360"
                      className="motupe-logo-animated h-44 w-44 object-contain sm:h-52 sm:w-52"
                    />
                  </div>
                )}
              </div>

              <div className="mt-4 flex w-full items-center gap-3 border-t border-[#efeae1] pt-4">
                <img
                  src="/assets/logo_junior_mattos.png"
                  alt="Junior Mattos"
                  className="h-11 w-11 shrink-0 rounded-full border border-[#e5e0d8] object-cover"
                />
                <div className="min-w-0 text-left">
                  <p className="text-xs font-bold text-[#d97704]">
                    {lang === 'en' ? 'Created by' : 'Creada por'}
                  </p>
                  <p className="font-display truncate text-base font-semibold text-[#1c1611]">
                    Junior Mattos
                  </p>
                  <p className="truncate text-xs font-medium text-[#4a4138]">
                    {lang === 'en'
                      ? 'Development & 360° photography'
                      : 'Desarrollo, diseño y fotografía 360°'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive 3-Card Quick Start for Easy Understanding */}
        <section aria-labelledby="welcome-quick-heading" className="mt-8 sm:mt-10">
          <h2
            id="welcome-quick-heading"
            className="font-display text-lg font-semibold text-[#1c1611] sm:text-xl"
          >
            {t.welcomeQuickTitle}
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {quickActions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="group flex min-h-[96px] w-full items-center gap-4 rounded-2xl border border-[#dcd6cc] bg-white p-4 text-left transition-all hover:border-[#ef8606] hover:shadow-sm active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#fff4e6] text-[#d97704] transition-colors group-hover:bg-[#ef8606] group-hover:text-white">
                    <Icon size={24} strokeWidth={2.1} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold text-[#1c1611]">
                      {item.title}
                    </p>
                    <p className="mt-1 text-sm leading-snug text-[#4a4138]">
                      {item.description}
                    </p>
                  </div>
                  <ChevronRight
                    size={20}
                    className="shrink-0 text-[#6e655b] transition-transform group-hover:translate-x-0.5 group-hover:text-[#d97704]"
                  />
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Clear Editorial Footer */}
      <footer className="mx-auto flex w-full max-w-5xl flex-col items-center justify-between gap-1.5 border-t border-[#e5e0d8] pt-4 text-center text-xs font-medium text-[#4a4138] sm:flex-row sm:text-left">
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
