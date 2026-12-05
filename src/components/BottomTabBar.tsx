import { Building2, Camera, Compass, Map as MapIcon, Store } from 'lucide-react';
import React from 'react';
import { Language, uiText } from '../i18n/translations';
import type { TabKey } from '../types/app';

export type { TabKey };

type BottomTabBarProps = {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  lang: Language;
  cityLabel?: string;
  activeCityId?: string;
};

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  activeTab,
  onSelectTab,
  lang,
  cityLabel,
  activeCityId = 'motupe',
}) => {
  const t = uiText[lang];

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    {
      key: 'about',
      label: cityLabel || t.tabAbout,
      icon: <Building2 size={20} strokeWidth={2} />,
    },
    { key: 'map', label: t.tabMap, icon: <MapIcon size={20} strokeWidth={2} /> },
    { key: 'explore', label: t.tabExplore, icon: <Compass size={20} strokeWidth={2} /> },
    ...(activeCityId === 'motupe'
      ? [{ key: 'businesses' as const, label: t.tabBusinesses, icon: <Store size={20} strokeWidth={2} /> }]
      : []),
    { key: 'community', label: t.tabCommunity, icon: <Camera size={20} strokeWidth={2} /> },
  ];

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#E2DFE7] bg-white/95 dark:border-[#2A2830] dark:bg-[#161517]/95 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[max(env(safe-area-inset-bottom),4px)] backdrop-blur-md shadow-[0_-6px_20px_rgba(22,21,23,0.06)] dark:shadow-[0_-8px_24px_rgba(0,0,0,0.45)]"
    >
      <div className="mx-auto flex h-[66px] max-w-3xl items-center justify-around gap-0.5 px-3 sm:gap-1 sm:px-6">
        {tabs.map((item) => {
          const isActive = activeTab === item.key;

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`relative flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 sm:px-1.5 transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'text-[#161517] dark:text-[#F7F6F2]'
                  : 'text-[#6F6A7A] hover:bg-[#EFECE6] hover:text-[#161517] dark:text-[#948F9E] dark:hover:bg-[#1F1E22] dark:hover:text-[#F7F6F2]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[3px] w-7 rounded-full bg-gradient-to-r from-[#FF5412] to-[#F42B6E]"
                />
              )}
              <span
                className={`flex items-center justify-center transition-transform duration-150 ${
                  isActive
                    ? 'scale-105 text-[#FF4633] dark:text-[#f3cf1f]'
                    : 'scale-100 text-[#6F6A7A] dark:text-[#948F9E]'
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`max-w-full truncate text-[10.5px] leading-tight tracking-tight whitespace-nowrap sm:text-[11.5px] ${
                  isActive
                    ? 'font-bold text-[#FF4633] dark:text-[#f3cf1f]'
                    : 'font-semibold'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
