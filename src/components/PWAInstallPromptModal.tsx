import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Language, uiText } from '../i18n/translations';

const INSTALL_DISMISSED_KEY = 'motupe360_install_modal_dismissed';

type PWAInstallPromptModalProps = {
  lang: Language;
};

export const PWAInstallPromptModal: React.FC<PWAInstallPromptModalProps> = ({
  lang,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [isOpen, setIsOpen] = useState(false);
  const [showBrowserSteps, setShowBrowserSteps] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const t = uiText[lang];

  useEffect(() => {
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
  }, [isInstalled]);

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

  const installUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/` : '';

  const handleCopyInstallLink = async () => {
    if (!installUrl) return;
    try {
      await navigator.clipboard.writeText(installUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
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
          className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f1ea] text-[#5c5349] transition-colors hover:bg-[#e8e2d7] cursor-pointer"
        >
          <X size={17} />
        </button>

        <div className="flex items-center gap-3.5 pr-8">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#eae6df] bg-[#f8f7f4] p-1.5 shadow-2xs">
            <img
              src="/assets/logo-icon.png"
              alt="Motupe360"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#ef8606] uppercase">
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

        <p className="mt-3 text-sm leading-relaxed text-[#5c5349]">
          {t.installModalSubtitle}
        </p>

        {/* Direct install link box */}
        <div className="mt-4 rounded-2xl border border-[#eae6df] bg-[#f8f7f4] p-3">
          <p className="text-[11px] font-semibold text-[#7c7267]">
            {t.installModalLinkLabel}
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <a
              href={installUrl}
              onClick={(e) => {
                e.preventDefault();
                void handleInstallAction();
              }}
              className="min-w-0 flex-1 truncate text-xs font-semibold text-[#ef8606] underline decoration-[#ef8606]/40 underline-offset-2"
            >
              {installUrl}
            </a>
            <button
              type="button"
              onClick={() => void handleCopyInstallLink()}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#dfd9ce] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#1c1611] hover:bg-[#f1eee8] cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check size={12} className="text-emerald-600" />
                  <span className="text-emerald-700">{t.installModalLinkCopied}</span>
                </>
              ) : (
                <>
                  <Copy size={12} className="text-[#ef8606]" />
                  <span>{t.installModalCopyLink}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {(showBrowserSteps || isIOS) && (
          <div className="mt-4 rounded-2xl border border-[#ef8606]/25 bg-[#fffaf3] p-3.5">
            <p className="text-xs font-bold text-[#1c1611]">
              {isIOS ? t.iosModalTitle : t.installModalGuideTitle}
            </p>
            <ol className="mt-2 space-y-2 text-xs text-[#4a4138]">
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-[11px] font-bold text-[#ef8606]">
                  1
                </span>
                <span className="inline-flex flex-wrap items-center gap-1 leading-snug">
                  {isIOS ? t.iosStep1 : t.installModalAndroidStep1}
                  {isIOS && <Share size={13} className="text-[#ef8606]" />}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ef8606]/15 text-[11px] font-bold text-[#ef8606]">
                  2
                </span>
                <span className="leading-snug">
                  {isIOS ? t.iosStep2 : t.installModalAndroidStep2}
                </span>
              </li>
            </ol>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => void handleInstallAction()}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#ef8606] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#d97704] cursor-pointer"
          >
            {isIOS ? <Smartphone size={18} /> : <Download size={18} />}
            <span>{isIOS ? t.installIOS : t.installModalCTA}</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="flex min-h-[40px] w-full items-center justify-center rounded-xl text-xs font-semibold text-[#6e655b] transition-colors hover:bg-[#f4f1ea] hover:text-[#1c1611] cursor-pointer"
          >
            {t.installModalContinueWeb}
          </button>
        </div>
      </div>
    </div>
  );
};
