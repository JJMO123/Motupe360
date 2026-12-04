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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-prompt-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#34313A] bg-[#1F1E22] p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={handleClose}
          aria-label={t.closeLabel}
          className="absolute top-3.5 right-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#28262C] text-[#C6C2CE] transition-colors hover:bg-[#34313A] hover:text-[#F7F6F2] cursor-pointer"
        >
          <X size={19} />
        </button>

        <div className="flex items-center gap-3.5 pr-10">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#34313A] bg-white p-1.5 shadow-md">
            <img
              src="/assets/aistudio/1796369095407_0b722a82.jpg"
              alt="Perú en 360°"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wide text-[#f3cf1f] uppercase">
              {t.installModalBadge}
            </p>
            <h2
              id="pwa-install-prompt-title"
              className="font-display mt-0.5 text-xl font-bold text-[#F7F6F2]"
            >
              {t.installModalTitle}
            </h2>
          </div>
        </div>

        <p className="mt-3.5 text-[15px] leading-relaxed text-[#C6C2CE]">
          {t.installModalSubtitle}
        </p>

        {(showBrowserSteps || isIOS) && (
          <div className="mt-4 rounded-2xl border border-[#34313A] bg-[#161517] p-4">
            <p className="text-sm font-bold text-[#F7F6F2]">
              {isIOS ? t.iosModalTitle : t.installModalGuideTitle}
            </p>
            <ol className="mt-2.5 space-y-2.5 text-sm text-[#C6C2CE]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                  1
                </span>
                <span className="inline-flex flex-wrap items-center gap-1 leading-snug">
                  {isIOS ? t.iosStep1 : t.installModalAndroidStep1}
                  {isIOS && <Share size={15} className="text-[#f3cf1f]" />}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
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
            className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-5 text-base font-bold text-white shadow-[0_8px_20px_-6px_rgba(244,43,110,0.45)] transition-opacity hover:opacity-95 active:scale-[0.99] cursor-pointer"
          >
            {isIOS ? <Smartphone size={20} /> : <Download size={20} />}
            <span>{isIOS ? t.installIOS : t.installModalCTA}</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#34313A] bg-[#28262C] px-4 text-sm font-semibold text-[#C6C2CE] transition-colors hover:border-[#f3cf1f]/60 hover:text-[#F7F6F2] cursor-pointer"
          >
            {t.installModalContinueWeb}
          </button>
        </div>
      </div>
    </div>
  );
};
