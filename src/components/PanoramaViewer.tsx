import { Info, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { PlaceHotspot } from '../data/places';
import { Language, uiText } from '../i18n/translations';

type PannellumViewerInstance = {
  destroy: () => void;
  resize: () => void;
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
};

export const PanoramaViewer: React.FC<PanoramaViewerProps> = ({
  imageUrl,
  alt,
  isFullscreen,
  hotspots = [],
  lang,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<PannellumViewerInstance | null>(null);
  const [useFallback, setUseFallback] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [activeHotspot, setActiveHotspot] = useState<PlaceHotspot | null>(null);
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
  }, [imageUrl]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setUseFallback(false);

    const initViewer = () => {
      if (cancelled || !containerRef.current) return;
      if (!window.pannellum) {
        setUseFallback(true);
        setIsLoading(false);
        return;
      }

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

        viewerRef.current = window.pannellum.viewer(containerRef.current, {
          type: 'equirectangular',
          panorama: imageUrl,
          autoLoad: true,
          showZoomCtrl: false,
          compass: false,
          hotSpots: pannellumHotSpots,
        });
        setIsLoading(false);
      } catch {
        setUseFallback(true);
        setIsLoading(false);
      }
    };

    if (window.pannellum) {
      initViewer();
    } else {
      const timer = window.setTimeout(() => {
        initViewer();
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
  }, [imageUrl, hotspots, lang]);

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

      {!isLoading && hotspots.length > 0 && !activeHotspot && !isFullscreen && (
        <div className="pointer-events-none absolute bottom-4 left-4 z-20 max-w-[260px] rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-xs">
          {t.hotspotHint}
        </div>
      )}

      {activeHotspot && (
        <div className="absolute bottom-16 left-4 right-16 z-30 max-w-sm rounded-2xl bg-white/95 p-3.5 text-[#1d1d1d] shadow-xl backdrop-blur-xs sm:bottom-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[#ef8606]">
              <Info size={16} className="shrink-0" />
              <h3 className="text-sm font-bold text-[#231a0f]">
                {lang === 'en' ? activeHotspot.titleEn : activeHotspot.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Cerrar detalle"
              className="rounded-full p-0.5 text-[#666666] hover:bg-neutral-200 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#444444]">
            {lang === 'en' ? activeHotspot.detailEn : activeHotspot.detail}
          </p>
        </div>
      )}
    </div>
  );
};
