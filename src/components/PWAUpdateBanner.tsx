import { RefreshCw, Sparkles, X } from 'lucide-react';
import React from 'react';
import { Language, uiText } from '../i18n/translations';
import { usePWAUpdate } from '../utils/pwaUpdates';

type PWAUpdateBannerProps = {
  lang: Language;
  isTabsView: boolean;
};

export const PWAUpdateBanner: React.FC<PWAUpdateBannerProps> = ({
  lang,
  isTabsView,
}) => {
  const { needRefresh, dismissed, checkStatus, applyUpdate, dismissUpdatePrompt } =
    usePWAUpdate();
  const t = uiText[lang];

  if (!needRefresh || dismissed) return null;

  const isUpdating = checkStatus === 'updating';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed left-1/2 z-50 w-[94%] max-w-md -translate-x-1/2 rounded-2xl border border-[#E2DFE7] bg-white/95 p-3.5 text-[#161517] shadow-2xl backdrop-blur-md dark:border-[#34313A] dark:bg-[#1F1E22]/95 dark:text-[#F7F6F2] ${
        isTabsView ? 'bottom-[80px]' : 'bottom-4'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF7DF] text-[#9E7B00] dark:bg-[#f3cf1f]/20 dark:text-[#f3cf1f]">
          <Sparkles size={18} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-bold text-[#161517] dark:text-[#F7F6F2]">
            {t.pwaUpdateTitle}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-[#4A4752] dark:text-[#C6C2CE]">
            {t.pwaUpdateDesc}
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void applyUpdate()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3.5 text-xs font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw size={13} className={isUpdating ? 'animate-spin' : ''} />
              <span>{isUpdating ? t.pwaUpdateUpdating : t.pwaUpdateNow}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={dismissUpdatePrompt}
          aria-label={t.closeLabel}
          className="shrink-0 rounded-full p-1 text-[#6F6A7A] hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#948F9E] dark:hover:bg-[#28262C] dark:hover:text-[#F7F6F2] cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};
