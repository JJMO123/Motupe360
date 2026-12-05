const MAX_DATA_URL_LENGTH = 520_000;

export type ProcessedPanorama = {
  dataUrl: string;
  is360: boolean;
  width: number;
  height: number;
};

export type SphericalFrame = {
  canvas: HTMLCanvasElement;
  yawDeg: number;
  pitchDeg: number;
};

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = src;
  });
}

async function drawFileToCanvas(
  file: File | Blob,
  maxWidth: number
): Promise<{ canvas: HTMLCanvasElement; srcWidth: number; srcHeight: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      try {
        const srcWidth = bitmap.width;
        const srcHeight = bitmap.height;
        const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(srcWidth * scale));
        canvas.height = Math.max(1, Math.round(srcHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas 2D context unavailable.');
        }
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return { canvas, srcWidth, srcHeight };
      } finally {
        bitmap.close();
      }
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(srcWidth * scale));
    canvas.height = Math.max(1, Math.round(srcHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, srcWidth, srcHeight };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function encodeCanvasUnderLimit(
  sourceCanvas: HTMLCanvasElement,
  initialMaxWidth = 2048
): ProcessedPanorama {
  const attempts: { maxWidth: number; quality: number }[] = [
    { maxWidth: initialMaxWidth, quality: 0.8 },
    { maxWidth: Math.min(initialMaxWidth, 1600), quality: 0.72 },
    { maxWidth: Math.min(initialMaxWidth, 1400), quality: 0.64 },
    { maxWidth: Math.min(initialMaxWidth, 1200), quality: 0.56 },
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
    is360: ratio >= 1.55,
    width: finalWidth,
    height: finalHeight,
  };
}

export function compressCanvasToDataUrl(
  canvas: HTMLCanvasElement,
  initialMaxWidth = 1440
): ProcessedPanorama {
  const result = encodeCanvasUnderLimit(canvas, initialMaxWidth);
  return {
    ...result,
    is360: false,
  };
}

export async function compressImageFileToDataUrl(
  file: File | Blob
): Promise<ProcessedPanorama> {
  const { canvas } = await drawFileToCanvas(file, 1600);
  const result = encodeCanvasUnderLimit(canvas, 1600);
  return {
    ...result,
    is360: false,
  };
}

export async function compressPanoramaAndThumbnail(
  file: File | Blob
): Promise<{
  panoramaDataUrl: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
  aspectRatio: number;
  isFull360: boolean;
}> {
  const { canvas } = await drawFileToCanvas(file, 2048);
  const workW = canvas.width;
  const workH = canvas.height;

  // Compress 360° panorama under 520KB for Firestore document headroom
  const pano = encodeCanvasUnderLimit(canvas, 2048);

  // Create 480x320 center-cropped thumbnail under 140KB
  const thumbW = 480;
  const thumbH = 320;
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const tCtx = thumbCanvas.getContext('2d');
  if (!tCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  const targetAspect = thumbW / thumbH;
  const srcAspect = workW / Math.max(1, workH);
  let sx = 0;
  let sy = 0;
  let sw = workW;
  let sh = workH;
  if (srcAspect > targetAspect) {
    sw = Math.round(workH * targetAspect);
    sx = Math.round((workW - sw) / 2);
  } else {
    sh = Math.round(workW / targetAspect);
    sy = Math.round((workH - sh) / 2);
  }
  tCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, thumbW, thumbH);
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);
  const ratio = Number((pano.width / Math.max(1, pano.height)).toFixed(2));

  return {
    panoramaDataUrl: pano.dataUrl,
    thumbnailDataUrl,
    width: pano.width,
    height: pano.height,
    aspectRatio: ratio,
    isFull360: ratio >= 1.55 && ratio <= 2.35,
  };
}

function canvasToJpegBlob(
  canvas: HTMLCanvasElement,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not encode JPEG blob.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

export async function renderHighResImageBlob(
  file: File | Blob,
  maxWidth = 2560,
  quality = 0.86
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  aspectRatio: number;
}> {
  const { canvas } = await drawFileToCanvas(file, maxWidth);
  const blob = await canvasToJpegBlob(canvas, quality);
  const aspectRatio = Number((canvas.width / Math.max(1, canvas.height)).toFixed(2));
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    aspectRatio,
  };
}

