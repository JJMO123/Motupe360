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
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full border border-white/15 bg-[#1C1917]/85 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-[#F97316]" />
      <span>{uiText[lang].offlineBanner}</span>
    </div>
  );
};
