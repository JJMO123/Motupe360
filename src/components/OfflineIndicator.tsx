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
      className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-full border border-white/10 bg-[#111318] px-3.5 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-[#ef8606]" />
      <span>{uiText[lang].offlineBanner}</span>
    </div>
  );
};
