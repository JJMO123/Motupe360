import React, { useCallback, useEffect, useRef, useState } from 'react';

const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_a1354e1a.mp4';

type StartupSplashProps = {
  onFinish: () => void;
};

export const StartupSplash: React.FC<StartupSplashProps> = ({ onFinish }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const finishedRef = useRef(false);

  const dismissSplash = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setIsExiting(true);
    window.setTimeout(() => {
      onFinish();
    }, 300);
  }, [onFinish]);

  useEffect(() => {
    let fallbackTimer: number | undefined;
    const safetyTimer = window.setTimeout(() => {
      dismissSplash();
    }, 10500);

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.play().catch(() => {
        fallbackTimer = window.setTimeout(() => {
          dismissSplash();
        }, 1600);
      });
    }

    return () => {
      window.clearTimeout(safetyTimer);
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [dismissSplash]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#f4f4f4] px-3 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-opacity duration-300 ${
        isExiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-label="Motupe360"
    >
      <video
        ref={videoRef}
        src={LOGO_VIDEO_SRC}
        poster="/assets/logo-grande.png"
        autoPlay
        muted
        playsInline
        preload="auto"
        onEnded={dismissSplash}
        onError={dismissSplash}
        className="aspect-video w-full max-w-2xl object-contain"
      />
    </div>
  );
};
