import React from 'react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { Language, uiText } from '../i18n/translations';

type OfflineIndicatorProps = {
  lang?: Language;
};

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang = 'es' }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full border border-[#E2DFE7] bg-white/95 px-3.5 py-1.5 text-xs font-medium text-[#161517] shadow-lg backdrop-blur-md dark:border-[#34313A] dark:bg-[#1F1E22]/90 dark:text-[#F7F6F2]"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-[#FF5412] dark:bg-[#f3cf1f]" />
      <span>{uiText[lang].offlineBanner}</span>
    </div>
  );
};
