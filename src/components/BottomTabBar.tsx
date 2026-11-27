import { Building2, Camera, Compass, Map as MapIcon, Store } from 'lucide-react';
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
    { key: 'about', label: t.tabAbout, icon: <Building2 size={20} strokeWidth={2} /> },
    { key: 'map', label: t.tabMap, icon: <MapIcon size={20} strokeWidth={2} /> },
    { key: 'explore', label: t.tabExplore, icon: <Compass size={22} strokeWidth={2.1} /> },
    { key: 'businesses', label: t.tabBusinesses, icon: <Store size={20} strokeWidth={2} /> },
    { key: 'community', label: t.tabCommunity, icon: <Camera size={20} strokeWidth={2} /> },
  ];

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#eae6df] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg shadow-[0_-4px_20px_rgba(28,22,17,0.06)]"
    >
      <div className="mx-auto flex h-[66px] max-w-3xl items-center justify-around px-2">
        {tabs.map((item) => {
          const isActive = activeTab === item.key;
          const isCenterExplore = item.key === 'explore';
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`relative flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'text-[#ef8606]'
                  : 'text-[#7c7267] hover:text-[#1c1611]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2.5px] w-7 rounded-full bg-[#ef8606]"
                />
              )}
              <span
                className={`flex items-center justify-center transition-transform duration-150 ${
                  isCenterExplore && !isActive
                    ? 'rounded-full bg-[#f8f7f4] p-1 text-[#1c1611]'
                    : isCenterExplore && isActive
                      ? 'rounded-full bg-[#ef8606]/12 p-1 text-[#ef8606]'
                      : isActive
                        ? 'scale-105'
                        : 'scale-100'
                }`}
              >
                {item.icon}
              </span>
              <span className="truncate text-[10.5px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
