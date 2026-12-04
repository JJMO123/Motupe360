import { Download, QrCode, X } from 'lucide-react';
import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import { Language, uiText } from '../i18n/translations';

type QRCodeModalProps = {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  label: string;
  lang: Language;
};

export const QRCodeModal: React.FC<QRCodeModalProps> = ({
  isOpen,
  onClose,
  url,
  label,
  lang,
}) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const t = uiText[lang];

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    QRCode.toDataURL(url, {
      width: 512,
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

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `peru360-qr-${slug || 'app'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/65 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-[#E2DFE7] bg-white p-6 text-center text-[#161517] shadow-[0_14px_34px_rgba(22,21,23,0.16)] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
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

        <button
          type="button"
          onClick={handleDownload}
          disabled={!dataUrl}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] py-2.5 text-sm font-bold text-white transition-all hover:brightness-110 disabled:opacity-50 cursor-pointer"
        >
          <Download size={17} />
          <span>{t.qrDownload}</span>
        </button>
      </div>
    </div>
  );
};
