import { Compass, Info, Minus, Plus, RotateCw, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PlaceHotspot } from '../data/places';
import { Language, uiText } from '../i18n/translations';

type PannellumViewerInstance = {
  destroy: () => void;
  resize: () => void;
  getHfov: () => number;
  setHfov: (hfov: number, animated?: boolean | number) => void;
  startAutoRotate: (speed?: number) => void;
  stopAutoRotate: () => void;
  isOrientationSupported?: () => boolean;
  startOrientation?: () => void;
  stopOrientation?: () => void;
};

declare global {
  interface Window {
    pannellum?: {
      viewer: (
        container: HTMLElement | string,
        config: Record<string, unknown>
      ) => PannellumViewerInstance;
    };
  }
}

type PanoramaViewerProps = {
  imageUrl: string;
  alt: string;
  isFullscreen: boolean;
  hotspots?: PlaceHotspot[];
  lang: Language;
  externalAutoRotate?: boolean;
  panoramaMode?: 'auto' | 'spherical' | 'wide';
};

export const PanoramaViewer: React.FC<PanoramaViewerProps> = ({
  imageUrl,
  alt,
  isFullscreen,
  hotspots = [],
  lang,
  externalAutoRotate = false,
  panoramaMode = 'auto',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<PannellumViewerInstance | null>(null);
  const [useFallback, setUseFallback] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeHotspot, setActiveHotspot] = useState<PlaceHotspot | null>(null);
  const [isAutoRotating, setIsAutoRotating] = useState(false);
  const [isGyroActive, setIsGyroActive] = useState(false);
  const [gyroSupported, setGyroSupported] = useState(false);
  const [controlNotice, setControlNotice] = useState<string | null>(null);
  const [panOffset, setPanOffset] = useState({ x: 50, y: 50 });
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 50,
    origY: 50,
  });

  useEffect(() => {
    setActiveHotspot(null);
    setIsAutoRotating(externalAutoRotate);
    setIsGyroActive(false);
  }, [imageUrl, externalAutoRotate]);

  useEffect(() => {
    if (!controlNotice) return;
    const timer = window.setTimeout(() => setControlNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [controlNotice]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setUseFallback(false);

    const resolvePanoramaAngles = async (): Promise<{
      haov: number;
      vaov: number;
      minPitch: number;
      maxPitch: number;
    }> => {
      if (panoramaMode === 'spherical') {
        return { haov: 360, vaov: 180, minPitch: -90, maxPitch: 90 };
      }
      if (panoramaMode === 'wide') {
        return { haov: 360, vaov: 85, minPitch: -35, maxPitch: 35 };
      }
      try {
        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
          img.onerror = () => reject(new Error('Image probe failed'));
          img.src = imageUrl;
        });
        const ratio = dims.w / Math.max(1, dims.h);
        if (ratio > 2.25) {
          const computedVaov = Math.max(55, Math.min(115, Math.round(360 / ratio)));
          const halfPitch = Math.max(20, Math.round(computedVaov / 2) - 4);
          return { haov: 360, vaov: computedVaov, minPitch: -halfPitch, maxPitch: halfPitch };
        }
        if (ratio < 1.65) {
          return { haov: 150, vaov: 95, minPitch: -35, maxPitch: 35 };
        }
      } catch {
        // default to standard equirectangular
      }
      return { haov: 360, vaov: 180, minPitch: -90, maxPitch: 90 };
    };

    const initViewer = async () => {
      if (cancelled || !containerRef.current) return;
      if (!window.pannellum) {
        setUseFallback(true);
        setIsLoading(false);
        return;
      }

      const angles = await resolvePanoramaAngles();
      if (cancelled || !containerRef.current) return;

      try {
        if (viewerRef.current) {
          viewerRef.current.destroy();
          viewerRef.current = null;
        }

        const pannellumHotSpots = hotspots.map((spot) => ({
          pitch: spot.pitch,
          yaw: spot.yaw,
          cssClass: 'motupe-hotspot',
          createTooltipFunc: (hotSpotDiv: HTMLElement) => {
            hotSpotDiv.setAttribute(
              'aria-label',
              lang === 'en' ? spot.titleEn : spot.title
            );
            hotSpotDiv.setAttribute(
              'title',
              lang === 'en' ? spot.titleEn : spot.title
            );
          },
          clickHandlerFunc: () => {
            setActiveHotspot(spot);
          },
        }));

        const instance = window.pannellum.viewer(containerRef.current, {
          type: 'equirectangular',
          panorama: imageUrl,
          autoLoad: true,
          showControls: false,
          showFullscreenCtrl: false,
          showZoomCtrl: false,
          compass: false,
          haov: angles.haov,
          vaov: angles.vaov,
          minPitch: angles.minPitch,
          maxPitch: angles.maxPitch,
          hotSpots: pannellumHotSpots,
          ...(externalAutoRotate ? { autoRotate: -3 } : {}),
        });
        viewerRef.current = instance;
        try {
          setGyroSupported(Boolean(instance.isOrientationSupported?.()));
        } catch {
          setGyroSupported(false);
        }
        setIsLoading(false);
      } catch {
        setUseFallback(true);
        setIsLoading(false);
      }
    };

    if (window.pannellum) {
      void initViewer();
    } else {
      const timer = window.setTimeout(() => {
        void initViewer();
      }, 600);
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    return () => {
      cancelled = true;
      if (viewerRef.current) {
        try {
          viewerRef.current.destroy();
        } catch {
          // ignore cleanup error
        }
        viewerRef.current = null;
      }
    };
  }, [imageUrl, hotspots, lang, externalAutoRotate, panoramaMode]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || isLoading) return;
    try {
      if (externalAutoRotate) {
        viewer.startAutoRotate(-3);
        setIsAutoRotating(true);
      } else {
        viewer.stopAutoRotate();
        setIsAutoRotating(false);
      }
    } catch {
      // ignore autorotate error
    }
  }, [externalAutoRotate, isLoading]);

  useEffect(() => {
    const handleResize = () => {
      try {
        viewerRef.current?.resize();
      } catch {
        // ignore resize error
      }
    };
    const timer = window.setTimeout(handleResize, 60);
    window.addEventListener('resize', handleResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [isFullscreen]);

  const t = uiText[lang];

  const handleZoom = (delta: number) => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      const current = viewer.getHfov();
      const next = Math.max(50, Math.min(115, current + delta));
      viewer.setHfov(next, 250);
    } catch {
      // ignore zoom error
    }
  };

  const handleToggleAutoRotate = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      if (isAutoRotating) {
        viewer.stopAutoRotate();
        setIsAutoRotating(false);
      } else {
        viewer.startAutoRotate(-2.5);
        setIsAutoRotating(true);
      }
    } catch {
      // ignore autorotate error
    }
  };

  const handleToggleGyro = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (!gyroSupported || !viewer.startOrientation || !viewer.stopOrientation) {
      setControlNotice(t.gyroUnsupported);
      return;
    }
    try {
      if (isGyroActive) {
        viewer.stopOrientation();
        setIsGyroActive(false);
      } else {
        viewer.startOrientation();
        setIsGyroActive(true);
      }
    } catch {
      setControlNotice(t.gyroUnsupported);
    }
  };

  if (useFallback) {
    return (
      <div
        className="relative h-full w-full cursor-grab overflow-hidden bg-black select-none active:cursor-grabbing"
        onPointerDown={(e) => {
          dragState.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: panOffset.x,
            origY: panOffset.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragState.current.active) return;
          const dx = e.clientX - dragState.current.startX;
          const dy = e.clientY - dragState.current.startY;
          setPanOffset({
            x: (dragState.current.origX - dx * 0.12 + 100) % 100,
            y: Math.max(0, Math.min(100, dragState.current.origY - dy * 0.12)),
          });
        }}
        onPointerUp={() => {
          dragState.current.active = false;
        }}
        onPointerLeave={() => {
          dragState.current.active = false;
        }}
        aria-label={alt}
      >
        <div
          className="h-full w-full bg-cover bg-no-repeat transition-[background-position] duration-75"
          style={{
            backgroundImage: `url(${imageUrl})`,
            backgroundPosition: `${panOffset.x}% ${panOffset.y}%`,
          }}
        />
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-black">
      <div ref={containerRef} className="h-full w-full" aria-label={alt} />

      {isLoading && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/80 text-white">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#ef8606] border-t-transparent" />
          <span className="mt-3 text-sm font-medium">{t.loading360}</span>
        </div>
      )}

      {/* Right-side Viewer Controls (Zoom, Auto-Rotate, Gyroscope) */}
      {!isLoading && (
        <div className="absolute right-4 bottom-20 z-20 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => handleZoom(-14)}
            aria-label={t.zoomIn}
            title={t.zoomIn}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition-colors hover:bg-black/75 cursor-pointer"
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(14)}
            aria-label={t.zoomOut}
            title={t.zoomOut}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition-colors hover:bg-black/75 cursor-pointer"
          >
            <Minus size={18} />
          </button>
          <button
            type="button"
            onClick={handleToggleAutoRotate}
            aria-label={t.autoRotate}
            title={t.autoRotate}
            className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-xs transition-colors cursor-pointer ${
              isAutoRotating
                ? 'bg-[#ef8606] text-white'
                : 'bg-black/55 text-white hover:bg-black/75'
            }`}
          >
            <RotateCw size={18} className={isAutoRotating ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={handleToggleGyro}
            aria-label={t.gyroscope}
            title={t.gyroscope}
            className={`flex h-10 w-10 items-center justify-center rounded-full backdrop-blur-xs transition-colors cursor-pointer ${
              isGyroActive
                ? 'bg-[#ef8606] text-white'
                : 'bg-black/55 text-white hover:bg-black/75'
            }`}
          >
            <Compass size={18} />
          </button>
        </div>
      )}

      {!isLoading && hotspots.length > 0 && !activeHotspot && !isFullscreen && (
        <div className="pointer-events-none absolute bottom-4 left-4 z-20 max-w-[230px] rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-xs">
          {t.hotspotHint}
        </div>
      )}

      {controlNotice && (
        <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-full bg-black/80 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-xs">
          {controlNotice}
        </div>
      )}

      {activeHotspot && (
        <div className="absolute bottom-16 left-4 right-16 z-30 max-w-sm rounded-2xl border border-[#e5e7ec] bg-white/95 p-3.5 text-[#111318] shadow-xl backdrop-blur-xs sm:bottom-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[#ef8606]">
              <Info size={16} className="shrink-0" />
              <h3 className="text-sm font-bold text-[#111318]">
                {lang === 'en' ? activeHotspot.titleEn : activeHotspot.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Cerrar detalle"
              className="rounded-full p-0.5 text-[#6e7585] transition-colors hover:bg-[#f1f2f5] hover:text-[#111318] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#4a505c]">
            {lang === 'en' ? activeHotspot.detailEn : activeHotspot.detail}
          </p>
        </div>
      )}
    </div>
  );
};
