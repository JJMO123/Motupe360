import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Check,
  Compass,
  Crosshair,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Language, uiText } from '../i18n/translations';
import {
  ProcessedPanorama,
  SphericalFrame,
  stitchSphericalFramesToEquirectangular,
} from '../utils/imageStitcher';
import { PanoramaViewer } from './PanoramaViewer';

type PanoramicCameraModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onCaptured: (result: ProcessedPanorama) => void;
  lang: Language;
};

type SphereTarget = {
  id: string;
  yaw: number; // 0..360
  pitch: number; // -90..+90
  ring: 'horizon' | 'upper' | 'lower' | 'pole';
};

type CapturedShot = {
  frame: SphericalFrame;
  targetId: string | null;
};

const SPHERE_TARGETS: SphereTarget[] = [
  // Ring 1: Horizon (12 shots, every 30 deg)
  ...[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((yaw) => ({
    id: `h_${yaw}`,
    yaw,
    pitch: 0,
    ring: 'horizon' as const,
  })),
  // Ring 2: Mid-upper sky (10 shots, staggered every 36 deg)
  ...[18, 54, 90, 126, 162, 198, 234, 270, 306, 342].map((yaw) => ({
    id: `u_${yaw}`,
    yaw,
    pitch: 32,
    ring: 'upper' as const,
  })),
  // Ring 3: Mid-lower ground (10 shots, every 36 deg)
  ...[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((yaw) => ({
    id: `l_${yaw}`,
    yaw,
    pitch: -32,
    ring: 'lower' as const,
  })),
  // Ring 4: Upper crown (3 shots)
  ...[0, 120, 240].map((yaw) => ({
    id: `uc_${yaw}`,
    yaw,
    pitch: 62,
    ring: 'upper' as const,
  })),
  // Ring 5: Lower crown (3 shots)
  ...[60, 180, 300].map((yaw) => ({
    id: `lc_${yaw}`,
    yaw,
    pitch: -62,
    ring: 'lower' as const,
  })),
  // Zenith & Nadir poles
  { id: 'p_top', yaw: 0, pitch: 86, ring: 'pole' as const },
  { id: 'p_bot', yaw: 0, pitch: -86, ring: 'pole' as const },
];

const MIN_SHOTS = 12;
const MAJOR_FOV_DEG = 68;
const ALIGN_THRESHOLD_DEG = 8.5;
const AUTO_HOLD_MS = 300;

function normalizeYawDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function shortestYawDeltaDeg(fromDeg: number, toDeg: number): number {
  let d = ((toDeg - fromDeg + 540) % 360) - 180;
  if (d < -180) d += 360;
  return d;
}

function yawPitchToVec(yawDeg: number, pitchDeg: number): [number, number, number] {
  const y = (yawDeg * Math.PI) / 180;
  const p = (pitchDeg * Math.PI) / 180;
  const cp = Math.cos(p);
  return [cp * Math.sin(y), Math.sin(p), cp * Math.cos(y)];
}

function angularDistanceDeg(
  yawA: number,
  pitchA: number,
  yawB: number,
  pitchB: number
): number {
  const a = yawPitchToVec(yawA, pitchA);
  const b = yawPitchToVec(yawB, pitchB);
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  return (Math.acos(dot) * 180) / Math.PI;
}

function computeCameraBasis(yawDeg: number, pitchDeg: number) {
  const y = (yawDeg * Math.PI) / 180;
  const p = (pitchDeg * Math.PI) / 180;
  const cp = Math.cos(p);
  const sp = Math.sin(p);
  const cy = Math.cos(y);
  const sy = Math.sin(y);

  return {
    f: [cp * sy, sp, cp * cy] as const,
    r: [cy, 0, -sy] as const,
    u: [-sp * sy, cp, -sp * cy] as const,
  };
}

function getScreenOrientationDeg(): number {
  if (typeof window === 'undefined') return 0;
  const so = window.screen?.orientation?.angle;
  if (typeof so === 'number') return so;
  const legacy = (window as unknown as { orientation?: number }).orientation;
  return typeof legacy === 'number' ? legacy : 0;
}

function deviceEulerToYawPitch(
  alphaDeg: number,
  betaDeg: number,
  gammaDeg: number,
  isFrontCamera: boolean
): { yawDeg: number; pitchDeg: number } {
  const a = (alphaDeg * Math.PI) / 180;
  const b = (betaDeg * Math.PI) / 180;
  const g = (gammaDeg * Math.PI) / 180;

  // Device optical axis: rear camera = (0,0,-1), front camera = (0,0,+1)
  const dirZ = isFrontCamera ? 1 : -1;

  // Rz(alpha) * Rx(beta) * Ry(gamma) applied to (0, 0, dirZ)
  const x1 = Math.sin(g) * dirZ;
  const y1 = -Math.sin(b) * Math.cos(g) * dirZ;
  const z1 = Math.cos(b) * Math.cos(g) * dirZ;

  const wx = x1 * Math.cos(a) - y1 * Math.sin(a);
  const wy = x1 * Math.sin(a) + y1 * Math.cos(a);
  const wz = Math.max(-1, Math.min(1, z1));

  const pitchDeg = Math.max(-85, Math.min(85, (Math.asin(wz) * 180) / Math.PI));
  let yawDeg = (Math.atan2(wx, wy) * 180) / Math.PI - getScreenOrientationDeg();
  yawDeg = normalizeYawDeg(yawDeg);
  return { yawDeg, pitchDeg };
}

function playSoftShutterSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.075);
    window.setTimeout(() => void ctx.close().catch(() => undefined), 150);
  } catch {
    // ignore audio errors
  }
}

