import React, { useCallback, useEffect, useRef, useState } from 'react';

const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_fast.mp4';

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
    }, 280);
  }, [onFinish]);

  useEffect(() => {
    let fallbackTimer: number | undefined;

    const safetyTimer = window.setTimeout(() => {
      dismissSplash();
    }, 7600);

    // If slow cellular connection cannot buffer within 2.8s, proceed smoothly to home
    const loadTimeout = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.readyState < 2) {
        dismissSplash();
      }
    }, 2800);

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.playbackRate = 1.25;
      videoEl.play().catch(() => {
        fallbackTimer = window.setTimeout(() => {
          dismissSplash();
        }, 1200);
      });
    }

    return () => {
      window.clearTimeout(safetyTimer);
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      if (loadTimeout !== undefined) window.clearTimeout(loadTimeout);
    };
  }, [dismissSplash]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-opacity duration-300 dark:bg-[#0b0d11] ${
        isExiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-label="Motupe360"
    >
      <div className="relative flex w-full max-w-2xl items-center justify-center">
        <div
          aria-hidden="true"
          className="pointer-events-none hidden dark:block absolute inset-x-4 inset-y-2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.98)_40%,rgba(244,245,247,0.85)_62%,transparent_80%)] blur-xs"
        />
        <video
          ref={videoRef}
          src={LOGO_VIDEO_SRC}
          poster="/assets/logo-grande.png"
          autoPlay
          muted
          playsInline
          preload="auto"
          onLoadedMetadata={(e) => {
            e.currentTarget.playbackRate = 1.25;
          }}
          onEnded={dismissSplash}
          onError={dismissSplash}
          className="motupe-logo-mask relative aspect-video w-full object-contain mix-blend-multiply dark:mix-blend-normal"
        />
      </div>
    </div>
  );
};
