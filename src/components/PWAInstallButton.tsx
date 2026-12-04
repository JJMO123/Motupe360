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
            ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#34313A] bg-[#1F1E22] px-5 text-base font-bold text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.3)] transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#28262C] cursor-pointer'
            : 'flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 cursor-pointer'
        }
      >
        <Download size={variant === 'full' ? 20 : 15} className={variant === 'full' ? 'text-[#f3cf1f]' : ''} />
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
              ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#34313A] bg-[#1F1E22] px-5 text-base font-bold text-[#F7F6F2] shadow-[0_8px_24px_rgba(0,0,0,0.3)] transition-colors hover:border-[#f3cf1f]/60 hover:bg-[#28262C] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-xl border border-[#f3cf1f]/50 bg-[#1F1E22] px-3 py-1.5 text-xs font-bold text-[#f3cf1f] transition-colors hover:bg-[#f3cf1f] hover:text-[#161517] cursor-pointer'
          }
        >
          <Smartphone size={variant === 'full' ? 20 : 15} className={variant === 'full' ? 'text-[#f3cf1f]' : ''} />
          <span>{t.installIOS}</span>
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#34313A] bg-[#1F1E22] p-6 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#F7F6F2]">
                  {t.iosModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label="Cerrar"
                  className="rounded-full p-1 text-[#C6C2CE] transition-colors hover:bg-[#28262C] hover:text-[#F7F6F2] cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#C6C2CE]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    1
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {t.iosStep1} <Share size={14} className="text-[#f3cf1f]" />
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    2
                  </span>
                  <span>{t.iosStep2}</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-5 w-full rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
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