export async function renderHighResPanoramaAndThumbBlobs(
  file: File | Blob,
  maxWidth = 6144,
  quality = 0.88
): Promise<{
  panoramaBlob: Blob;
  thumbnailBlob: Blob;
  width: number;
  height: number;
  aspectRatio: number;
  isFull360: boolean;
}> {
  const { canvas } = await drawFileToCanvas(file, maxWidth);
  const workW = canvas.width;
  const workH = canvas.height;
  const panoramaBlob = await canvasToJpegBlob(canvas, quality);

  const thumbW = 640;
  const thumbH = 426;
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const tCtx = thumbCanvas.getContext('2d');
  if (!tCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  const targetAspect = thumbW / thumbH;
  const srcAspect = workW / Math.max(1, workH);
  let sx = 0;
  let sy = 0;
  let sw = workW;
  let sh = workH;
  if (srcAspect > targetAspect) {
    sw = Math.round(workH * targetAspect);
    sx = Math.round((workW - sw) / 2);
  } else {
    sh = Math.round(workW / targetAspect);
    sy = Math.round((workH - sh) / 2);
  }
  tCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, thumbW, thumbH);
  const thumbnailBlob = await canvasToJpegBlob(thumbCanvas, 0.84);

  const aspectRatio = Number((workW / Math.max(1, workH)).toFixed(2));
  return {
    panoramaBlob,
    thumbnailBlob,
    width: workW,
    height: workH,
    aspectRatio,
    isFull360: aspectRatio >= 1.55 && aspectRatio <= 2.35,
  };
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

  rawCtx.drawImage(frames[0], 0, 0, frameW, frameH);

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

/**
 * Stitches dense multi-angle spherical captures (Street View Photo Sphere style)
 * into a distortion-free 2:1 equirectangular 360° projection, automatically adapting
 * FOV to portrait or landscape frames and blending seams cleanly.
 */
export function stitchSphericalFramesToEquirectangular(
  frames: SphericalFrame[],
  majorFovDeg = 68
): ProcessedPanorama {
  if (frames.length === 0) {
    throw new Error('No spherical frames to stitch.');
  }

  const outW = 1600;
  const outH = 800;
  const totalPixels = outW * outH;

  const accumR = new Float32Array(totalPixels);
  const accumG = new Float32Array(totalPixels);
  const accumB = new Float32Array(totalPixels);
  const accumW = new Float32Array(totalPixels);

  const sinLon = new Float32Array(outW);
  const cosLon = new Float32Array(outW);
  for (let px = 0; px < outW; px++) {
    const lon = ((px + 0.5) / outW - 0.5) * Math.PI * 2;
    sinLon[px] = Math.sin(lon);
    cosLon[px] = Math.cos(lon);
  }

  const sinLat = new Float32Array(outH);
  const cosLat = new Float32Array(outH);
  for (let py = 0; py < outH; py++) {
    const lat = (0.5 - (py + 0.5) / outH) * Math.PI;
    sinLat[py] = Math.sin(lat);
    cosLat[py] = Math.cos(lat);
  }

  const halfTanMajor = Math.tan((majorFovDeg * Math.PI) / 360);

  for (const frame of frames) {
    const fw = frame.canvas.width;
    const fh = frame.canvas.height;
    const ctx = frame.canvas.getContext('2d');
    if (!ctx || fw === 0 || fh === 0) continue;

    const srcData = ctx.getImageData(0, 0, fw, fh).data;

    // Match real smartphone sensor aspect ratio (portrait vs landscape) to avoid distortion
    const halfTanX = fw >= fh ? halfTanMajor : halfTanMajor * (fw / fh);
    const halfTanY = fh > fw ? halfTanMajor : halfTanMajor * (fh / fw);
    const maxHalfAngle = Math.atan(Math.hypot(halfTanX, halfTanY)) + 0.08;

    const yaw = (frame.yawDeg * Math.PI) / 180;
    const pitch = (frame.pitchDeg * Math.PI) / 180;

    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const fx = cosP * sinY;
    const fy = sinP;
    const fz = cosP * cosY;

    const rx = cosY;
    const ry = 0;
    const rz = -sinY;

    const ux = -sinP * sinY;
    const uy = cosP;
    const uz = -sinP * cosY;

    const latMin = Math.max(-Math.PI / 2, pitch - maxHalfAngle);
    const latMax = Math.min(Math.PI / 2, pitch + maxHalfAngle);
    const pyMin = Math.max(0, Math.floor((0.5 - latMax / Math.PI) * outH) - 1);
    const pyMax = Math.min(outH - 1, Math.ceil((0.5 - latMin / Math.PI) * outH) + 1);

    // Fast longitude span culling when frame does not wrap over zenith/nadir
    const nearPole = Math.abs(pitch) + maxHalfAngle >= Math.PI / 2 - 0.14;
    const minCosLat = Math.max(0.18, Math.cos(Math.max(Math.abs(latMin), Math.abs(latMax))));
    const halfLonSpan = nearPole
      ? Math.PI
      : Math.min(Math.PI, Math.atan(halfTanX / minCosLat) + 0.12);

    const normalizedLonCenter =
      ((((frame.yawDeg + 180) % 360) + 360) % 360 - 180) * (Math.PI / 180);
    const pxSpan = nearPole
      ? outW
      : Math.min(outW, Math.ceil((halfLonSpan / Math.PI) * outW) + 4);
    const pxCenter = Math.round((normalizedLonCenter / (Math.PI * 2) + 0.5) * outW);
    const pxStart = nearPole ? 0 : pxCenter - Math.ceil(pxSpan / 2);
    const pxEnd = nearPole ? outW - 1 : pxCenter + Math.ceil(pxSpan / 2);

    for (let py = pyMin; py <= pyMax; py++) {
      const cLat = cosLat[py];
      const sLat = sinLat[py];
      const rowOffset = py * outW;

      for (let rawPx = pxStart; rawPx <= pxEnd; rawPx++) {
        const px = ((rawPx % outW) + outW) % outW;
        const vx = cLat * sinLon[px];
        const vy = sLat;
        const vz = cLat * cosLon[px];

        const depth = vx * fx + vy * fy + vz * fz;
        if (depth <= 0.25) continue;

        const xCam = (vx * rx + vy * ry + vz * rz) / depth;
        const uNorm = xCam / halfTanX;
        if (uNorm < -1 || uNorm > 1) continue;

        const yCam = (vx * ux + vy * uy + vz * uz) / depth;
        const vNorm = -yCam / halfTanY;
        if (vNorm < -1 || vNorm > 1) continue;

        const sx = (uNorm + 1) * 0.5 * (fw - 1);
        const sy = (vNorm + 1) * 0.5 * (fh - 1);

        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const x1 = Math.min(fw - 1, x0 + 1);
        const y1 = Math.min(fh - 1, y0 + 1);
        const tx = sx - x0;
        const ty = sy - y0;

        const i00 = (y0 * fw + x0) * 4;
        const i10 = (y0 * fw + x1) * 4;
        const i01 = (y1 * fw + x0) * 4;
        const i11 = (y1 * fw + x1) * 4;

        const w00 = (1 - tx) * (1 - ty);
        const w10 = tx * (1 - ty);
        const w01 = (1 - tx) * ty;
        const w11 = tx * ty;

        const r =
          srcData[i00] * w00 +
          srcData[i10] * w10 +
          srcData[i01] * w01 +
          srcData[i11] * w11;
        const g =
          srcData[i00 + 1] * w00 +
          srcData[i10 + 1] * w10 +
          srcData[i01 + 1] * w01 +
          srcData[i11 + 1] * w11;
        const b =
          srcData[i00 + 2] * w00 +
          srcData[i10 + 2] * w10 +
          srcData[i01 + 2] * w01 +
          srcData[i11 + 2] * w11;

        const edgeX = Math.max(0, 1 - Math.abs(uNorm));
        const edgeY = Math.max(0, 1 - Math.abs(vNorm));
        const weight = Math.pow(edgeX * edgeY, 1.8) + 0.001;

        const outIdx = rowOffset + px;
        accumR[outIdx] += r * weight;
        accumG[outIdx] += g * weight;
        accumB[outIdx] += b * weight;
        accumW[outIdx] += weight;
      }
    }
  }

  let skyR = 135;
  let skyG = 175;
  let skyB = 215;
  let skySamples = 0;
  let skySumR = 0;
  let skySumG = 0;
  let skySumB = 0;

  let gndR = 82;
  let gndG = 72;
  let gndB = 60;
  let gndSamples = 0;
  let gndSumR = 0;
  let gndSumG = 0;
  let gndSumB = 0;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Canvas 2D context unavailable.');
  }
  const outImg = outCtx.createImageData(outW, outH);
  const outPixels = outImg.data;

  for (let py = 0; py < outH; py++) {
    for (let px = 0; px < outW; px++) {
      const idx = py * outW + px;
      const w = accumW[idx];
      if (w > 0) {
        const r = accumR[idx] / w;
        const g = accumG[idx] / w;
        const b = accumB[idx] / w;
        if (py < outH * 0.35) {
          skySumR += r;
          skySumG += g;
          skySumB += b;
          skySamples++;
        } else if (py > outH * 0.65) {
          gndSumR += r;
          gndSumG += g;
          gndSumB += b;
          gndSamples++;
        }
      }
    }
  }

  if (skySamples > 0) {
    skyR = skySumR / skySamples;
    skyG = skySumG / skySamples;
    skyB = skySumB / skySamples;
  }
  if (gndSamples > 0) {
    gndR = gndSumR / gndSamples;
    gndG = gndSumG / gndSamples;
    gndB = gndSumB / gndSamples;
  }

  // Fill pixels and softly interpolate any remaining uncaptured holes
  for (let px = 0; px < outW; px++) {
    let firstValidY = -1;
    let lastValidY = -1;
    for (let py = 0; py < outH; py++) {
      if (accumW[py * outW + px] > 0) {
        if (firstValidY === -1) firstValidY = py;
        lastValidY = py;
      }
    }

    for (let py = 0; py < outH; py++) {
      const idx = py * outW + px;
      const p4 = idx * 4;
      const w = accumW[idx];

      if (w > 0) {
        outPixels[p4] = Math.min(255, Math.max(0, Math.round(accumR[idx] / w)));
        outPixels[p4 + 1] = Math.min(255, Math.max(0, Math.round(accumG[idx] / w)));
        outPixels[p4 + 2] = Math.min(255, Math.max(0, Math.round(accumB[idx] / w)));
        outPixels[p4 + 3] = 255;
      } else if (firstValidY !== -1 && py < firstValidY) {
        const edgeIdx = firstValidY * outW + px;
        const ew = accumW[edgeIdx];
        const er = accumR[edgeIdx] / ew;
        const eg = accumG[edgeIdx] / ew;
        const eb = accumB[edgeIdx] / ew;
        const t = Math.min(1, (firstValidY - py) / Math.max(24, firstValidY));
        const blend = t * t * (3 - 2 * t);
        outPixels[p4] = Math.round(er * (1 - blend) + skyR * blend);
        outPixels[p4 + 1] = Math.round(eg * (1 - blend) + skyG * blend);
        outPixels[p4 + 2] = Math.round(eb * (1 - blend) + skyB * blend);
        outPixels[p4 + 3] = 255;
      } else if (lastValidY !== -1 && py > lastValidY) {
        const edgeIdx = lastValidY * outW + px;
        const ew = accumW[edgeIdx];
        const er = accumR[edgeIdx] / ew;
        const eg = accumG[edgeIdx] / ew;
        const eb = accumB[edgeIdx] / ew;
        const dist = outH - 1 - lastValidY;
        const t = Math.min(1, (py - lastValidY) / Math.max(24, dist));
        const blend = t * t * (3 - 2 * t);
        outPixels[p4] = Math.round(er * (1 - blend) + gndR * blend);
        outPixels[p4 + 1] = Math.round(eg * (1 - blend) + gndG * blend);
        outPixels[p4 + 2] = Math.round(eb * (1 - blend) + gndB * blend);
        outPixels[p4 + 3] = 255;
      } else {
        // Internal gap between neighboring columns: search nearest left/right captured pixel on this row
        let leftX = -1;
        let rightX = -1;
        for (let step = 1; step <= 80; step++) {
          const lx = (px - step + outW) % outW;
          const rx = (px + step) % outW;
          if (leftX === -1 && accumW[py * outW + lx] > 0) leftX = lx;
          if (rightX === -1 && accumW[py * outW + rx] > 0) rightX = rx;
          if (leftX !== -1 && rightX !== -1) break;
        }
        if (leftX !== -1 && rightX !== -1) {
          const li = py * outW + leftX;
          const ri = py * outW + rightX;
          const lw = accumW[li];
          const rw = accumW[ri];
          outPixels[p4] = Math.round((accumR[li] / lw + accumR[ri] / rw) * 0.5);
          outPixels[p4 + 1] = Math.round((accumG[li] / lw + accumG[ri] / rw) * 0.5);
          outPixels[p4 + 2] = Math.round((accumB[li] / lw + accumB[ri] / rw) * 0.5);
          outPixels[p4 + 3] = 255;
        } else {
          const vt = py / (outH - 1);
          outPixels[p4] = Math.round(skyR * (1 - vt) + gndR * vt);
          outPixels[p4 + 1] = Math.round(skyG * (1 - vt) + gndG * vt);
          outPixels[p4 + 2] = Math.round(skyB * (1 - vt) + gndB * vt);
          outPixels[p4 + 3] = 255;
        }
      }
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const encoded = encodeCanvasUnderLimit(outCanvas, 1600);
  return {
    ...encoded,
    is360: true,
  };
}
