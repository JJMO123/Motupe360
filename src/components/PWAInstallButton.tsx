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
            ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#ef8606] bg-white px-5 text-base font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] dark:bg-[#141820] dark:hover:bg-[#1d222e] cursor-pointer'
            : 'flex items-center gap-1.5 rounded-lg bg-[#ef8606] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#d97704] cursor-pointer'
        }
      >
        <Download size={variant === 'full' ? 20 : 15} />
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
              ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-[#ef8606] bg-white px-5 text-base font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] dark:bg-[#141820] dark:hover:bg-[#1d222e] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-lg border border-[#ef8606] bg-white px-3 py-1.5 text-xs font-bold text-[#ef8606] transition-colors hover:bg-[#fff7ed] dark:bg-[#141820] dark:hover:bg-[#1d222e] cursor-pointer'
          }
        >
          <Smartphone size={variant === 'full' ? 20 : 15} />
          <span>{t.installIOS}</span>
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#e4e7ec] bg-white p-6 shadow-xl dark:border-[#242a36] dark:bg-[#141820]">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-[#111318] dark:text-white">
                  {t.iosModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label="Cerrar"
                  className="rounded-full p-1 text-[#4b5563] hover:bg-[#f3f4f6] dark:text-[#9ca3af] dark:hover:bg-[#1e2430] cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#374151] dark:text-[#cbd5e1]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-xs font-bold text-[#ef8606]">
                    1
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {t.iosStep1} <Share size={14} />
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-xs font-bold text-[#ef8606]">
                    2
                  </span>
                  <span>{t.iosStep2}</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-5 w-full rounded-xl bg-[#ef8606] py-2.5 text-sm font-bold text-white hover:bg-[#d97704] cursor-pointer"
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
