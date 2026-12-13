import {
  Compass,
  HelpCircle,
  Info,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlaceHotspot } from '../data/places';
import { Language, uiText } from '../i18n/translations';

const GESTURE_GUIDE_KEY = 'motupe360_gesture_guide_seen';
const EMPTY_HOTSPOTS: PlaceHotspot[] = [];
const PANORAMA_LOAD_TIMEOUT_MS = 15000;

type PannellumViewerInstance = {
  destroy: () => void;
  resize: () => void;
  getHfov: () => number;
  setHfov: (hfov: number, animated?: boolean | number) => void;
  setPitch?: (pitch: number, animated?: boolean | number) => void;
  setYaw?: (yaw: number, animated?: boolean | number) => void;
  lookAt?: (
    pitch?: number,
    yaw?: number,
    hfov?: number,
    animated?: boolean | number
  ) => void;
  startAutoRotate: (speed?: number) => void;
  stopAutoRotate: () => void;
  isOrientationSupported?: () => boolean;
  startOrientation?: () => void;
  stopOrientation?: () => void;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  loadScene?: (
    sceneId: string,
    pitch?: number | 'same',
    yaw?: number | 'same',
    hfov?: number | 'same'
  ) => void;
  getScene?: () => string;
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
  previewUrl?: string;
  thumbnailUrl?: string;
  alt: string;
  isFullscreen: boolean;
  onToggleFullscreen?: () => void;
  hotspots?: PlaceHotspot[];
  lang: Language;
  externalAutoRotate?: boolean;
  panoramaMode?: 'auto' | 'spherical' | 'wide';
  lowDataMode?: boolean;
  onToggleLowDataMode?: () => void;
  controlsVisible?: boolean;
  onControlsVisibleChange?: (visible: boolean) => void;
};

function appendRetryParam(src: string, retryNonce: number): string {
  if (!src || retryNonce === 0 || src.startsWith('data:') || src.startsWith('blob:')) {
    return src;
  }
  const sep = src.includes('?') ? '&' : '?';
  return `${src}${sep}_r=${retryNonce}`;
}

