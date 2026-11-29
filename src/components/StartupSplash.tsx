import { ArrowRight, Volume2, VolumeX } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Language, uiText } from '../i18n/translations';

const INTRO_PLAYED_SESSION_KEY = 'motupe360_intro_played';
const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_a1354e1a.mp4';

type StartupSplashProps = {
  lang: Language;
  onFinish: () => void;
};

export const StartupSplash: React.FC<StartupSplashProps> = ({
  lang,
  onFinish,
}) => {
  const t = uiText[lang];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const finishedRef = useRef(false);

  const dismissSplash = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try {
      window.sessionStorage.setItem(INTRO_PLAYED_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setIsExiting(true);
    window.setTimeout(() => {
      onFinish();
    }, 320);
  }, [onFinish]);

  useEffect(() => {
    const safetyTimer = window.setTimeout(() => {
      dismissSplash();
    }, 10500);

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.play().catch(() => {
        // Ignore autoplay promise rejection if browser blocks unmuted/autoplay
      });
    }

    return () => {
      window.clearTimeout(safetyTimer);
    };
  }, [dismissSplash]);

  const handleToggleSound = () => {
    const videoEl = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoEl) {
      videoEl.muted = nextMuted;
      if (!nextMuted && videoEl.paused) {
        videoEl.play().catch(() => {
          // ignore
        });
      }
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#f4f3f1] px-4 py-6 transition-opacity duration-300 ${
        isExiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Motupe360"
    >
      <div className="flex w-full max-w-2xl flex-col items-center">
        <div className="relative w-full overflow-hidden rounded-3xl border border-[#e5e0d8] bg-white shadow-lg">
          <video
            ref={videoRef}
            src={LOGO_VIDEO_SRC}
            poster="/assets/logo-grande.png"
            autoPlay
            muted={isMuted}
            playsInline
            preload="auto"
            onEnded={dismissSplash}
            onError={dismissSplash}
            className="aspect-video w-full bg-[#f5f4f2] object-contain"
          />
        </div>

        <div className="mt-5 flex items-center gap-2.5 text-sm font-medium text-[#3f372f]">
          <img
            src="/assets/logo_junior_mattos.png"
            alt="Junior Mattos"
            className="h-8 w-8 rounded-full border border-[#dcd6cc] object-cover"
          />
          <span>
            {lang === 'en' ? 'Created by ' : 'Creada por '}
            <strong className="font-semibold text-[#1c1611]">Junior Mattos</strong>
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleToggleSound}
            className="flex min-h-[46px] items-center gap-2 rounded-xl border border-[#dcd6cc] bg-white px-4 text-sm font-semibold text-[#1c1611] transition-colors hover:bg-[#efeae1] cursor-pointer"
          >
            {isMuted ? (
              <Volume2 size={18} className="text-[#d97704]" />
            ) : (
              <VolumeX size={18} className="text-[#1c1611]" />
            )}
            <span>{isMuted ? t.splashUnmute : t.splashMute}</span>
          </button>

          <button
            type="button"
            onClick={dismissSplash}
            className="flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1c1611] px-5 text-sm font-bold text-white transition-colors hover:bg-[#332920] cursor-pointer"
          >
            <span>{t.splashSkip}</span>
            <ArrowRight size={17} className="text-[#ef8606]" />
          </button>
        </div>
      </div>
    </div>
  );
};
