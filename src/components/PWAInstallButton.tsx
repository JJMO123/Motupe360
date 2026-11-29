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
            ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#E7E5E4] bg-white px-5 text-base font-bold text-[#1C1917] shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] cursor-pointer'
            : 'flex items-center gap-1.5 rounded-xl bg-[#EA580C] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#C2410C] cursor-pointer'
        }
      >
        <Download size={variant === 'full' ? 20 : 15} className={variant === 'full' ? 'text-[#F97316]' : ''} />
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
              ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#E7E5E4] bg-white px-5 text-base font-bold text-[#1C1917] shadow-[0_8px_24px_rgba(28,25,23,0.06)] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-3 py-1.5 text-xs font-bold text-[#EA580C] transition-colors hover:bg-[#FFEDD5] cursor-pointer'
          }
        >
          <Smartphone size={variant === 'full' ? 20 : 15} className={variant === 'full' ? 'text-[#F97316]' : ''} />
          <span>{t.installIOS}</span>
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/55 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#E7E5E4] bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#1C1917]">
                  {t.iosModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label="Cerrar"
                  className="rounded-full p-1 text-[#57534E] transition-colors hover:bg-[#F5F5F4] hover:text-[#1C1917] cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#57534E]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1C1917] text-xs font-bold text-[#F97316]">
                    1
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {t.iosStep1} <Share size={14} className="text-[#F97316]" />
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1C1917] text-xs font-bold text-[#F97316]">
                    2
                  </span>
                  <span>{t.iosStep2}</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-5 w-full rounded-xl bg-[#EA580C] py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#C2410C] cursor-pointer"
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
