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
        dark: '#231a0f',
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
    link.download = `motupe360-qr-${slug || 'app'}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-[#e5e7eb] bg-white p-6 text-center shadow-2xl dark:border-[#242a36] dark:bg-[#141820]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#111318] dark:text-white">
            <QrCode size={20} className="text-[#ef8606]" />
            <h3 className="text-base font-bold">{t.qrModalTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-1 text-[#6b7280] hover:bg-neutral-100 dark:text-[#9ca3af] dark:hover:bg-[#1c212c] cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <p className="mt-2 text-xs text-[#6b7280] dark:text-[#9ca3af]">
          {t.qrModalSubtitle}
        </p>
        <p className="mt-1 text-sm font-bold text-[#ef8606]">{label}</p>

        <div className="my-4 flex justify-center">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR ${label}`}
              className="h-52 w-52 rounded-xl border border-[#e5e7eb] bg-white p-2"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center rounded-xl bg-neutral-100 dark:bg-[#1c212c]">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#ef8606] border-t-transparent" />
            </div>
          )}
        </div>

        <p className="mb-4 truncate rounded-lg bg-[#f6f7f9] px-3 py-1.5 text-[11px] text-[#6b7280] dark:bg-[#1c212c] dark:text-[#9ca3af]">
          {url}
        </p>

        <button
          type="button"
          onClick={handleDownload}
          disabled={!dataUrl}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-[#ef8606] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#d97704] disabled:opacity-50 cursor-pointer"
        >
          <Download size={17} />
          <span>{t.qrDownload}</span>
        </button>
      </div>
    </div>
  );
};
