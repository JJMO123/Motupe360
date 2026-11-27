const MAX_DATA_URL_LENGTH = 420_000;

export type ProcessedPanorama = {
  dataUrl: string;
  is360: boolean;
  width: number;
  height: number;
};

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

function encodeCanvasUnderLimit(
  sourceCanvas: HTMLCanvasElement,
  initialMaxWidth = 2048
): ProcessedPanorama {
  const attempts: { maxWidth: number; quality: number }[] = [
    { maxWidth: initialMaxWidth, quality: 0.76 },
    { maxWidth: Math.min(initialMaxWidth, 1600), quality: 0.66 },
    { maxWidth: Math.min(initialMaxWidth, 1280), quality: 0.58 },
    { maxWidth: Math.min(initialMaxWidth, 1024), quality: 0.5 },
  ];

  let finalDataUrl = '';
  let finalWidth = sourceCanvas.width;
  let finalHeight = sourceCanvas.height;

  for (const attempt of attempts) {
    const scale =
      sourceCanvas.width > attempt.maxWidth
        ? attempt.maxWidth / sourceCanvas.width
        : 1;
    const width = Math.max(1, Math.round(sourceCanvas.width * scale));
    const height = Math.max(1, Math.round(sourceCanvas.height * scale));

    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }
    ctx.drawImage(sourceCanvas, 0, 0, width, height);

    const candidate = out.toDataURL('image/jpeg', attempt.quality);
    finalDataUrl = candidate;
    finalWidth = width;
    finalHeight = height;

    if (candidate.length <= MAX_DATA_URL_LENGTH) {
      break;
    }
  }

  const ratio = finalWidth / Math.max(1, finalHeight);
  return {
    dataUrl: finalDataUrl,
    is360: ratio >= 1.65,
    width: finalWidth,
    height: finalHeight,
  };
}

export async function compressImageFileToDataUrl(
  file: File | Blob
): Promise<ProcessedPanorama> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return encodeCanvasUnderLimit(canvas, 2048);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function stitchCanvasFramesToPanorama(
  frames: HTMLCanvasElement[],
  overlapRatio = 0.16
): ProcessedPanorama {
  if (frames.length === 0) {
    throw new Error('No camera frames to stitch.');
  }

  if (frames.length === 1) {
    return encodeCanvasUnderLimit(frames[0], 1600);
  }

  const frameW = frames[0].width;
  const frameH = frames[0].height;
  const overlapPx = Math.round(frameW * overlapRatio);
  const stepPx = Math.max(1, frameW - overlapPx);
  const totalWidth = frameW + stepPx * (frames.length - 1);

  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = totalWidth;
  rawCanvas.height = frameH;
  const rawCtx = rawCanvas.getContext('2d');
  if (!rawCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  // Draw first frame completely
  rawCtx.drawImage(frames[0], 0, 0, frameW, frameH);

  // Feather-blend subsequent frames across the overlap zone
  const stripCanvas = document.createElement('canvas');
  stripCanvas.width = frameW;
  stripCanvas.height = frameH;
  const stripCtx = stripCanvas.getContext('2d');

  for (let i = 1; i < frames.length; i++) {
    const destX = i * stepPx;
    if (!stripCtx || overlapPx <= 0) {
      rawCtx.drawImage(frames[i], destX, 0, frameW, frameH);
      continue;
    }

    stripCtx.globalCompositeOperation = 'source-over';
    stripCtx.clearRect(0, 0, frameW, frameH);
    stripCtx.drawImage(frames[i], 0, 0, frameW, frameH);

    // Apply horizontal alpha ramp on left overlap edge
    stripCtx.globalCompositeOperation = 'destination-in';
    const maskGrad = stripCtx.createLinearGradient(0, 0, overlapPx, 0);
    maskGrad.addColorStop(0, 'rgba(0,0,0,0)');
    maskGrad.addColorStop(1, 'rgba(0,0,0,1)');
    stripCtx.fillStyle = maskGrad;
    stripCtx.fillRect(0, 0, overlapPx, frameH);
    stripCtx.fillStyle = 'rgba(0,0,0,1)';
    stripCtx.fillRect(overlapPx, 0, frameW - overlapPx, frameH);

    rawCtx.drawImage(stripCanvas, destX, 0);
  }

  const result = encodeCanvasUnderLimit(rawCanvas, 2048);
  return {
    ...result,
    is360: frames.length >= 3 || result.is360,
  };
}
