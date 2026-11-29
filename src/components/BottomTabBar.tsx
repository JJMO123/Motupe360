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
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#e4e7ec] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg shadow-[0_-4px_20px_rgba(17,19,24,0.06)] dark:border-[#242a36] dark:bg-[#11141c]/95 dark:shadow-[0_-4px_20px_rgba(0,0,0,0.45)]"
    >
      <div className="mx-auto flex h-[70px] max-w-3xl items-center justify-around px-2">
        {tabs.map((item) => {
          const isActive = activeTab === item.key;
          const isCenterExplore = item.key === 'explore';
          const isTealAccent = item.key === 'map' || item.key === 'businesses';

          const activeColorClass = isTealAccent
            ? 'text-[#0d9488] dark:text-[#2dd4bf]'
            : 'text-[#ef8606] dark:text-[#fb923c]';
          const indicatorBgClass = isTealAccent ? 'bg-[#0d9488]' : 'bg-[#ef8606]';

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors duration-150 cursor-pointer ${
                isActive
                  ? activeColorClass
                  : 'text-[#4b5563] hover:text-[#111318] dark:text-[#9ca3af] dark:hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className={`absolute top-0 h-[3px] w-8 rounded-full ${indicatorBgClass}`}
                />
              )}
              <span
                className={`flex items-center justify-center transition-transform duration-150 ${
                  isCenterExplore && !isActive
                    ? 'rounded-full bg-[#f3f4f6] p-1 text-[#111318] dark:bg-[#1c222e] dark:text-white'
                    : isCenterExplore && isActive
                      ? 'rounded-full bg-[#ef8606]/15 p-1 text-[#ef8606] dark:bg-[#ef8606]/25 dark:text-[#fb923c]'
                      : isActive
                        ? 'scale-105'
                        : 'scale-100'
                }`}
              >
                {item.icon}
              </span>
              <span className="truncate text-[11.5px] font-semibold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
