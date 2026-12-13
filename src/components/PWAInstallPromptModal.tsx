import { Download, FileDown, Share, Smartphone, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language, uiText } from '../i18n/translations';
import {
  isAndroidDevice,
  isRunningInsideTWA,
  isValidHttpsApkUrl,
  useAndroidApkConfig,
} from '../utils/androidApk';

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
  const { config: apkConfig } = useAndroidApkConfig();
  const [isOpen, setIsOpen] = useState(false);
  const [showBrowserSteps, setShowBrowserSteps] = useState(false);
  const t = uiText[lang];

  const isAndroid = isAndroidDevice();
  const inTWA = isRunningInsideTWA();
  const hasApk = isValidHttpsApkUrl(apkConfig.apkUrl);

  useEffect(() => {
    if (!canShow) return;
    if (isInstalled || inTWA) {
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
  }, [canShow, isInstalled, inTWA]);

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

  if (!isOpen || isInstalled || inTWA) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#161517]/65 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-prompt-title"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#E2DFE7] bg-white p-5 shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22] sm:p-6">
        <button
          type="button"
          onClick={handleClose}
          aria-label={t.closeLabel}
          className="absolute top-3.5 right-3.5 flex h-10 w-10 items-center justify-center rounded-full bg-[#EFECE6] text-[#4A4752] transition-colors hover:bg-[#E2DFE7] hover:text-[#161517] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:bg-[#34313A] dark:hover:text-[#F7F6F2] cursor-pointer"
        >
          <X size={19} />
        </button>

        <div className="flex items-center gap-3.5 pr-10">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E2DFE7] bg-white p-1.5 shadow-md dark:border-[#34313A]">
            <img
              src="/assets/aistudio/1796369095407_0b722a82.jpg"
              alt="Perú en 360°"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wide text-[#D92D4C] dark:text-[#f3cf1f] uppercase">
              {t.installModalBadge}
            </p>
            <h2
              id="pwa-install-prompt-title"
              className="font-display mt-0.5 text-xl font-bold text-[#161517] dark:text-[#F7F6F2]"
            >
              {t.installModalTitle}
            </h2>
          </div>
        </div>

        <p className="mt-3.5 text-[15px] leading-relaxed text-[#4A4752] dark:text-[#C6C2CE]">
          {t.installModalSubtitle}
        </p>

        {isAndroid && (
          <p className="mt-2 text-xs font-semibold text-[#9E7B00] dark:text-[#f3cf1f]">
            {lang === 'en' ? apkConfig.notesEn : apkConfig.notesEs}
          </p>
        )}

        {(showBrowserSteps || isIOS) && (
          <div className="mt-4 rounded-2xl border border-[#E2DFE7] bg-[#F7F6F2] p-4 dark:border-[#34313A] dark:bg-[#161517]">
            <p className="text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
              {isIOS ? t.iosModalTitle : t.installModalGuideTitle}
            </p>
            {isIOS ? (
              <>
                <ol className="mt-2.5 space-y-2.5 text-sm text-[#4A4752] dark:text-[#C6C2CE]">
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                      1
                    </span>
                    <span className="leading-snug">{t.iosStep1Safari}</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                      2
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1 leading-snug">
                      {t.iosStep2Share}{' '}
                      <Share size={15} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                      3
                    </span>
                    <span className="leading-snug">{t.iosStep3Home}</span>
                  </li>
                </ol>
                <p className="mt-3 border-t border-[#E2DFE7] pt-2.5 text-xs leading-relaxed text-[#4A4752] dark:border-[#34313A] dark:text-[#C6C2CE]">
                  {t.iosUpdatesNote}
                </p>
              </>
            ) : (
              <ol className="mt-2.5 space-y-2.5 text-sm text-[#4A4752] dark:text-[#C6C2CE]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    1
                  </span>
                  <span className="leading-snug">{t.installModalAndroidStep1}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    2
                  </span>
                  <span className="leading-snug">{t.installModalAndroidStep2}</span>
                </li>
              </ol>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          {isAndroid && hasApk && (
            <a
              href={apkConfig.apkUrl}
              download
              rel="noopener noreferrer"
              onClick={handleClose}
              className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#E5BD0F] bg-[#f3cf1f] px-5 text-base font-bold text-[#161517] shadow-sm transition-colors hover:bg-[#DFBC12]"
            >
              <FileDown size={20} />
              <span>
                {t.downloadApkBtn} · v{apkConfig.versionName}
              </span>
            </a>
          )}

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
            className="flex min-h-[46px] w-full items-center justify-center rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-4 text-sm font-semibold text-[#4A4752] transition-colors hover:border-[#FF5412]/50 hover:text-[#161517] dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#C6C2CE] dark:hover:border-[#f3cf1f]/60 dark:hover:text-[#F7F6F2] cursor-pointer"
          >
            {t.installModalContinueWeb}
          </button>
        </div>
      </div>
    </div>
  );
};
