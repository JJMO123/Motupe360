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
      className={`fixed left-1/2 z-50 w-[94%] max-w-md -translate-x-1/2 rounded-2xl border border-[#FDBA74]/40 bg-[#1C1917]/92 p-3.5 text-white shadow-2xl backdrop-blur-md ${
        isTabsView ? 'bottom-[80px]' : 'bottom-4'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F97316]/20 text-[#FDBA74]">
          <Sparkles size={18} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-display text-sm font-bold text-white">
            {t.pwaUpdateTitle}
          </p>
          <p className="mt-0.5 text-xs leading-snug text-white/75">
            {t.pwaUpdateDesc}
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void applyUpdate()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#EA580C] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#C2410C] disabled:opacity-60 cursor-pointer"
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
          className="shrink-0 rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};
