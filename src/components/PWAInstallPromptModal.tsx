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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-prompt-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#eae6df] bg-white p-5 shadow-2xl sm:p-6">
        <button
          type="button"
          onClick={handleClose}
          aria-label={t.closeLabel}
          className="absolute top-3.5 right-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#f4f1ea] text-[#3f372f] transition-colors hover:bg-[#e8e2d7] cursor-pointer"
        >
          <X size={19} />
        </button>

        <div className="flex items-center gap-3.5 pr-10">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#eae6df] bg-[#f8f7f4] p-1.5 shadow-2xs">
            <img
              src="/assets/logo-icon.png"
              alt="Motupe360"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#d97704]">
              {t.installModalBadge}
            </p>
            <h2
              id="pwa-install-prompt-title"
              className="font-display mt-0.5 text-xl font-semibold text-[#1c1611]"
            >
              {t.installModalTitle}
            </h2>
          </div>
        </div>

        <p className="mt-3.5 text-[15px] leading-relaxed text-[#3f372f]">
          {t.installModalSubtitle}
        </p>

        {(showBrowserSteps || isIOS) && (
          <div className="mt-4 rounded-2xl border border-[#ef8606]/30 bg-[#fffaf3] p-4">
            <p className="text-sm font-bold text-[#1c1611]">
              {isIOS ? t.iosModalTitle : t.installModalGuideTitle}
            </p>
            <ol className="mt-2.5 space-y-2.5 text-sm text-[#3f372f]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-xs font-bold text-[#d97704]">
                  1
                </span>
                <span className="inline-flex flex-wrap items-center gap-1 leading-snug">
                  {isIOS ? t.iosStep1 : t.installModalAndroidStep1}
                  {isIOS && <Share size={15} className="text-[#ef8606]" />}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-xs font-bold text-[#d97704]">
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
            className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#ef8606] px-5 text-base font-bold text-white transition-colors hover:bg-[#d97704] active:scale-[0.99] cursor-pointer"
          >
            {isIOS ? <Smartphone size={20} /> : <Download size={20} />}
            <span>{isIOS ? t.installIOS : t.installModalCTA}</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#e5e0d8] bg-[#f8f7f4] px-4 text-sm font-semibold text-[#3f372f] transition-colors hover:bg-[#efeae1] hover:text-[#1c1611] cursor-pointer"
          >
            {t.installModalContinueWeb}
          </button>
        </div>
      </div>
    </div>
  );
};
