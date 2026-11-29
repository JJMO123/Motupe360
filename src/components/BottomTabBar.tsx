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
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#e6e7eb] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl shadow-[0_-8px_28px_rgba(17,19,24,0.06)]"
    >
      <div className="mx-auto flex h-[70px] max-w-3xl items-center justify-around px-2">
        {tabs.map((item) => {
          const isActive = activeTab === item.key;
          const isCenterExplore = item.key === 'explore';

          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelectTab(item.key)}
              className={`relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors duration-150 cursor-pointer ${
                isActive
                  ? 'text-[#111318]'
                  : 'text-[#6b7280] hover:text-[#111318]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[3px] w-7 rounded-full bg-[#ef8606]"
                />
              )}
              <span
                className={`flex items-center justify-center transition-transform duration-150 ${
                  isCenterExplore && !isActive
                    ? 'rounded-full bg-[#111318] p-1.5 text-white shadow-xs'
                    : isCenterExplore && isActive
                      ? 'rounded-full bg-[#ef8606] p-1.5 text-white shadow-[0_6px_16px_-4px_rgba(239,134,6,0.55)]'
                      : isActive
                        ? 'scale-105 text-[#ef8606]'
                        : 'scale-100'
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`truncate text-[11.5px] tracking-tight whitespace-nowrap ${
                  isActive ? 'font-bold text-[#111318]' : 'font-semibold'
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
