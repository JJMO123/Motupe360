import { Download, FileImage, Printer, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import { Language, uiText } from '../i18n/translations';

type QRCodeModalProps = {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  label: string;
  subtitle?: string;
  lang: Language;
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) {
        break;
      }
    }
  }
  if (lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > lines.join(' ').split(/\s+/).length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1)}…` : last;
  }
  return lines;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load error'));
    img.src = src;
  });
}

export const QRCodeModal: React.FC<QRCodeModalProps> = ({
  isOpen,
  onClose,
  url,
  label,
  subtitle,
  lang,
}) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [renderingPoster, setRenderingPoster] = useState(false);
  const t = uiText[lang];

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: 680,
      margin: 2,
      color: {
        dark: '#161517',
        light: '#ffffff',
      },
    })
      .then((res) => {
        if (!cancelled) setDataUrl(res);
      })
      .catch(() => {
        if (!cancelled) setDataUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, url]);

  if (!isOpen) return null;

  const slug = label
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const handleDownloadQR = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `peru360-qr-${slug || 'app'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPoster = async () => {
    if (!dataUrl || renderingPoster) return;
    setRenderingPoster(true);
    try {
      const width = 1200;
      const height = 1600;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White poster background
      ctx.fillStyle = '#F7F6F2';
      ctx.fillRect(0, 0, width, height);

      // Header Onyx Band
      ctx.fillStyle = '#161517';
      ctx.fillRect(0, 0, width, 300);

      // Top gradient accent bar
      const barGrad = ctx.createLinearGradient(0, 290, width, 306);
      barGrad.addColorStop(0, '#FF5412');
      barGrad.addColorStop(0.5, '#F42B6E');
      barGrad.addColorStop(1, '#f3cf1f');
      ctx.fillStyle = barGrad;
      ctx.fillRect(0, 290, width, 16);

      // Brand logo inside header
      try {
        const logoImg = await loadImageElement('/assets/aistudio/1796369095407_0b722a82.jpg');
        ctx.save();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(90, 62, 168, 168, 34);
        ctx.fill();
        ctx.clip();
        ctx.drawImage(logoImg, 96, 68, 156, 156);
        ctx.restore();
      } catch {
        // proceed cleanly without logo if offline cache misses
      }

      // Header brand text
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 66px Montserrat, "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Perú en 360°', 292, 142);

      ctx.fillStyle = '#f3cf1f';
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        lang === 'en' ? 'INTERACTIVE 360° TOUR EXPERIENCE' : 'EXPERIENCIA TURÍSTICA INTERACTIVA 360°',
        294,
        196
      );

      // Central white card
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#E2DFE7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(80, 355, width - 160, 1080, 48);
      ctx.fill();
      ctx.stroke();

      // Place / Business title
      ctx.fillStyle = '#161517';
      ctx.font = '800 54px Montserrat, "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      const titleLines = wrapCanvasText(ctx, label, width - 260, 2);
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, 448 + idx * 64);
      });

      if (subtitle) {
        ctx.fillStyle = '#D92D4C';
        ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
        const subLines = wrapCanvasText(ctx, subtitle, width - 260, 1);
        if (subLines[0]) {
          ctx.fillText(subLines[0], width / 2, 448 + titleLines.length * 64 + 12);
        }
      }

      // QR Code box
      const qrImg = await loadImageElement(dataUrl);
      const qrSize = 680;
      const qrX = (width - qrSize) / 2;
      const qrY = 595;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#f3cf1f';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 36);
      ctx.fill();
      ctx.stroke();
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // CTA text below QR
      ctx.fillStyle = '#161517';
      ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        lang === 'en'
          ? 'Scan with your camera to explore in 360°'
          : 'Escanea con tu cámara para vivir el recorrido 360°',
        width / 2,
        1368
      );

      // Footer URL pill
      ctx.fillStyle = '#4A4752';
      ctx.font = '600 24px monospace';
      const displayUrl = url.length > 64 ? `${url.slice(0, 61)}…` : url;
      ctx.fillText(displayUrl, width / 2, 1515);

      const posterUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = posterUrl;
      link.download = `peru360-cartel-${slug || 'qr'}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setRenderingPoster(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/65 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="no-print w-full max-w-sm rounded-2xl border border-[#E2DFE7] bg-white p-6 text-center text-[#161517] shadow-[0_14px_34px_rgba(22,21,23,0.16)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#161517] dark:text-[#F7F6F2]">
            <QrCode size={20} className="text-[#FF5412] dark:text-[#f3cf1f]" />
            <h3 className="font-display text-base font-bold">{t.qrModalTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-1 text-[#6F6A7A] transition-colors hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#948F9E] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2] cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <p className="mt-2 text-xs text-[#4A4752] dark:text-[#C6C2CE]">
          {t.qrModalSubtitle}
        </p>
        <p className="mt-1 text-sm font-bold text-[#D92D4C] dark:text-[#f3cf1f]">{label}</p>
        {subtitle && (
          <p className="mt-0.5 text-xs font-medium text-[#6F6A7A] dark:text-[#948F9E]">
            {subtitle}
          </p>
        )}

        <div className="my-4 flex justify-center">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR ${label}`}
              className="h-52 w-52 rounded-xl border border-[#E2DFE7] bg-white p-2 dark:border-[#34313A]"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center rounded-xl bg-[#EFECE6] dark:bg-[#28262C]">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#FF5412] border-t-transparent dark:border-[#f3cf1f]" />
            </div>
          )}
        </div>

        <p className="mb-4 truncate rounded-lg bg-[#EFECE6] px-3 py-1.5 text-[11px] text-[#4A4752] dark:bg-[#28262C] dark:text-[#948F9E]">
          {url}
        </p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void handleDownloadPoster()}
            disabled={!dataUrl || renderingPoster}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] py-2.5 text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            <FileImage size={17} />
            <span>
              {renderingPoster
                ? lang === 'en'
                  ? 'Creating poster…'
                  : 'Generando cartel…'
                : lang === 'en'
                  ? 'Download QR Poster (PNG)'
                  : 'Descargar cartel QR (PNG)'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadQR}
              disabled={!dataUrl}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] py-2 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/60 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 disabled:opacity-50 cursor-pointer"
            >
              <Download size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
              <span>{t.qrDownload}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!dataUrl}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] py-2 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/60 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] dark:hover:border-[#f3cf1f]/60 disabled:opacity-50 cursor-pointer"
            >
              <Printer size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
              <span>{lang === 'en' ? 'Print poster' : 'Imprimir'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated printable poster sheet visible exclusively under @media print */}
      <div className="qr-poster-print-sheet hidden">
        <div className="w-full max-w-xl overflow-hidden rounded-3xl border-2 border-[#E2DFE7] bg-white text-center text-[#161517] shadow-none">
          <div className="flex items-center justify-center gap-4 bg-[#161517] px-8 py-6 text-white">
            <img
              src="/assets/aistudio/1796369095407_0b722a82.jpg"
              alt="Perú en 360°"
              className="h-16 w-16 rounded-2xl bg-white object-contain p-1"
            />
            <div className="text-left">
              <p className="font-display text-2xl font-extrabold tracking-tight text-white">
                Perú en <span className="text-[#f3cf1f]">360°</span>
              </p>
              <p className="text-xs font-bold tracking-[0.14em] text-[#f3cf1f] uppercase">
                {lang === 'en' ? 'Interactive 360° Experience' : 'Experiencia Turística 360°'}
              </p>
            </div>
          </div>

          <div className="h-2 w-full bg-gradient-to-r from-[#FF5412] via-[#F42B6E] to-[#f3cf1f]" />

          <div className="px-8 py-8">
            <h2 className="font-display text-3xl font-extrabold text-[#161517]">{label}</h2>
            {subtitle && (
              <p className="mt-1 text-base font-bold text-[#D92D4C]">{subtitle}</p>
            )}

            {dataUrl && (
              <div className="my-6 inline-block rounded-3xl border-4 border-[#f3cf1f] bg-white p-4">
                <img src={dataUrl} alt={`QR ${label}`} className="h-72 w-72" />
              </div>
            )}

            <p className="text-lg font-bold text-[#161517]">
              {lang === 'en'
                ? 'Scan with your camera to explore in 360°'
                : 'Escanea con tu cámara para vivir el recorrido 360°'}
            </p>
            <p className="mt-2 break-all font-mono text-xs text-[#6F6A7A]">{url}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
