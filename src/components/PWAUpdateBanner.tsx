import { ChevronDown, RefreshCw, Sparkles, X } from 'lucide-react';
import React, { useState } from 'react';
import { Language, uiText } from '../i18n/translations';
import { usePWAUpdate } from '../utils/pwaUpdates';

type PWAUpdateBannerProps = {
  lang: Language;
  isTabsView?: boolean;
};

export const PWAUpdateBanner: React.FC<PWAUpdateBannerProps> = ({ lang }) => {
  const {
    needRefresh,
    dismissed,
    checkStatus,
    remoteVersion,
    releaseNotes,
    appVersion,
    applyUpdate,
    dismissUpdatePrompt,
  } = usePWAUpdate();
  const [expanded, setExpanded] = useState(false);
  const t = uiText[lang];

  if (!needRefresh || dismissed) return null;

  const isUpdating = checkStatus === 'updating';
  const versionLabel = remoteVersion || appVersion;
  const notesText =
    (lang === 'en' ? releaseNotes?.en || releaseNotes?.es : releaseNotes?.es || releaseNotes?.en) ||
    t.pwaIslandDefaultNotes;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-[max(0.5rem,env(safe-area-inset-top))] left-1/2 z-[60] flex w-full max-w-[calc(100%-1.5rem)] -translate-x-1/2 justify-center"
    >
      <div
        className={`pointer-events-auto border border-[#34313A] bg-[#161517]/95 text-[#F7F6F2] shadow-[0_14px_38px_rgba(0,0,0,0.48)] backdrop-blur-xl transition-all duration-300 ${
          expanded ? 'w-full max-w-sm rounded-[28px] p-3.5' : 'w-auto max-w-sm rounded-full py-1.5 pl-3 pr-2'
        }`}
      >
        {/* Compact Dynamic Island Pill Row */}
        <div className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
          >
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#f3cf1f] opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#f3cf1f]" />
            </span>

            <Sparkles size={14} className="shrink-0 text-[#f3cf1f]" />

            <span className="truncate text-xs font-bold tracking-tight text-white">
              {t.pwaIslandUpdateBadge}
            </span>

            <span className="shrink-0 rounded-full border border-[#f3cf1f]/40 bg-[#f3cf1f]/15 px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#f3cf1f]">
              v{versionLabel}
            </span>

            <ChevronDown
              size={13}
              className={`shrink-0 text-[#C6C2CE] transition-transform duration-200 ${
                expanded ? 'rotate-180 text-[#f3cf1f]' : ''
              }`}
            />
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            {!expanded && (
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => void applyUpdate()}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-3 text-[11px] font-bold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw size={11} className={isUpdating ? 'animate-spin' : ''} />
                <span>{isUpdating ? t.pwaUpdateUpdating : t.pwaUpdateNow}</span>
              </button>
            )}

            <button
              type="button"
              onClick={dismissUpdatePrompt}
              aria-label={t.closeLabel}
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#948F9E] transition-colors hover:bg-[#28262C] hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Expanded Dynamic Island Drawer */}
        {expanded && (
          <div className="mt-3 border-t border-[#2A2830] pt-3">
            <p className="text-[11px] font-bold tracking-wider text-[#f3cf1f] uppercase">
              Perú en 360° · {t.pwaIslandVersionPrefix} v{versionLabel}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#C6C2CE]">
              {notesText}
            </p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                disabled={isUpdating}
                onClick={() => void applyUpdate()}
                className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E] px-4 text-xs font-bold text-white shadow-[0_6px_18px_rgba(244,43,110,0.35)] transition-opacity hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw size={13} className={isUpdating ? 'animate-spin' : ''} />
                <span>{isUpdating ? t.pwaUpdateUpdating : t.pwaUpdateNow}</span>
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="min-h-[38px] rounded-full border border-[#34313A] bg-[#1F1E22] px-3.5 text-xs font-semibold text-[#C6C2CE] hover:bg-[#28262C] hover:text-white cursor-pointer"
              >
                {t.closeLabel}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
