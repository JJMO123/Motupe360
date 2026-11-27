import { Camera, Check, RotateCcw, Sparkles, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Language, uiText } from '../i18n/translations';
import {
  ProcessedPanorama,
  stitchCanvasFramesToPanorama,
} from '../utils/imageStitcher';

type PanoramicCameraModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onCaptured: (result: ProcessedPanorama) => void;
  lang: Language;
};

const MAX_FRAMES = 6;
const MIN_FRAMES = 3;

export const PanoramicCameraModal: React.FC<PanoramicCameraModalProps> = ({
  isOpen,
  onClose,
  onCaptured,
  lang,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const framesRef = useRef<HTMLCanvasElement[]>([]);

  const [shotCount, setShotCount] = useState(0);
  const [ghostStripUrl, setGhostStripUrl] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isStitching, setIsStitching] = useState(false);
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
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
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

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      framesRef.current = [];
      setShotCount(0);
      setGhostStripUrl(null);
      setCameraError(null);
      return;
    }
    void startCamera(facingMode);
    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, startCamera, stopStream]);

  const updateGhostFromLastFrame = () => {
    const frames = framesRef.current;
    if (frames.length === 0) {
      setGhostStripUrl(null);
      return;
    }
    const last = frames[frames.length - 1];
    const stripWidth = Math.max(1, Math.round(last.width * 0.2));
    const stripCanvas = document.createElement('canvas');
    stripCanvas.width = stripWidth;
    stripCanvas.height = last.height;
    const sCtx = stripCanvas.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(
        last,
        last.width - stripWidth,
        0,
        stripWidth,
        last.height,
        0,
        0,
        stripWidth,
        last.height
      );
      setGhostStripUrl(stripCanvas.toDataURL('image/jpeg', 0.6));
    }
  };

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    if (framesRef.current.length >= MAX_FRAMES) return;

    const targetW = Math.min(960, video.videoWidth);
    const scale = targetW / video.videoWidth;
    const targetH = Math.round(video.videoHeight * scale);

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = targetW;
    frameCanvas.height = targetH;
    const ctx = frameCanvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetW, targetH);
    framesRef.current.push(frameCanvas);
    const nextCount = framesRef.current.length;
    setShotCount(nextCount);
    updateGhostFromLastFrame();

    if (nextCount >= MAX_FRAMES) {
      handleFinishStitch();
    }
  };

  const handleUndo = () => {
    if (framesRef.current.length === 0) return;
    framesRef.current.pop();
    setShotCount(framesRef.current.length);
    updateGhostFromLastFrame();
  };

  const handleFinishStitch = () => {
    if (framesRef.current.length === 0 || isStitching) return;
    setIsStitching(true);
    try {
      const result = stitchCanvasFramesToPanorama(framesRef.current, 0.16);
      stopStream();
      onCaptured(result);
    } catch {
      setCameraError(t.cameraStitchError);
    } finally {
      setIsStitching(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      role="dialog"
      aria-modal="true"
      aria-label={t.cameraModalTitle}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between bg-black/80 px-4 py-3 backdrop-blur-xs">
        <div>
          <h2 className="text-sm font-bold text-white">{t.cameraModalTitle}</h2>
          <p className="text-[11px] text-white/75">
            {t.cameraShotProgress} {shotCount} / {MAX_FRAMES}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
            }
            className="min-h-[40px] rounded-full bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
          >
            {t.cameraFlip}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Live Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-neutral-950">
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
              className="h-full w-full object-cover"
            />

            {/* Previous-shot ghost alignment strip on the left edge */}
            {ghostStripUrl && (
              <div className="pointer-events-none absolute top-0 bottom-0 left-0 w-[18%] overflow-hidden border-r-2 border-dashed border-[#ef8606]/90 opacity-55">
                <img
                  src={ghostStripUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            {/* Horizontal level guide */}
            <div className="pointer-events-none absolute inset-x-6 top-1/2 flex -translate-y-1/2 items-center justify-between">
              <span className="h-5 w-5 rounded-full border-2 border-white/70" />
              <div className="h-px flex-1 border-t border-dashed border-white/45" />
              <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#ef8606] bg-black/30">
                <span className="h-1.5 w-1.5 rounded-full bg-[#ef8606]" />
              </span>
              <div className="h-px flex-1 border-t border-dashed border-white/45" />
              <span className="h-5 w-5 rounded-full border-2 border-white/70" />
            </div>

            {/* Guidance Pill */}
            <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-xl bg-black/70 px-3.5 py-2 text-center text-xs font-medium text-white backdrop-blur-xs">
              {shotCount === 0 ? t.cameraGuideStart : t.cameraGuideRotate}
            </div>

            {isStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/75 text-sm">
                {t.cameraStarting}
              </div>
            )}
          </>
        )}
      </div>

      {/* Progress dots & Shutter Controls */}
      {!cameraError && (
        <div className="bg-black/90 px-4 pt-3 pb-6">
          <div className="mb-4 flex items-center justify-center gap-2">
            {Array.from({ length: MAX_FRAMES }).map((_, i) => (
              <span
                key={i}
                className={`h-2 rounded-full transition-all ${
                  i < shotCount ? 'w-6 bg-[#ef8606]' : 'w-2 bg-white/30'
                }`}
              />
            ))}
          </div>

          <div className="mx-auto flex max-w-md items-center justify-between gap-4">
            <button
              type="button"
              disabled={shotCount === 0 || isStitching}
              onClick={handleUndo}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-35 cursor-pointer"
            >
              <RotateCcw size={15} />
              <span>{t.cameraUndo}</span>
            </button>

            <button
              type="button"
              disabled={isStarting || isStitching || shotCount >= MAX_FRAMES}
              onClick={handleCaptureFrame}
              aria-label={t.cameraCaptureShot}
              className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#ef8606] text-white shadow-lg transition-transform active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              <Camera size={26} />
            </button>

            <button
              type="button"
              disabled={shotCount < MIN_FRAMES || isStitching}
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
