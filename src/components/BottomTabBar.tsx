import { Camera, Compass, Info, Map as MapIcon, Store } from 'lucide-react';
import React from 'react';
import { Language, uiText } from '../i18n/translations';

export type TabKey =
  | 'explore'
  | 'map'
  | 'community'
  | 'businesses'
  | 'about'
  | 'gallery';

type BottomTabBarProps = {
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  lang: Language;
};

export const BottomTabBar: React.FC<BottomTabBarProps> = ({
  activeTab,
  onSelectTab,
  lang,
}) => {
  const t = uiText[lang];

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'about', label: t.tabAbout, icon: <Info size={21} /> },
    { key: 'map', label: t.tabMap, icon: <MapIcon size={21} /> },
    { key: 'explore', label: t.tabExplore, icon: <Compass size={21} /> },
    { key: 'businesses', label: t.tabBusinesses, icon: <Store size={21} /> },
    { key: 'community', label: t.tabCommunity, icon: <Camera size={21} /> },
  ];

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 left-0 right-0 z-30 flex h-[68px] items-center justify-around border-t border-[#ece8e1] bg-white/95 pb-1 pt-1 backdrop-blur-md shadow-[0_-2px_10px_rgba(0,0,0,0.05)]"
    >
      {tabs.map((item) => {
        const isActive = activeTab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelectTab(item.key)}
            className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 px-1 transition-colors cursor-pointer ${
              isActive ? 'text-[#ef8606]' : 'text-[#8c8c8c] hover:text-[#231a0f]'
            }`}
          >
            <span
              className={`transition-transform duration-150 ${
                isActive ? 'scale-110' : 'scale-100'
              }`}
            >
              {item.icon}
            </span>
            <span className="truncate text-[10px] font-bold tracking-tight whitespace-nowrap">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
};
