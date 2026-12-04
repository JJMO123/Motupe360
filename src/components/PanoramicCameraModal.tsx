import { Camera, Check, RefreshCw, RotateCcw, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Language, uiText } from '../i18n/translations';
import { compressCanvasToDataUrl, ProcessedPanorama } from '../utils/imageStitcher';

type PanoramicCameraModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onCaptured: (result: ProcessedPanorama) => void;
  lang: Language;
};

export const PanoramicCameraModal: React.FC<PanoramicCameraModalProps> = ({
  isOpen,
  onClose,
  onCaptured,
  lang,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [capturedPhoto, setCapturedPhoto] = useState<ProcessedPanorama | null>(null);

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
            width: { ideal: 1600 },
            height: { ideal: 1200 },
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
      setCapturedPhoto(null);
      setCameraError(null);
      return;
    }

    if (!capturedPhoto) {
      void startCamera(facingMode);
    }

    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, capturedPhoto, startCamera, stopStream]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const maxEdge = 1440;
    const scale = Math.min(1, maxEdge / Math.max(video.videoWidth, video.videoHeight));
    const targetW = Math.max(1, Math.round(video.videoWidth * scale));
    const targetH = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, targetW, targetH);

    try {
      const processed = compressCanvasToDataUrl(canvas, 1440);
      stopStream();
      setCapturedPhoto(processed);
    } catch {
      setCameraError(t.cameraStitchError);
    }
  };

  if (!isOpen) return null;

  if (capturedPhoto) {
    return (
      <div
        className="fixed inset-0 z-50 flex flex-col bg-[#161517] text-[#F7F6F2]"
        role="dialog"
        aria-modal="true"
        aria-label={t.cameraPreviewTitle}
      >
        <div className="flex items-center justify-between bg-[#1F1E22]/85 px-4 py-3 backdrop-blur-md border-b border-[#34313A]">
          <h2 className="text-sm font-bold text-[#F7F6F2]">{t.cameraPreviewTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#28262C] text-[#F7F6F2] hover:bg-[#34313A] cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-hidden bg-[#161517] p-2">
          <img
            src={capturedPhoto.dataUrl}
            alt={t.cameraPreviewTitle}
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        </div>

        <div className="flex items-center justify-between gap-3 bg-[#1F1E22]/90 px-4 pt-3 pb-6 backdrop-blur-md border-t border-[#34313A]">
          <button
            type="button"
            onClick={() => setCapturedPhoto(null)}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full border border-[#34313A] bg-[#28262C] px-4 text-xs font-bold text-[#F7F6F2] hover:bg-[#34313A] cursor-pointer"
          >
            <RotateCcw size={16} />
            <span>{t.cameraRetake}</span>
          </button>
          <button
            type="button"
            onClick={() => onCaptured(capturedPhoto)}
            className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
          >
            <Check size={16} />
            <span>{t.cameraUsePhoto}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#161517] text-[#F7F6F2] select-none"
      role="dialog"
      aria-modal="true"
      aria-label={t.cameraModalTitle}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 bg-[#161517]/85 px-4 py-3 backdrop-blur-xs border-b border-[#34313A]">
        <h2 className="truncate text-sm font-bold text-[#F7F6F2]">{t.cameraModalTitle}</h2>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
            }
            aria-label={t.cameraFlip}
            title={t.cameraFlip}
            className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#34313A] bg-[#28262C] px-3 text-xs font-semibold text-[#F7F6F2] hover:bg-[#34313A] cursor-pointer"
          >
            <RefreshCw size={14} className="text-[#f3cf1f]" />
            <span>{t.cameraFlip}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeLabel}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#34313A] bg-[#28262C] text-[#F7F6F2] hover:bg-[#34313A] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* Live Viewfinder */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#161517]">
        {cameraError ? (
          <div className="max-w-sm px-6 text-center">
            <Camera size={38} className="mx-auto mb-3 text-[#f3cf1f]" />
            <p className="text-sm leading-relaxed text-[#C6C2CE]">{cameraError}</p>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 py-2.5 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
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

            {isStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#161517]/75 text-sm text-[#F7F6F2]">
                {t.cameraStarting}
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Shutter */}
      {!cameraError && (
        <div className="flex items-center justify-center bg-[#161517]/90 px-4 pt-4 pb-7 backdrop-blur-md border-t border-[#34313A]">
          <button
            type="button"
            disabled={isStarting}
            onClick={handleCapture}
            aria-label={t.cameraCaptureShot}
            className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#f3cf1f] bg-gradient-to-r from-[#FF5412] to-[#F42B6E] text-white shadow-lg transition-transform active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Camera size={26} />
          </button>
        </div>
      )}
    </div>
  );
};
