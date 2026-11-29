import React, { useCallback, useEffect, useRef, useState } from 'react';

const LOGO_VIDEO_SRC = '/assets/aistudio/log_animado_fast.mp4';

type StartupSplashProps = {
  onStartExit?: () => void;
  onFinish: () => void;
};

export const StartupSplash: React.FC<StartupSplashProps> = ({
  onStartExit,
  onFinish,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const [videoVisible, setVideoVisible] = useState(false);
  const finishedRef = useRef(false);

  const dismissSplash = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onStartExit?.();
    setIsExiting(true);
    window.setTimeout(() => {
      onFinish();
    }, 260);
  }, [onFinish, onStartExit]);

  useEffect(() => {
    let fallbackTimer: number | undefined;

    const safetyTimer = window.setTimeout(() => {
      dismissSplash();
    }, 6800);

    // If connection is too slow to start decoding within 2.4s, enter home smoothly
    const loadTimeout = window.setTimeout(() => {
      const el = videoRef.current;
      if (el && el.readyState < 2) {
        dismissSplash();
      }
    }, 2400);

    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.playbackRate = 1.25;
      videoEl.play().catch(() => {
        fallbackTimer = window.setTimeout(() => {
          dismissSplash();
        }, 400);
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
      className={`fixed inset-0 z-50 flex items-center justify-center bg-white px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-opacity duration-250 ${
        isExiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-label="Motupe360"
    >
      <div className="relative flex w-full max-w-2xl items-center justify-center">
        <video
          ref={videoRef}
          src={LOGO_VIDEO_SRC}
          autoPlay
          muted
          playsInline
          preload="auto"
          onLoadedMetadata={(e) => {
            e.currentTarget.playbackRate = 1.25;
          }}
          onPlaying={() => setVideoVisible(true)}
          onEnded={dismissSplash}
          onError={dismissSplash}
          className={`motupe-logo-mask relative aspect-video w-full object-contain mix-blend-multiply transition-opacity duration-150 ${
            videoVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    </div>
  );
};
