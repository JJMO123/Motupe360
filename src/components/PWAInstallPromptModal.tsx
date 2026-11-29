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
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#e4e7ec] bg-white p-5 shadow-2xl sm:p-6 dark:border-[#242a36] dark:bg-[#141820]">
        <button
          type="button"
          onClick={handleClose}
          aria-label={t.closeLabel}
          className="absolute top-3.5 right-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#f3f4f6] text-[#374151] transition-colors hover:bg-[#e5e7eb] dark:bg-[#1e2430] dark:text-[#cbd5e1] dark:hover:bg-[#283040] cursor-pointer"
        >
          <X size={19} />
        </button>

        <div className="flex items-center gap-3.5 pr-10">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#e4e7ec] bg-white p-1.5 shadow-2xs dark:border-[#2a3140]">
            <img
              src="/assets/logo-icon.png"
              alt="Motupe360"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-bold text-[#0d9488] dark:text-[#2dd4bf]">
              {t.installModalBadge}
            </p>
            <h2
              id="pwa-install-prompt-title"
              className="font-display mt-0.5 text-xl font-semibold text-[#111318] dark:text-white"
            >
              {t.installModalTitle}
            </h2>
          </div>
        </div>

        <p className="mt-3.5 text-[15px] leading-relaxed text-[#374151] dark:text-[#cbd5e1]">
          {t.installModalSubtitle}
        </p>

        {(showBrowserSteps || isIOS) && (
          <div className="mt-4 rounded-2xl border border-[#0d9488]/25 bg-[#f0fdfa] p-4 dark:border-[#2dd4bf]/25 dark:bg-[#0d9488]/10">
            <p className="text-sm font-bold text-[#111318] dark:text-white">
              {isIOS ? t.iosModalTitle : t.installModalGuideTitle}
            </p>
            <ol className="mt-2.5 space-y-2.5 text-sm text-[#374151] dark:text-[#cbd5e1]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0d9488]/15 text-xs font-bold text-[#0d9488] dark:text-[#2dd4bf]">
                  1
                </span>
                <span className="inline-flex flex-wrap items-center gap-1 leading-snug">
                  {isIOS ? t.iosStep1 : t.installModalAndroidStep1}
                  {isIOS && <Share size={15} className="text-[#ef8606]" />}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0d9488]/15 text-xs font-bold text-[#0d9488] dark:text-[#2dd4bf]">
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
            className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] px-4 text-sm font-semibold text-[#374151] transition-colors hover:bg-[#ebedf2] hover:text-[#111318] dark:border-[#242a36] dark:bg-[#1b202b] dark:text-[#cbd5e1] dark:hover:bg-[#242a38] dark:hover:text-white cursor-pointer"
          >
            {t.installModalContinueWeb}
          </button>
        </div>
      </div>
    </div>
  );
};
