import { Download, Share, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language, uiText } from '../i18n/translations';

type PWAInstallButtonProps = {
  variant?: 'full' | 'compact';
  lang?: Language;
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  lang = 'es',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const t = uiText[lang];

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'full'
            ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#111318] bg-white px-5 text-base font-bold text-[#111318] transition-colors hover:bg-[#f7f7f8] cursor-pointer'
            : 'flex items-center gap-1.5 rounded-xl bg-[#ef8606] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#d97704] cursor-pointer'
        }
      >
        <Download size={variant === 'full' ? 20 : 15} className={variant === 'full' ? 'text-[#ef8606]' : ''} />
        <span>{t.installApp}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className={
            variant === 'full'
              ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#111318] bg-white px-5 text-base font-bold text-[#111318] transition-colors hover:bg-[#f7f7f8] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-xl border border-[#ef8606] bg-white px-3 py-1.5 text-xs font-bold text-[#ef8606] transition-colors hover:bg-[#fff6eb] cursor-pointer'
          }
        >
          <Smartphone size={variant === 'full' ? 20 : 15} className={variant === 'full' ? 'text-[#ef8606]' : ''} />
          <span>{t.installIOS}</span>
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#e5e7ec] bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-[#111318]">
                  {t.iosModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label="Cerrar"
                  className="rounded-full p-1 text-[#6e7585] transition-colors hover:bg-[#f1f2f5] hover:text-[#111318] cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#4a505c]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#111318] text-xs font-bold text-[#ef8606]">
                    1
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {t.iosStep1} <Share size={14} className="text-[#ef8606]" />
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#111318] text-xs font-bold text-[#ef8606]">
                    2
                  </span>
                  <span>{t.iosStep2}</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-5 w-full rounded-xl bg-[#ef8606] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
              >
                {t.gotIt}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