export const PanoramicCameraModal: React.FC<PanoramicCameraModalProps> = ({
  isOpen,
  onClose,
  onCaptured,
  lang,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const viewfinderRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const shotsRef = useRef<CapturedShot[]>([]);
  const yawOffsetRef = useRef<number | null>(null);
  const latestRawGyroRef = useRef<{ yaw: number; pitch: number } | null>(null);
  const orientationRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });
  const alignStartMsRef = useRef<number | null>(null);
  const alignTargetIdRef = useRef<string | null>(null);
  const lastCaptureAtRef = useRef<number>(0);

  const [shots, setShots] = useState<CapturedShot[]>([]);
  const [pose, setPose] = useState<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const [viewSize, setViewSize] = useState<{ w: number; h: number }>({ w: 400, h: 520 });
  const [videoSize, setVideoSize] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [gyroActive, setGyroActive] = useState(false);
  const [needsGyroPermission, setNeedsGyroPermission] = useState(false);
  const [autoCapture, setAutoCapture] = useState(true);
  const [holdProgress, setHoldProgress] = useState(0);
  const [flashTrigger, setFlashTrigger] = useState(false);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isStitching, setIsStitching] = useState(false);
  const [previewResult, setPreviewResult] = useState<ProcessedPanorama | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const t = uiText[lang];

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (targetFacing: 'environment' | 'user') => {
      setIsStarting(true);
      setCameraError(null);
      stopStream();

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(t.cameraUnsupported);
        setIsStarting(false);
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          const syncVideoDims = () => {
            if (videoRef.current && videoRef.current.videoWidth > 0) {
              setVideoSize({
                w: videoRef.current.videoWidth,
                h: videoRef.current.videoHeight,
              });
            }
          };
          videoRef.current.onloadedmetadata = syncVideoDims;
          videoRef.current.onresize = syncVideoDims;
          await videoRef.current.play().catch(() => undefined);
        }
      } catch {
        setCameraError(t.cameraPermissionError);
      } finally {
        setIsStarting(false);
      }
    },
    [stopStream, t.cameraPermissionError, t.cameraUnsupported]
  );

  // Measure viewfinder dimensions for exact AR projection
  useEffect(() => {
    if (!isOpen || !viewfinderRef.current) return;
    const el = viewfinderRef.current;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen, previewResult]);

  // Reset state & start camera on open
  useEffect(() => {
    if (!isOpen) {
      stopStream();
      shotsRef.current = [];
      yawOffsetRef.current = null;
      latestRawGyroRef.current = null;
      orientationRef.current = { yaw: 0, pitch: 0 };
      alignStartMsRef.current = null;
      alignTargetIdRef.current = null;
      setShots([]);
      setPose({ yaw: 0, pitch: 0 });
      setHoldProgress(0);
      setGyroActive(false);
      setNeedsGyroPermission(false);
      setCameraError(null);
      setPreviewResult(null);
      setIsStitching(false);
      return;
    }

    if (!previewResult) {
      void startCamera(facingMode);
    }

    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, previewResult, startCamera, stopStream]);

  // DeviceOrientation listener for real mobile Street View tracking
  useEffect(() => {
    if (!isOpen || previewResult) return;

    const DOE = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & {
          requestPermission?: () => Promise<'granted' | 'denied'>;
        })
      | undefined;

    if (DOE && typeof DOE.requestPermission === 'function') {
      setNeedsGyroPermission(true);
    }

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const { yawDeg, pitchDeg } = deviceEulerToYawPitch(
        e.alpha,
        e.beta,
        e.gamma,
        facingMode === 'user'
      );
      latestRawGyroRef.current = { yaw: yawDeg, pitch: pitchDeg };

      if (yawOffsetRef.current === null) {
        yawOffsetRef.current = yawDeg;
      }

      const targetYaw = normalizeYawDeg(yawDeg - yawOffsetRef.current);
      const prev = orientationRef.current;
      const smoothedYaw = normalizeYawDeg(
        prev.yaw + shortestYawDeltaDeg(prev.yaw, targetYaw) * 0.32
      );
      const smoothedPitch = prev.pitch + (pitchDeg - prev.pitch) * 0.32;

      orientationRef.current = { yaw: smoothedYaw, pitch: smoothedPitch };
      setGyroActive(true);
      setNeedsGyroPermission(false);
      setPose({ yaw: smoothedYaw, pitch: smoothedPitch });
    };

    window.addEventListener('deviceorientation', onOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', onOrientation, true);
    };
  }, [isOpen, previewResult, facingMode]);

  const handleRequestGyroPermission = async () => {
    const DOE = window.DeviceOrientationEvent as
      | (typeof DeviceOrientationEvent & {
          requestPermission?: () => Promise<'granted' | 'denied'>;
        })
      | undefined;
    if (!DOE || typeof DOE.requestPermission !== 'function') return;
    try {
      const res = await DOE.requestPermission();
      if (res === 'granted') {
        setNeedsGyroPermission(false);
      }
    } catch {
      // keep manual drag fallback available
    }
  };

  const handleRecenter = () => {
    if (latestRawGyroRef.current) {
      yawOffsetRef.current = latestRawGyroRef.current.yaw;
      const next = { yaw: 0, pitch: latestRawGyroRef.current.pitch };
      orientationRef.current = next;
      setPose(next);
    } else {
      const next = { yaw: 0, pitch: 0 };
      orientationRef.current = next;
      setPose(next);
    }
  };

  const capturedTargetIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of shots) {
      if (s.targetId) set.add(s.targetId);
    }
    return set;
  }, [shots]);

  const remainingTargets = useMemo(
    () => SPHERE_TARGETS.filter((tgt) => !capturedTargetIds.has(tgt.id)),
    [capturedTargetIds]
  );

  // Nearest uncaptured target from current pose
  const nearestInfo = useMemo(() => {
    if (remainingTargets.length === 0) return null;
    let best = remainingTargets[0];
    let bestDist = angularDistanceDeg(pose.yaw, pose.pitch, best.yaw, best.pitch);
    for (let i = 1; i < remainingTargets.length; i++) {
      const candidate = remainingTargets[i];
      const d = angularDistanceDeg(
        pose.yaw,
        pose.pitch,
        candidate.yaw,
        candidate.pitch
      );
      if (d < bestDist) {
        best = candidate;
        bestDist = d;
      }
    }
    return { target: best, distDeg: bestDist };
  }, [remainingTargets, pose.yaw, pose.pitch]);

  const captureShot = useCallback(
    (explicitTarget?: SphereTarget | null) => {
      const video = videoRef.current;
      if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
      const now = Date.now();
      if (now - lastCaptureAtRef.current < 320) return;
      lastCaptureAtRef.current = now;

      const targetW = Math.min(840, video.videoWidth);
      const scale = targetW / video.videoWidth;
      const targetH = Math.round(video.videoHeight * scale);

      const frameCanvas = document.createElement('canvas');
      frameCanvas.width = targetW;
      frameCanvas.height = targetH;
      const ctx = frameCanvas.getContext('2d');
      if (!ctx) return;

      if (facingMode === 'user') {
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0, targetW, targetH);

      const curYaw = orientationRef.current.yaw;
      const curPitch = orientationRef.current.pitch;

      let matchedTarget: SphereTarget | null = explicitTarget ?? null;
      if (!matchedTarget) {
        const currentCaptured = new Set(
          shotsRef.current.map((s) => s.targetId).filter(Boolean)
        );
        let bestDist = 20;
        for (const tgt of SPHERE_TARGETS) {
          if (currentCaptured.has(tgt.id)) continue;
          const d = angularDistanceDeg(curYaw, curPitch, tgt.yaw, tgt.pitch);
          if (d < bestDist) {
            bestDist = d;
            matchedTarget = tgt;
          }
        }
      }

      const shotYaw = matchedTarget && explicitTarget ? matchedTarget.yaw : curYaw;
      const shotPitch = matchedTarget && explicitTarget ? matchedTarget.pitch : curPitch;

      const nextShot: CapturedShot = {
        frame: {
          canvas: frameCanvas,
          yawDeg: shotYaw,
          pitchDeg: shotPitch,
        },
        targetId: matchedTarget?.id ?? null,
      };

      const nextShots = [...shotsRef.current, nextShot];
      shotsRef.current = nextShots;
      setShots(nextShots);

      alignStartMsRef.current = null;
      alignTargetIdRef.current = null;
      setHoldProgress(0);

      setFlashTrigger(true);
      window.setTimeout(() => setFlashTrigger(false), 140);
      playSoftShutterSound();
      try {
        navigator.vibrate?.(20);
      } catch {
        // ignore vibration error
      }
    },
    [facingMode]
  );

  // Auto-capture dwell loop when aligned inside central reticle
  useEffect(() => {
    if (!isOpen || previewResult || !autoCapture || cameraError || isStarting) {
      alignStartMsRef.current = null;
      alignTargetIdRef.current = null;
      setHoldProgress(0);
      return;
    }

    if (!nearestInfo || nearestInfo.distDeg > ALIGN_THRESHOLD_DEG) {
      alignStartMsRef.current = null;
      alignTargetIdRef.current = null;
      setHoldProgress(0);
      return;
    }

    const target = nearestInfo.target;
    if (alignTargetIdRef.current !== target.id || alignStartMsRef.current === null) {
      alignTargetIdRef.current = target.id;
      alignStartMsRef.current = performance.now();
    }

    const interval = window.setInterval(() => {
      if (alignStartMsRef.current === null) return;
      const elapsed = performance.now() - alignStartMsRef.current;
      const pct = Math.min(1, elapsed / AUTO_HOLD_MS);
      setHoldProgress(pct);
      if (pct >= 1) {
        captureShot(target);
      }
    }, 30);

    return () => window.clearInterval(interval);
  }, [isOpen, previewResult, autoCapture, cameraError, isStarting, nearestInfo, captureShot]);

  const handleFinishStitch = useCallback(() => {
    if (shotsRef.current.length === 0 || isStitching) return;
    setIsStitching(true);
    window.setTimeout(() => {
      try {
        const frames = shotsRef.current.map((s) => s.frame);
        const result = stitchSphericalFramesToEquirectangular(frames, MAJOR_FOV_DEG);
        stopStream();
        setPreviewResult(result);
      } catch {
        setCameraError(t.cameraStitchError);
      } finally {
        setIsStitching(false);
      }
    }, 40);
  }, [isStitching, stopStream, t.cameraStitchError]);

  // Auto-finish when all 18 spherical nodes are captured
  useEffect(() => {
    if (
      isOpen &&
      !previewResult &&
      !isStitching &&
      remainingTargets.length === 0 &&
      shots.length >= SPHERE_TARGETS.length
    ) {
      const timer = window.setTimeout(() => {
        handleFinishStitch();
      }, 320);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, previewResult, isStitching, remainingTargets.length, shots.length, handleFinishStitch]);

  const handleUndo = () => {
    if (shotsRef.current.length === 0) return;
    const next = shotsRef.current.slice(0, -1);
    shotsRef.current = next;
    setShots(next);
  };

  const nudgeOrientation = (dyaw: number, dpitch: number) => {
    const prev = orientationRef.current;
    const next = {
      yaw: normalizeYawDeg(prev.yaw + dyaw),
      pitch: Math.max(-80, Math.min(80, prev.pitch + dpitch)),
    };
    orientationRef.current = next;
    setPose(next);
  };

  // Project AR target circles into viewfinder pixel space matching object-cover video scale
  const projectedTargets = useMemo(() => {
    const basis = computeCameraBasis(pose.yaw, pose.pitch);
    const halfTanMajor = Math.tan((MAJOR_FOV_DEG * Math.PI) / 360);
    const vidHalfTanX =
      videoSize.w >= videoSize.h
        ? halfTanMajor
        : halfTanMajor * (videoSize.w / Math.max(1, videoSize.h));
    const vidHalfTanY =
      videoSize.h > videoSize.w
        ? halfTanMajor
        : halfTanMajor * (videoSize.h / Math.max(1, videoSize.w));

    const viewAspect = viewSize.w / Math.max(1, viewSize.h);
    const videoAspect = videoSize.w / Math.max(1, videoSize.h);
    const halfTanX =
      viewAspect >= videoAspect ? vidHalfTanX : vidHalfTanY * viewAspect;
    const halfTanY =
      viewAspect >= videoAspect ? vidHalfTanX / viewAspect : vidHalfTanY;

    return SPHERE_TARGETS.map((tgt) => {
      const v = yawPitchToVec(tgt.yaw, tgt.pitch);
      const depth = v[0] * basis.f[0] + v[1] * basis.f[1] + v[2] * basis.f[2];
      const captured = capturedTargetIds.has(tgt.id);
      if (depth <= 0.15) {
        return { tgt, visible: false, xPct: 0, yPct: 0, distDeg: 180, captured };
      }
      const xCam = (v[0] * basis.r[0] + v[1] * basis.r[1] + v[2] * basis.r[2]) / depth;
      const yCam = (v[0] * basis.u[0] + v[1] * basis.u[1] + v[2] * basis.u[2]) / depth;
      const xPct = 50 + (xCam / halfTanX) * 50;
      const yPct = 50 - (yCam / halfTanY) * 50;
      const visible = xPct >= -12 && xPct <= 112 && yPct >= -12 && yPct <= 112;
      const distDeg = angularDistanceDeg(pose.yaw, pose.pitch, tgt.yaw, tgt.pitch);
      return { tgt, visible, xPct, yPct, distDeg, captured };
    });
  }, [
    pose.yaw,
    pose.pitch,
    viewSize.w,
    viewSize.h,
    videoSize.w,
    videoSize.h,
    capturedTargetIds,
  ]);

  // Direction indicator toward nearest uncaptured node when off-center
  const guideDirection = useMemo(() => {
    if (!nearestInfo || nearestInfo.distDeg <= ALIGN_THRESHOLD_DEG) return null;
    const dyaw = shortestYawDeltaDeg(pose.yaw, nearestInfo.target.yaw);
    const dpitch = nearestInfo.target.pitch - pose.pitch;
    if (Math.abs(dyaw) >= Math.abs(dpitch) * 1.15) {
      return dyaw > 0 ? 'right' : 'left';
    }
    return dpitch > 0 ? 'up' : 'down';
  }, [nearestInfo, pose.yaw, pose.pitch]);

  if (!isOpen) return null;

  // Step 2: Interactive 360° Preview Review Screen
  if (previewResult) {
    return (
      <div
        className="fixed inset-0 z-50 flex flex-col bg-black text-white"
        role="dialog"
        aria-modal="true"
        aria-label={t.cameraPreviewTitle}
      >
        <div className="flex items-center justify-between bg-black/85 px-4 py-3 backdrop-blur-xs">
          <div>
            <h2 className="text-sm font-bold text-white">{t.cameraPreviewTitle}</h2>
            <p className="text-[11px] text-white/75">{t.cameraPreviewHint}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative flex-1 bg-black">
          <PanoramaViewer
            imageUrl={previewResult.dataUrl}
            alt={t.cameraPreviewTitle}
            isFullscreen={false}
            lang={lang}
            panoramaMode="spherical"
          />
        </div>

        <div className="flex items-center justify-between gap-3 bg-black/95 px-4 pt-3 pb-6">
          <button
            type="button"
            onClick={() => {
              shotsRef.current = [];
              setShots([]);
              setPreviewResult(null);
            }}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-white/15 px-4 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
          >
            <RotateCcw size={16} />
            <span>{t.cameraRetake}</span>
          </button>
          <button
            type="button"
            onClick={() => onCaptured(previewResult)}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[#ef8606] px-4 text-xs font-bold text-white hover:bg-[#d97704] cursor-pointer"
          >
            <Check size={16} />
            <span>{t.cameraUsePhoto}</span>
          </button>
        </div>
      </div>
    );
  }

  const isAligned = Boolean(nearestInfo && nearestInfo.distDeg <= ALIGN_THRESHOLD_DEG);
  const progressDashOffset = 188.5 * (1 - holdProgress);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label={t.cameraModalTitle}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 bg-black/85 px-3.5 py-2.5 backdrop-blur-xs">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold text-white">{t.cameraModalTitle}</h2>
          <p className="text-[11px] text-white/75">
            {t.cameraShotProgress} {shots.length}/{SPHERE_TARGETS.length} ·{' '}
            {t.cameraCoverageLabel}{' '}
            {Math.min(100, Math.round((capturedTargetIds.size / SPHERE_TARGETS.length) * 100))}%
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoCapture((prev) => !prev)}
            className={`min-h-[38px] rounded-full px-3 text-xs font-bold transition-colors cursor-pointer ${
              autoCapture ? 'bg-[#ef8606] text-white' : 'bg-white/15 text-white/80'
            }`}
          >
            {t.cameraAutoCapture}: {autoCapture ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={handleRecenter}
            aria-label={t.cameraRecenter}
            title={t.cameraRecenter}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <Crosshair size={16} />
          </button>
          <button
            type="button"
            onClick={() =>
              setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
            }
            aria-label={t.cameraFlip}
            title={t.cameraFlip}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Live AR Viewfinder */}
      <div
        ref={viewfinderRef}
        onPointerDown={(e) => {
          dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          dragRef.current = { active: true, x: e.clientX, y: e.clientY };
          nudgeOrientation(-dx * 0.25, dy * 0.25);
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        className="relative flex flex-1 touch-none items-center justify-center overflow-hidden bg-neutral-950"
      >
        {cameraError ? (
          <div className="max-w-sm px-6 text-center">
            <Camera size={38} className="mx-auto mb-3 text-[#ef8606]" />
            <p className="text-sm leading-relaxed text-white/90">{cameraError}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-full bg-[#ef8606] px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              {t.cameraUseUploadInstead}
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`h-full w-full object-cover ${
                facingMode === 'user' ? '-scale-x-100' : ''
              }`}
            />

            {/* Shutter Flash */}
            {flashTrigger && (
              <div className="pointer-events-none absolute inset-0 bg-white/70 transition-opacity" />
            )}

            {/* AR Projected Spherical Target Dots */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {projectedTargets.map(({ tgt, visible, xPct, yPct, captured }) => {
                if (!visible) return null;
                const isNearest = nearestInfo?.target.id === tgt.id;
                return (
                  <div
                    key={tgt.id}
                    style={{
                      left: `${xPct}%`,
                      top: `${yPct}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="absolute transition-[left,top] duration-75"
                  >
                    {captured ? (
                      <div className="flex h-6 w-6 items-center justify-center rounded-full border border-emerald-300/80 bg-emerald-500/45 text-white">
                        <Check size={12} />
                      </div>
                    ) : isNearest ? (
                      <div className="relative flex h-11 w-11 items-center justify-center">
                        <span className="absolute inset-0 animate-ping rounded-full bg-[#ef8606]/45" />
                        <span className="h-7 w-7 rounded-full border-2 border-white bg-[#ef8606] shadow-[0_0_16px_rgba(239,134,6,0.9)]" />
                      </div>
                    ) : (
                      <div className="h-6 w-6 rounded-full border-2 border-white/80 bg-[#ef8606]/55 shadow-md" />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Central Street View Targeting Reticle + Dwell Progress Ring */}
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="relative flex h-20 w-20 items-center justify-center">
                <svg className="h-20 w-20 -rotate-90" viewBox="0 0 72 72">
                  <circle
                    cx="36"
                    cy="36"
                    r="30"
                    fill="none"
                    stroke={isAligned ? 'rgba(239,134,6,0.35)' : 'rgba(255,255,255,0.55)'}
                    strokeWidth="3"
                  />
                  {holdProgress > 0 && (
                    <circle
                      cx="36"
                      cy="36"
                      r="30"
                      fill="none"
                      stroke="#ef8606"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray="188.5"
                      strokeDashoffset={progressDashOffset}
                    />
                  )}
                </svg>
                <span
                  className={`absolute h-2 w-2 rounded-full ${
                    isAligned ? 'bg-[#ef8606]' : 'bg-white/75'
                  }`}
                />
              </div>
            </div>

            {/* Directional Arrow Guide when target is off-center */}
            {guideDirection === 'left' && (
              <div className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 animate-pulse rounded-full bg-black/65 p-2.5 text-[#ef8606]">
                <ArrowLeft size={24} />
              </div>
            )}
            {guideDirection === 'right' && (
              <div className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 animate-pulse rounded-full bg-black/65 p-2.5 text-[#ef8606]">
                <ArrowRight size={24} />
              </div>
            )}
            {guideDirection === 'up' && (
              <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 animate-pulse rounded-full bg-black/65 p-2.5 text-[#ef8606]">
                <ArrowUp size={24} />
              </div>
            )}
            {guideDirection === 'down' && (
              <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 animate-pulse rounded-full bg-black/65 p-2.5 text-[#ef8606]">
                <ArrowDown size={24} />
              </div>
            )}

            {/* Top Guidance Banner & iOS Gyro Request */}
            <div className="absolute top-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
              <div className="pointer-events-none rounded-xl bg-black/75 px-3.5 py-1.5 text-center text-xs font-semibold text-white backdrop-blur-xs">
                {isAligned
                  ? autoCapture
                    ? t.cameraGuideHold
                    : t.cameraGuideAlign
                  : shots.length >= MIN_SHOTS
                    ? t.cameraGuideReadyMin
                    : shots.length === 0
                      ? t.cameraGuideStart
                      : t.cameraGuideMoveArrow}
              </div>

              {needsGyroPermission && (
                <button
                  type="button"
                  onClick={() => void handleRequestGyroPermission()}
                  className="flex items-center gap-1.5 rounded-full bg-[#ef8606] px-3.5 py-1.5 text-xs font-bold text-white shadow-lg cursor-pointer"
                >
                  <Compass size={14} />
                  <span>{t.cameraEnableGyro}</span>
                </button>
              )}
            </div>

            {/* Mini 360° Sphere Coverage Radar (Bottom-Left) */}
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-white/20 bg-black/70 p-2 backdrop-blur-xs">
              <div className="relative h-12 w-24 overflow-hidden rounded-lg bg-white/10">
                {SPHERE_TARGETS.map((tgt) => {
                  const captured = capturedTargetIds.has(tgt.id);
                  const x = (normalizeYawDeg(tgt.yaw) / 360) * 100;
                  const y = ((90 - tgt.pitch) / 180) * 100;
                  return (
                    <span
                      key={tgt.id}
                      style={{ left: `${x}%`, top: `${y}%` }}
                      className={`absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                        captured ? 'bg-emerald-400' : 'bg-white/40'
                      }`}
                    />
                  );
                })}
                {/* Current camera cursor */}
                <span
                  style={{
                    left: `${(normalizeYawDeg(pose.yaw) / 360) * 100}%`,
                    top: `${((90 - pose.pitch) / 180) * 100}%`,
                  }}
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[#ef8606]"
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[9px] font-semibold text-white/75">
                <span>{t.cameraRingUpper}</span>
                <span>{t.cameraRingHorizon}</span>
                <span>{t.cameraRingLower}</span>
              </div>
            </div>

            {/* Desktop / No-gyro virtual steering pad (Bottom-Right) */}
            {!gyroActive && (
              <div className="absolute right-3 bottom-3 flex flex-col items-center gap-1 rounded-xl border border-white/20 bg-black/70 p-1.5 backdrop-blur-xs">
                <button
                  type="button"
                  onClick={() => nudgeOrientation(0, 18)}
                  aria-label="Up"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                >
                  <ArrowUp size={14} />
                </button>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => nudgeOrientation(-22.5, 0)}
                    aria-label="Left"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeOrientation(0, -18)}
                    aria-label="Down"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => nudgeOrientation(22.5, 0)}
                    aria-label="Right"
                    className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/15 text-white hover:bg-white/25 cursor-pointer"
                  >
                    <ArrowRight size={14} />
                  </button>
                </div>
                <span className="max-w-[96px] text-center text-[9px] leading-tight text-white/70">
                  {t.cameraManualHint}
                </span>
              </div>
            )}

            {isStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/75 text-sm">
                {t.cameraStarting}
              </div>
            )}

            {isStitching && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/85 text-sm font-semibold">
                <Sparkles size={32} className="mb-3 animate-spin text-[#ef8606]" />
                <span>{t.cameraStitching}</span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Shutter & Stitch Controls */}
      {!cameraError && (
        <div className="bg-black/95 px-4 pt-3 pb-6">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <button
              type="button"
              disabled={shots.length === 0 || isStitching}
              onClick={handleUndo}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-35 cursor-pointer"
            >
              <RotateCcw size={15} />
              <span>{t.cameraUndo}</span>
            </button>

            <button
              type="button"
              disabled={isStarting || isStitching}
              onClick={() => captureShot(isAligned && nearestInfo ? nearestInfo.target : null)}
              aria-label={t.cameraCaptureShot}
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#ef8606] text-white shadow-lg transition-transform active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Camera size={26} />
            </button>

            <button
              type="button"
              disabled={shots.length < MIN_SHOTS || isStitching}
              onClick={handleFinishStitch}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 disabled:bg-white/15 disabled:opacity-40 cursor-pointer"
            >
              {isStitching ? (
                <Sparkles size={15} className="animate-spin" />
              ) : (
                <Check size={15} />
              )}
              <span>{isStitching ? t.cameraStitching : t.cameraFinish}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
