import { Download, FileDown, Share, Smartphone, X } from 'lucide-react';
import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language, uiText } from '../i18n/translations';
import {
  isAndroidDevice,
  isRunningInsideTWA,
  isValidHttpsApkUrl,
  useAndroidApkConfig,
} from '../utils/androidApk';

type PWAInstallButtonProps = {
  variant?: 'full' | 'compact';
  lang?: Language;
};

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  lang = 'es',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { config: apkConfig } = useAndroidApkConfig();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const t = uiText[lang];

  const isAndroid = isAndroidDevice();
  const inTWA = isRunningInsideTWA();
  const hasApk = isValidHttpsApkUrl(apkConfig.apkUrl);

  if (isInstalled || inTWA) {
    return null;
  }

  if (isInstallable) {
    return (
      <div className={variant === 'full' ? 'flex w-full flex-col gap-2' : 'flex items-center gap-1.5'}>
        <button
          type="button"
          onClick={() => void install()}
          className={
            variant === 'full'
              ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#E2DFE7] bg-white px-5 text-base font-bold text-[#161517] shadow-[0_6px_20px_rgba(22,21,23,0.08)] transition-colors hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_8px_24px_rgba(0,0,0,0.3)] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95 cursor-pointer'
          }
        >
          <Download
            size={variant === 'full' ? 20 : 15}
            className={variant === 'full' ? 'text-[#FF5412] dark:text-[#f3cf1f]' : ''}
          />
          <span>{t.installApp}</span>
        </button>

        {variant === 'full' && isAndroid && hasApk && (
          <a
            href={apkConfig.apkUrl}
            download
            rel="noopener noreferrer"
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border border-[#E5BD0F] bg-[#FFF7DF] px-5 text-sm font-bold text-[#161517] transition-colors hover:bg-[#f3cf1f] dark:border-[#f3cf1f]/45 dark:bg-[#28262C] dark:text-[#f3cf1f] dark:hover:bg-[#34313A]"
          >
            <FileDown size={18} />
            <span>
              {t.downloadApkBtn} · v{apkConfig.versionName}
            </span>
          </a>
        )}
      </div>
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
              ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#E2DFE7] bg-white px-5 text-base font-bold text-[#161517] shadow-[0_6px_20px_rgba(22,21,23,0.08)] transition-colors hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_8px_24px_rgba(0,0,0,0.3)] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-xl border border-[#161517] bg-[#161517] px-3 py-1.5 text-xs font-bold text-[#f3cf1f] transition-colors hover:bg-[#f3cf1f] hover:text-[#161517] dark:border-[#f3cf1f]/50 dark:bg-[#1F1E22] cursor-pointer'
          }
        >
          <Smartphone
            size={variant === 'full' ? 20 : 15}
            className={variant === 'full' ? 'text-[#FF5412] dark:text-[#f3cf1f]' : ''}
          />
          <span>{t.installIOS}</span>
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/65 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#E2DFE7] bg-white p-6 shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.iosModalTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label={t.closeLabel}
                  className="rounded-full p-1 text-[#4A4752] transition-colors hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2] cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#4A4752] dark:text-[#C6C2CE]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    1
                  </span>
                  <span>{t.iosStep1Safari}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    2
                  </span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    {t.iosStep2Share} <Share size={14} className="text-[#FF5412] dark:text-[#f3cf1f]" />
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    3
                  </span>
                  <span>{t.iosStep3Home}</span>
                </li>
              </ol>
              <p className="mt-3.5 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs leading-relaxed text-[#4A4752] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#C6C2CE]">
                {t.iosUpdatesNote}
              </p>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
              >
                {t.gotIt}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (isAndroid && hasApk) {
    return (
      <a
        href={apkConfig.apkUrl}
        download
        rel="noopener noreferrer"
        className={
          variant === 'full'
            ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#E5BD0F] bg-[#FFF7DF] px-5 text-base font-bold text-[#161517] shadow-[0_6px_20px_rgba(22,21,23,0.08)] transition-colors hover:bg-[#f3cf1f] dark:border-[#f3cf1f]/50 dark:bg-[#28262C] dark:text-[#f3cf1f] dark:hover:bg-[#34313A]'
            : 'flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-opacity hover:opacity-95'
        }
      >
        <FileDown size={variant === 'full' ? 20 : 15} />
        <span>{variant === 'full' ? `${t.downloadApkBtn} · v${apkConfig.versionName}` : 'APK'}</span>
      </a>
    );
  }

  if (isAndroid) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuideModal(true)}
          className={
            variant === 'full'
              ? 'flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl border border-[#E2DFE7] bg-white px-5 text-base font-bold text-[#161517] shadow-[0_6px_20px_rgba(22,21,23,0.08)] transition-colors hover:border-[#FF5412]/50 hover:bg-[#EFECE6] dark:border-[#34313A] dark:bg-[#1F1E22] dark:text-[#F7F6F2] dark:shadow-[0_8px_24px_rgba(0,0,0,0.3)] dark:hover:border-[#f3cf1f]/60 dark:hover:bg-[#28262C] cursor-pointer'
              : 'flex items-center gap-1.5 rounded-xl border border-[#E2DFE7] bg-[#EFECE6] px-3 py-1.5 text-xs font-bold text-[#161517] transition-colors hover:border-[#FF5412]/50 dark:border-[#34313A] dark:bg-[#28262C] dark:text-[#F7F6F2] cursor-pointer'
          }
        >
          <Smartphone
            size={variant === 'full' ? 20 : 15}
            className="text-[#FF5412] dark:text-[#f3cf1f]"
          />
          <span>{t.installApp}</span>
        </button>

        {showGuideModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#161517]/65 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-2xl border border-[#E2DFE7] bg-white p-6 shadow-2xl dark:border-[#34313A] dark:bg-[#1F1E22]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#161517] dark:text-[#F7F6F2]">
                  {t.installModalGuideTitle}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  aria-label={t.closeLabel}
                  className="rounded-full p-1 text-[#4A4752] transition-colors hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#C6C2CE] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2] cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-[#4A4752] dark:text-[#C6C2CE]">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    1
                  </span>
                  <span>{t.installModalAndroidStep1}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f3cf1f] text-xs font-bold text-[#161517]">
                    2
                  </span>
                  <span>{t.installModalAndroidStep2}</span>
                </li>
              </ol>
              <p className="mt-3.5 rounded-xl border border-[#E2DFE7] bg-[#F7F6F2] px-3 py-2 text-xs leading-relaxed text-[#4A4752] dark:border-[#34313A] dark:bg-[#161517] dark:text-[#C6C2CE]">
                {t.androidApkHint}
              </p>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#FF5412] to-[#F42B6E] py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-95 cursor-pointer"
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