export const PanoramaViewer: React.FC<PanoramaViewerProps> = ({
  imageUrl,
  previewUrl,
  thumbnailUrl,
  alt,
  isFullscreen,
  onToggleFullscreen,
  hotspots = EMPTY_HOTSPOTS,
  lang,
  externalAutoRotate = false,
  panoramaMode = 'auto',
  lowDataMode = false,
  onToggleLowDataMode,
  controlsVisible,
  onControlsVisibleChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<PannellumViewerInstance | null>(null);
  const hotspotsRef = useRef<PlaceHotspot[]>(hotspots);
  hotspotsRef.current = hotspots;
  const hotspotsKey = useMemo(
    () => hotspots.map((spot) => `${spot.id}:${spot.pitch}:${spot.yaw}`).join('|'),
    [hotspots]
  );
  const hdLoadedRef = useRef(false);
  const baseLoadedRef = useRef(false);
  const defaultHfovRef = useRef(96);
  const [useFallback, setUseFallback] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [baseLoaded, setBaseLoaded] = useState(false);
  const [isUpgradingHd, setIsUpgradingHd] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState<PlaceHotspot | null>(null);
  const [isAutoRotating, setIsAutoRotating] = useState(false);
  const [isGyroActive, setIsGyroActive] = useState(false);
  const [gyroSupported, setGyroSupported] = useState(false);
  const [controlNotice, setControlNotice] = useState<string | null>(null);
  const [showGestureGuide, setShowGestureGuide] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(GESTURE_GUIDE_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [internalControlsVisible, setInternalControlsVisible] = useState(true);
  const effectiveControlsVisible = controlsVisible ?? internalControlsVisible;
  const effectiveControlsVisibleRef = useRef(effectiveControlsVisible);
  effectiveControlsVisibleRef.current = effectiveControlsVisible;
  const isLoadingRef = useRef(isLoading);
  isLoadingRef.current = isLoading;
  const loadErrorRef = useRef(loadError);
  loadErrorRef.current = loadError;
  const onControlsVisibleChangeRef = useRef(onControlsVisibleChange);
  onControlsVisibleChangeRef.current = onControlsVisibleChange;
  const setControlsVisibleSafe = useCallback((next: boolean) => {
    setInternalControlsVisible(next);
    onControlsVisibleChangeRef.current?.(next);
  }, []);

  const activePointersRef = useRef<Set<number>>(new Set());
  const canvasPointerRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    dragged: boolean;
    multiTouch: boolean;
    startedOnHotspot: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    dragged: false,
    multiTouch: false,
    startedOnHotspot: false,
  });

  const [panOffset, setPanOffset] = useState({ x: 50, y: 50 });
  const dragState = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    dragged: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 50,
    origY: 50,
    dragged: false,
  });

  const t = uiText[lang];
  const hasDistinctPreview = Boolean(previewUrl && previewUrl !== imageUrl);
  const rawInitialSrc = hasDistinctPreview ? previewUrl! : imageUrl;
  const effectiveImageUrl = useMemo(
    () => appendRetryParam(imageUrl, retryNonce),
    [imageUrl, retryNonce]
  );
  const initialSrc = useMemo(
    () => appendRetryParam(rawInitialSrc, retryNonce),
    [rawInitialSrc, retryNonce]
  );

  useEffect(() => {
    setActiveHotspot(null);
    setIsAutoRotating(externalAutoRotate);
    setIsGyroActive(false);
    setBaseLoaded(false);
    setIsUpgradingHd(false);
    setLoadError(false);
    setRetryNonce(0);
    hdLoadedRef.current = !hasDistinctPreview;
    setControlsVisibleSafe(true);
  }, [imageUrl, previewUrl, externalAutoRotate, hasDistinctPreview, setControlsVisibleSafe]);

  useEffect(() => {
    if (loadError) {
      setControlsVisibleSafe(true);
    }
  }, [loadError, setControlsVisibleSafe]);

  useEffect(() => {
    if (!controlNotice) return;
    const timer = window.setTimeout(() => setControlNotice(null), 2400);
    return () => window.clearTimeout(timer);
  }, [controlNotice]);

  useEffect(() => {
    let cancelled = false;
    let safetyTimer: number | undefined;
    setIsLoading(true);
    setLoadError(false);
    setBaseLoaded(false);
    baseLoadedRef.current = false;
    setIsUpgradingHd(false);
    setUseFallback(false);

    const resolvePanoramaAngles = async (
      probeUrl: string,
      containerEl: HTMLDivElement
    ): Promise<{
      haov: number;
      vaov: number;
      hfov: number;
      minHfov: number;
      maxHfov: number;
      minPitch: number;
      maxPitch: number;
      minYaw?: number;
      maxYaw?: number;
      preferCoverFallback?: boolean;
    }> => {
      const containerW = Math.max(240, containerEl.clientWidth || 360);
      const containerH = Math.max(200, containerEl.clientHeight || 360);
      const containerAspect = containerW / containerH;

      const calcVerticalFov = (hfovDeg: number): number => {
        const halfRad = (hfovDeg * Math.PI) / 360;
        const vHalfRad = Math.atan(Math.tan(halfRad) / Math.max(0.5, containerAspect));
        return (vHalfRad * 360) / Math.PI;
      };

      const computeBoundedCamera = (haov: number, vaov: number) => {
        // Pick an initial & max hfov whose vertical FOV stays comfortably below vaov
        let maxHfov = 112;
        while (maxHfov > 48 && calcVerticalFov(maxHfov) > vaov - 8) {
          maxHfov -= 4;
        }
        const hfov = Math.max(46, Math.min(96, maxHfov - 8));
        const minHfov = Math.max(32, Math.min(48, hfov - 14));
        const vFovAtMax = calcVerticalFov(maxHfov);
        const pitchMargin = Math.max(0, Math.floor((vaov - vFovAtMax) / 2) - 2);

        if (haov >= 359) {
          return {
            haov: 360,
            vaov,
            hfov,
            minHfov,
            maxHfov,
            minPitch: -pitchMargin,
            maxPitch: pitchMargin,
          };
        }

        const yawMargin = Math.max(0, Math.floor((haov - maxHfov) / 2) - 2);
        return {
          haov,
          vaov,
          hfov,
          minHfov,
          maxHfov,
          minPitch: -pitchMargin,
          maxPitch: pitchMargin,
          minYaw: -yawMargin,
          maxYaw: yawMargin,
        };
      };

      const probeImageDimensions = async (src: string) => {
        if (!src) {
          throw new Error('Empty image URL');
        }
        return await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const img = new Image();
          let settled = false;
          const timer = src.startsWith('data:')
            ? undefined
            : window.setTimeout(() => {
                if (settled) return;
                settled = true;
                reject(new Error('Image probe timed out'));
              }, PANORAMA_LOAD_TIMEOUT_MS);

          img.onload = () => {
            if (settled) return;
            settled = true;
            if (timer !== undefined) window.clearTimeout(timer);
            resolve({ w: img.naturalWidth, h: img.naturalHeight });
          };
          img.onerror = () => {
            if (settled) return;
            settled = true;
            if (timer !== undefined) window.clearTimeout(timer);
            reject(new Error('Image probe failed'));
          };
          img.src = src;
        });
      };

      const dims = await probeImageDimensions(probeUrl);
      const ratio = dims.w / Math.max(1, dims.h);

      if (panoramaMode === 'spherical') {
        return {
          haov: 360,
          vaov: 180,
          hfov: 96,
          minHfov: 44,
          maxHfov: 118,
          minPitch: -90,
          maxPitch: 90,
        };
      }
      if (panoramaMode === 'wide') {
        return computeBoundedCamera(360, 96);
      }

      // Standard equirectangular 360° (Google Street View / Photo Sphere ~2:1)
      if (ratio >= 1.55 && ratio <= 2.35) {
        return {
          haov: 360,
          vaov: 180,
          hfov: 96,
          minHfov: 44,
          maxHfov: 118,
          minPitch: -90,
          maxPitch: 90,
        };
      }

      // Ultra-wide 360° cylinder strip (e.g. panoramic phone sweep)
      if (ratio > 2.35) {
        const computedVaov = Math.max(58, Math.min(140, Math.round(360 / ratio)));
        return computeBoundedCamera(360, computedVaov);
      }

      // Narrower non-360° landscape upload (4:3, 3:2): wrap seamlessly without black voids
      if (ratio >= 1.15) {
        const boundedHaov = 190;
        const boundedVaov = Math.max(92, Math.min(148, Math.round(boundedHaov / ratio)));
        return computeBoundedCamera(boundedHaov, boundedVaov);
      }

      // Square or portrait photo: smooth full-bleed drag pan avoids WebGL black padding
      return {
        haov: 360,
        vaov: 180,
        hfov: 90,
        minHfov: 45,
        maxHfov: 110,
        minPitch: -90,
        maxPitch: 90,
        preferCoverFallback: true,
      };
    };

    const initViewer = async () => {
      if (cancelled || !containerRef.current) return;

      let angles;
      try {
        angles = await resolvePanoramaAngles(initialSrc, containerRef.current);
      } catch {
        if (!cancelled) {
          setLoadError(true);
          setIsLoading(false);
        }
        return;
      }

      if (cancelled || !containerRef.current) return;
      defaultHfovRef.current = angles.hfov;

      if (!window.pannellum || angles.preferCoverFallback) {
        setUseFallback(true);
        setIsLoading(false);
        setBaseLoaded(true);
        baseLoadedRef.current = true;
        return;
      }

      try {
        if (viewerRef.current) {
          viewerRef.current.destroy();
          viewerRef.current = null;
        }

        const pannellumHotSpots = hotspotsRef.current.map((spot) => ({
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

        const sharedSceneConfig = {
          type: 'equirectangular',
          haov: angles.haov,
          vaov: angles.vaov,
          hfov: angles.hfov,
          minHfov: angles.minHfov,
          maxHfov: angles.maxHfov,
          minPitch: angles.minPitch,
          maxPitch: angles.maxPitch,
          ...(angles.minYaw !== undefined ? { minYaw: angles.minYaw, maxYaw: angles.maxYaw } : {}),
          hotSpots: pannellumHotSpots,
          ...(externalAutoRotate ? { autoRotate: -3 } : {}),
        };

        const config: Record<string, unknown> = hasDistinctPreview
          ? {
              default: {
                firstScene: 'base',
                sceneFadeDuration: 350,
                autoLoad: true,
                showControls: false,
                showFullscreenCtrl: false,
                showZoomCtrl: false,
                compass: false,
              },
              scenes: {
                base: {
                  ...sharedSceneConfig,
                  panorama: initialSrc,
                },
                hd: {
                  ...sharedSceneConfig,
                  panorama: effectiveImageUrl,
                },
              },
            }
          : {
              ...sharedSceneConfig,
              panorama: effectiveImageUrl,
              autoLoad: true,
              showControls: false,
              showFullscreenCtrl: false,
              showZoomCtrl: false,
              compass: false,
              ...(thumbnailUrl ? { preview: thumbnailUrl } : {}),
            };

        const instance = window.pannellum.viewer(containerRef.current, config);
        viewerRef.current = instance;

        try {
          setGyroSupported(Boolean(instance.isOrientationSupported?.()));
        } catch {
          setGyroSupported(false);
        }

        const markLoaded = () => {
          if (cancelled) return;
          setIsLoading(false);
          setLoadError(false);
          setBaseLoaded(true);
          baseLoadedRef.current = true;
          setIsUpgradingHd(false);
          if (safetyTimer) {
            window.clearTimeout(safetyTimer);
          }
          window.setTimeout(() => {
            if (!cancelled) {
              try {
                viewerRef.current?.resize();
              } catch {
                // ignore resize errors
              }
            }
          }, 60);
        };

        if (instance.on) {
          instance.on('load', markLoaded);
          instance.on('error', () => {
            if (cancelled) return;
            setIsLoading(false);
            setIsUpgradingHd(false);
            if (!baseLoadedRef.current) {
              setLoadError(true);
            }
          });
          safetyTimer = window.setTimeout(() => {
            if (!cancelled && !baseLoadedRef.current) {
              setIsLoading(false);
              setLoadError(true);
            }
          }, PANORAMA_LOAD_TIMEOUT_MS);
        } else {
          markLoaded();
        }
      } catch {
        setLoadError(true);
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
      if (safetyTimer) {
        window.clearTimeout(safetyTimer);
      }
      if (viewerRef.current) {
        try {
          viewerRef.current.destroy();
        } catch {
          // ignore cleanup error
        }
        viewerRef.current = null;
      }
    };
  }, [effectiveImageUrl, initialSrc, hasDistinctPreview, thumbnailUrl, hotspotsKey, lang, externalAutoRotate, panoramaMode, retryNonce]);

  // Progressive background upgrade from lightweight preview to HD once base scene is interactive
  useEffect(() => {
    if (
      !baseLoaded ||
      !hasDistinctPreview ||
      lowDataMode ||
      hdLoadedRef.current ||
      useFallback ||
      loadError
    ) {
      return;
    }

    let cancelled = false;
    setIsUpgradingHd(true);

    const hdImg = new Image();
    hdImg.onload = () => {
      if (cancelled) return;
      hdLoadedRef.current = true;
      const viewer = viewerRef.current;
      if (viewer && viewer.loadScene && viewer.getScene?.() !== 'hd') {
        try {
          viewer.loadScene('hd', 'same', 'same', 'same');
        } catch {
          setIsUpgradingHd(false);
        }
      } else {
        setIsUpgradingHd(false);
      }
    };
    hdImg.onerror = () => {
      if (!cancelled) {
        setIsUpgradingHd(false);
      }
    };
    hdImg.src = effectiveImageUrl;

    return () => {
      cancelled = true;
    };
  }, [baseLoaded, hasDistinctPreview, lowDataMode, effectiveImageUrl, useFallback, loadError]);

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

  const dismissGestureGuide = () => {
    setShowGestureGuide(false);
    try {
      window.sessionStorage.setItem(GESTURE_GUIDE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleGestureGuide = () => {
    setShowGestureGuide((prev) => !prev);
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

  const handleResetView = () => {
    if (useFallback) {
      setPanOffset({ x: 50, y: 50 });
      setControlNotice(t.resetViewLabel);
      return;
    }
    const viewer = viewerRef.current;
    if (!viewer) return;
    try {
      if (isGyroActive && viewer.stopOrientation) {
        viewer.stopOrientation();
        setIsGyroActive(false);
      }
      if (viewer.lookAt) {
        viewer.lookAt(0, 0, defaultHfovRef.current, 320);
      } else {
        viewer.setPitch?.(0, 320);
        viewer.setYaw?.(0, 320);
        viewer.setHfov(defaultHfovRef.current, 320);
      }
      setControlNotice(t.resetViewLabel);
    } catch {
      // ignore reset errors
    }
  };

  const handleRetryLoad = () => {
    setLoadError(false);
    setIsLoading(true);
    setControlsVisibleSafe(true);
    setRetryNonce((prev) => prev + 1);
  };

  const handleLowDataToggleClick = () => {
    if (!onToggleLowDataMode) return;
    const nextLowData = !lowDataMode;
    onToggleLowDataMode();
    setControlNotice(nextLowData ? t.lowDataModeOn : t.lowDataModeOff);
  };

  const fallbackBgSrc = lowDataMode && previewUrl ? appendRetryParam(previewUrl, retryNonce) : effectiveImageUrl;

  if (loadError) {
    return (
      <div
        className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#161517] px-6 text-center text-[#F7F6F2] select-none"
        aria-label={alt}
      >
        {thumbnailUrl && (
          <img
            src={thumbnailUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-20 blur-md"
          />
        )}
        <div className="relative z-10 flex max-w-xs flex-col items-center rounded-2xl border border-[#34313A] bg-[#1F1E22]/90 px-6 py-6 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#FF5412]/40 bg-[#FF5412]/15 text-[#FF5412]">
            <WifiOff size={22} />
          </div>
          <h3 className="font-display mt-3 text-base font-bold text-[#F7F6F2]">
            {t.panoramaLoadError}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[#C6C2CE]">
            {t.offlineRetryHint}
          </p>
          <button
            type="button"
            onClick={handleRetryLoad}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-xs font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.3)] transition-all hover:brightness-110 cursor-pointer"
          >
            <RefreshCw size={15} />
            <span>{t.retryLabel}</span>
          </button>
        </div>
      </div>
    );
  }

  if (useFallback) {
    return (
      <div
        className="relative h-full w-full cursor-grab overflow-hidden bg-[#161517] select-none touch-none overscroll-contain active:cursor-grabbing"
        style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
        onPointerDown={(e) => {
          const target = e.target as HTMLElement | null;
          if (target?.closest('button, a')) return;
          dragState.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: panOffset.x,
            origY: panOffset.y,
            dragged: false,
          };
        }}
        onPointerMove={(e) => {
          if (!dragState.current.active) return;
          const dx = e.clientX - dragState.current.startX;
          const dy = e.clientY - dragState.current.startY;
          if (!dragState.current.dragged && Math.hypot(dx, dy) > 8) {
            dragState.current.dragged = true;
            if (effectiveControlsVisibleRef.current) {
              setControlsVisibleSafe(false);
            }
            if (showGestureGuide) {
              dismissGestureGuide();
            }
          }
          setPanOffset({
            x: (dragState.current.origX - dx * 0.12 + 100) % 100,
            y: Math.max(0, Math.min(100, dragState.current.origY - dy * 0.12)),
          });
        }}
        onPointerUp={(e) => {
          const wasActive = dragState.current.active;
          const wasDragged = dragState.current.dragged;
          dragState.current.active = false;
          const target = e.target as HTMLElement | null;
          if (
            wasActive &&
            !wasDragged &&
            !target?.closest('button, a') &&
            (e.pointerType !== 'mouse' || e.button === 0)
          ) {
            const nextVisible = !effectiveControlsVisibleRef.current;
            setControlsVisibleSafe(nextVisible);
            if (!nextVisible && showGestureGuide) {
              dismissGestureGuide();
            }
          }
        }}
        onPointerCancel={() => {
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
            backgroundImage: `url(${fallbackBgSrc})`,
            backgroundPosition: `${panOffset.x}% ${panOffset.y}%`,
          }}
        />

        {/* Clear Touch Controls for fallback drag mode */}
        <div
          className={`absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex items-center gap-2 transition-all duration-200 ${
            effectiveControlsVisible
              ? 'opacity-100 visible pointer-events-auto'
              : 'opacity-0 invisible pointer-events-none'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleResetView}
            aria-label={t.resetViewLabel}
            title={t.resetViewLabel}
            className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#34313A] bg-[#161517]/80 px-3.5 text-xs font-bold text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
          >
            <RotateCcw size={16} className="text-[#f3cf1f]" />
            <span className="hidden sm:inline">{t.resetViewLabel}</span>
          </button>
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? t.exitFullscreen : t.fullscreenLabel}
              title={isFullscreen ? t.exitFullscreen : t.fullscreenLabel}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
            >
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          )}
        </div>

        {showGestureGuide && (
          <div
            className={`absolute bottom-[max(4.25rem,calc(3.75rem+env(safe-area-inset-bottom)))] left-4 right-4 z-20 flex max-w-md items-center justify-between gap-3 rounded-2xl border border-[#34313A] bg-[#161517]/80 px-3.5 py-2.5 text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-200 sm:bottom-4 sm:right-auto ${
              effectiveControlsVisible
                ? 'opacity-100 visible pointer-events-auto'
                : 'opacity-0 invisible pointer-events-none'
            }`}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f3cf1f]/20 text-[#f3cf1f]">
                <Move size={16} />
              </span>
              <p className="text-xs leading-snug font-medium text-[#F7F6F2]">
                {t.gestureGuideHint}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissGestureGuide}
              className="min-h-[36px] shrink-0 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-1.5 text-[11px] font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
            >
              {t.gestureGuideGotIt}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full bg-[#161517] select-none touch-none overscroll-contain"
      style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
    >
      <div
        ref={containerRef}
        className="h-full w-full touch-none overscroll-contain"
        style={{ touchAction: 'none', overscrollBehavior: 'contain' }}
        aria-label={alt}
        onPointerDownCapture={(e) => {
          activePointersRef.current.add(e.pointerId);
          const target = e.target as HTMLElement | null;
          const startedOnHotspot = Boolean(
            target?.closest('.motupe-hotspot, .pnlm-hotspot, .pnlm-hotspot-base, button, a')
          );
          if (activePointersRef.current.size > 1) {
            canvasPointerRef.current.multiTouch = true;
            canvasPointerRef.current.dragged = true;
            if (effectiveControlsVisibleRef.current) {
              setControlsVisibleSafe(false);
            }
            if (showGestureGuide) {
              dismissGestureGuide();
            }
            return;
          }
          if (e.isPrimary) {
            canvasPointerRef.current = {
              active: true,
              startX: e.clientX,
              startY: e.clientY,
              dragged: false,
              multiTouch: false,
              startedOnHotspot,
            };
          }
        }}
        onPointerMoveCapture={(e) => {
          if (!canvasPointerRef.current.active) return;
          const dist = Math.hypot(
            e.clientX - canvasPointerRef.current.startX,
            e.clientY - canvasPointerRef.current.startY
          );
          if (dist > 8 || activePointersRef.current.size > 1) {
            if (!canvasPointerRef.current.dragged) {
              canvasPointerRef.current.dragged = true;
              if (effectiveControlsVisibleRef.current) {
                setControlsVisibleSafe(false);
              }
              if (showGestureGuide) {
                dismissGestureGuide();
              }
            }
          }
        }}
        onPointerUpCapture={(e) => {
          activePointersRef.current.delete(e.pointerId);
          if (activePointersRef.current.size > 0) return;
          const state = canvasPointerRef.current;
          canvasPointerRef.current = { ...state, active: false };
          const dist = Math.hypot(e.clientX - state.startX, e.clientY - state.startY);
          if (
            state.active &&
            !state.dragged &&
            !state.multiTouch &&
            !state.startedOnHotspot &&
            dist <= 8 &&
            !isLoadingRef.current &&
            !loadErrorRef.current &&
            (e.pointerType !== 'mouse' || e.button === 0)
          ) {
            const nextVisible = !effectiveControlsVisibleRef.current;
            setControlsVisibleSafe(nextVisible);
            if (!nextVisible) {
              setActiveHotspot(null);
              if (showGestureGuide) {
                dismissGestureGuide();
              }
            }
          }
        }}
        onPointerCancelCapture={(e) => {
          activePointersRef.current.delete(e.pointerId);
          if (activePointersRef.current.size === 0) {
            canvasPointerRef.current.active = false;
          }
        }}
      />

      {isLoading && (
        <div className="pointer-events-auto absolute inset-0 z-10 flex flex-col items-center justify-center overflow-hidden bg-[#161517]/90 px-6 text-center text-[#F7F6F2] backdrop-blur-md">
          {(thumbnailUrl || initialSrc) && (
            <img
              src={thumbnailUrl || initialSrc}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-30 blur-md"
            />
          )}
          <div className="relative flex flex-col items-center rounded-2xl border border-[#34313A] bg-[#1F1E22]/85 px-6 py-5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md">
            <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#f3cf1f] border-t-transparent" />
            <span className="mt-3 text-sm font-bold text-[#F7F6F2]">{t.loading360}</span>
            <span className="mt-1 text-xs font-medium text-[#C6C2CE]">
              {lowDataMode ? t.loading360LowData : t.loading360Progressive}
            </span>
          </div>
        </div>
      )}

      {/* Subtle non-blocking HD progressive status badge */}
      {!isLoading && isUpgradingHd && !lowDataMode && (
        <div
          className={`pointer-events-none absolute top-16 right-4 z-20 flex items-center gap-1.5 rounded-full border border-[#34313A] bg-[#161517]/75 px-3 py-1 text-[11px] font-medium text-[#F7F6F2] backdrop-blur-md transition-opacity duration-200 ${
            effectiveControlsVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#f3cf1f]" />
          <span>{t.upgradingQuality}</span>
        </div>
      )}

      {/* Right-side Glassmorphic Zoom & Secondary Viewer Controls (>= 44px touch targets) */}
      {!isLoading && (
        <div
          className={`absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[max(4.75rem,calc(4.5rem+env(safe-area-inset-bottom)))] z-20 flex flex-col gap-2 transition-all duration-200 ${
            effectiveControlsVisible
              ? 'opacity-100 visible pointer-events-auto'
              : 'opacity-0 invisible pointer-events-none'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => handleZoom(-14)}
            aria-label={t.zoomIn}
            title={t.zoomIn}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/75 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(14)}
            aria-label={t.zoomOut}
            title={t.zoomOut}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/75 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
          >
            <Minus size={18} />
          </button>
          <button
            type="button"
            onClick={handleToggleAutoRotate}
            aria-label={t.autoRotate}
            title={t.autoRotate}
            className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
              isAutoRotating
                ? 'border-[#FF5412] bg-gradient-to-br from-[#FF5412] to-[#F42B6E] text-white'
                : 'border-[#34313A] bg-[#161517]/75 text-[#F7F6F2] hover:bg-[#1F1E22]'
            }`}
          >
            <RotateCw size={18} className={isAutoRotating ? 'animate-spin' : ''} />
          </button>
          {onToggleLowDataMode && hasDistinctPreview && (
            <button
              type="button"
              onClick={handleLowDataToggleClick}
              aria-pressed={lowDataMode}
              aria-label={t.lowDataModeToggleAria}
              title={lowDataMode ? t.lowDataModeOn : t.lowDataModeOff}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
                lowDataMode
                  ? 'border-[#f3cf1f] bg-[#f3cf1f] text-[#161517]'
                  : 'border-[#34313A] bg-[#161517]/75 text-[#F7F6F2] hover:bg-[#1F1E22]'
              }`}
            >
              {lowDataMode ? <Zap size={17} /> : <Wifi size={17} />}
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleGestureGuide}
            aria-label={t.gestureGuideToggle}
            title={t.gestureGuideToggle}
            className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
              showGestureGuide
                ? 'border-[#FF5412] bg-gradient-to-br from-[#FF5412] to-[#F42B6E] text-white'
                : 'border-[#34313A] bg-[#161517]/75 text-[#F7F6F2] hover:bg-[#1F1E22]'
            }`}
          >
            <HelpCircle size={18} />
          </button>
        </div>
      )}

      {/* Primary Bottom Touch Bar: Reset View + Gyroscope + Fullscreen (>= 44px touch targets) */}
      {!isLoading && (
        <div
          className={`absolute right-[max(1rem,env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 flex items-center gap-2 transition-all duration-200 ${
            effectiveControlsVisible
              ? 'opacity-100 visible pointer-events-auto'
              : 'opacity-0 invisible pointer-events-none'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={handleResetView}
            aria-label={t.resetViewLabel}
            title={t.resetViewLabel}
            className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#34313A] bg-[#161517]/80 px-3 text-xs font-bold text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
          >
            <RotateCcw size={16} className="shrink-0 text-[#f3cf1f]" />
            <span className="hidden xs:inline sm:inline">{t.resetViewLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleGyro}
            aria-pressed={isGyroActive}
            aria-label={t.gyroscope}
            title={t.gyroscope}
            className={`flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold backdrop-blur-md transition-colors cursor-pointer ${
              isGyroActive
                ? 'border-[#FF5412] bg-gradient-to-br from-[#FF5412] to-[#F42B6E] text-white'
                : 'border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22]'
            }`}
          >
            <Compass size={16} className={isGyroActive ? 'text-white' : 'text-[#f3cf1f]'} />
            <span className="hidden xs:inline sm:inline">{t.gyroscope}</span>
          </button>

          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? t.exitFullscreen : t.fullscreenLabel}
              title={isFullscreen ? t.exitFullscreen : t.fullscreenLabel}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#34313A] bg-[#161517]/80 text-[#F7F6F2] backdrop-blur-md transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#1F1E22] cursor-pointer"
            >
              {isFullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
            </button>
          )}
        </div>
      )}

      {/* Quick On-Screen Gesture Guide */}
      {!isLoading && showGestureGuide && !activeHotspot && (
        <div
          className={`absolute bottom-[max(4.5rem,calc(4.25rem+env(safe-area-inset-bottom)))] left-4 right-[4.5rem] z-20 flex max-w-md items-center justify-between gap-3 rounded-2xl border border-[#34313A] bg-[#161517]/85 px-3.5 py-2.5 text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-200 sm:bottom-4 sm:right-auto ${
            effectiveControlsVisible
              ? 'opacity-100 visible pointer-events-auto'
              : 'opacity-0 invisible pointer-events-none'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#f3cf1f]/20 text-[#f3cf1f]">
              <Move size={16} />
            </span>
            <p className="text-xs leading-snug font-medium text-[#F7F6F2]">
              {t.gestureGuideHint}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissGestureGuide}
            className="min-h-[36px] shrink-0 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-1.5 text-[11px] font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
          >
            {t.gestureGuideGotIt}
          </button>
        </div>
      )}

      {controlNotice && (
        <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-full border border-[#34313A] bg-[#161517]/85 px-4 py-1.5 text-xs font-medium text-[#F7F6F2] backdrop-blur-md">
          {controlNotice}
        </div>
      )}

      {activeHotspot && (
        <div
          className="absolute bottom-[max(4.5rem,calc(4.25rem+env(safe-area-inset-bottom)))] left-4 right-[4.5rem] z-30 max-w-sm rounded-2xl border border-[#34313A] bg-[#1F1E22]/95 p-3.5 text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md sm:bottom-4 sm:right-auto"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[#f3cf1f]">
              <Info size={16} className="shrink-0" />
              <h3 className="font-display text-sm font-bold text-[#F7F6F2]">
                {lang === 'en' ? activeHotspot.titleEn : activeHotspot.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspot(null)}
              aria-label="Cerrar detalle"
              className="rounded-full p-0.5 text-[#C6C2CE] transition-colors hover:bg-[#28262C] hover:text-[#F7F6F2] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[#C6C2CE]">
            {lang === 'en' ? activeHotspot.detailEn : activeHotspot.detail}
          </p>
        </div>
      )}
    </div>
  );
};
