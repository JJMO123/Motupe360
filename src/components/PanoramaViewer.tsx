import React, { useEffect, useRef, useState } from 'react';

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
};

export const PanoramaViewer: React.FC<PanoramaViewerProps> = ({
  imageUrl,
  alt,
  isFullscreen,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<PannellumViewerInstance | null>(null);
  const [useFallback, setUseFallback] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [panOffset, setPanOffset] = useState({ x: 50, y: 50 });
  const dragState = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 50,
    origY: 50,
  });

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
        viewerRef.current = window.pannellum.viewer(containerRef.current, {
          type: 'equirectangular',
          panorama: imageUrl,
          autoLoad: true,
          showZoomCtrl: false,
          compass: false,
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
  }, [imageUrl]);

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
          <span className="mt-3 text-sm font-medium">Cargando vista 360°...</span>
        </div>
      )}
    </div>
  );
};
