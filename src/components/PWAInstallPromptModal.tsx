import { Download, Share, Smartphone, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language, uiText } from '../i18n/translations';

const INSTALL_DISMISSED_KEY = 'motupe360_install_modal_dismissed';

type PWAInstallPromptModalProps = {
  lang: Language;
  canShow?: boolean;
};

export const PWAInstallPromptModal: React.FC<PWAInstallPromptModalProps> = ({
  lang,
  canShow = true,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [isOpen, setIsOpen] = useState(false);
  const [showBrowserSteps, setShowBrowserSteps] = useState(false);
  const t = uiText[lang];

  useEffect(() => {
    if (!canShow) return;
    if (isInstalled) {
      setIsOpen(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(INSTALL_DISMISSED_KEY) === '1') {
        return;
      }
    } catch {
      // ignore storage errors
    }

    const timer = window.setTimeout(() => {
      setIsOpen(true);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [canShow, isInstalled]);

  const handleClose = () => {
    setIsOpen(false);
    try {
      window.sessionStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleInstallAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        handleClose();
      }
      return;
    }
    setShowBrowserSteps(true);
  };

  if (!isOpen || isInstalled) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1917]/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-prompt-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#E7E5E4] bg-white p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={handleClose}
          aria-label={t.closeLabel}
          className="absolute top-3.5 right-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#FAF9F6] text-[#57534E] transition-colors hover:bg-[#FFF7ED] hover:text-[#1C1917] cursor-pointer"
        >
          <X size={19} />
        </button>

        <div className="flex items-center gap-3.5 pr-10">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#E7E5E4] bg-white p-1.5 shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
            <img
              src="/assets/logo-icon.png"
              alt="Perú en 360°"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wide text-[#EA580C] uppercase">
              {t.installModalBadge}
            </p>
            <h2
              id="pwa-install-prompt-title"
              className="font-display mt-0.5 text-xl font-bold text-[#1C1917]"
            >
              {t.installModalTitle}
            </h2>
          </div>
        </div>

        <p className="mt-3.5 text-[15px] leading-relaxed text-[#57534E]">
          {t.installModalSubtitle}
        </p>

        {(showBrowserSteps || isIOS) && (
          <div className="mt-4 rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] p-4">
            <p className="text-sm font-bold text-[#1C1917]">
              {isIOS ? t.iosModalTitle : t.installModalGuideTitle}
            </p>
            <ol className="mt-2.5 space-y-2.5 text-sm text-[#57534E]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1C1917] text-xs font-bold text-[#F97316]">
                  1
                </span>
                <span className="inline-flex flex-wrap items-center gap-1 leading-snug">
                  {isIOS ? t.iosStep1 : t.installModalAndroidStep1}
                  {isIOS && <Share size={15} className="text-[#F97316]" />}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1C1917] text-xs font-bold text-[#F97316]">
                  2
                </span>
                <span className="leading-snug">
                  {isIOS ? t.iosStep2 : t.installModalAndroidStep2}
                </span>
              </li>
            </ol>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => void handleInstallAction()}
            className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#EA580C] px-5 text-base font-bold text-white shadow-[0_8px_20px_-6px_rgba(234,88,12,0.45)] transition-colors hover:bg-[#C2410C] active:scale-[0.99] cursor-pointer"
          >
            {isIOS ? <Smartphone size={20} /> : <Download size={20} />}
            <span>{isIOS ? t.installIOS : t.installModalCTA}</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#E7E5E4] bg-[#FAF9F6] px-4 text-sm font-semibold text-[#57534E] transition-colors hover:border-[#FDBA74] hover:bg-[#FFF7ED] hover:text-[#1C1917] cursor-pointer"
          >
            {t.installModalContinueWeb}
          </button>
        </div>
      </div>
    </div>
  );
};
