import { Bookmark, Compass, Info, Map as MapIcon } from 'lucide-react';
import React from 'react';
import { Language, uiText } from '../i18n/translations';

export type TabKey = 'explore' | 'map' | 'about' | 'gallery';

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

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed bottom-0 left-0 right-0 z-30 flex h-[70px] items-center justify-around bg-white pb-1.5 pt-1 shadow-[0_-2px_10px_rgba(0,0,0,0.06)]"
    >
      <button
        type="button"
        onClick={() => onSelectTab('explore')}
        className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
          activeTab === 'explore' ? 'text-[#ef8606]' : 'text-[#9e9e9e]'
        }`}
      >
        <Compass
          size={23}
          className={`transition-transform duration-150 ${
            activeTab === 'explore' ? 'scale-115' : 'scale-100'
          }`}
        />
        <span className="text-[11px] font-semibold">{t.tabExplore}</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('map')}
        className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
          activeTab === 'map' ? 'text-[#ef8606]' : 'text-[#9e9e9e]'
        }`}
      >
        <MapIcon
          size={23}
          className={`transition-transform duration-150 ${
            activeTab === 'map' ? 'scale-115' : 'scale-100'
          }`}
        />
        <span className="text-[11px] font-semibold">{t.tabMap}</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('about')}
        className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
          activeTab === 'about' ? 'text-[#ef8606]' : 'text-[#9e9e9e]'
        }`}
      >
        <Info
          size={23}
          className={`transition-transform duration-150 ${
            activeTab === 'about' ? 'scale-115' : 'scale-100'
          }`}
        />
        <span className="text-[11px] font-semibold">{t.tabAbout}</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab('gallery')}
        className={`flex flex-1 flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
          activeTab === 'gallery' ? 'text-[#ef8606]' : 'text-[#9e9e9e]'
        }`}
      >
        <Bookmark
          size={23}
          className={`transition-transform duration-150 ${
            activeTab === 'gallery' ? 'scale-115' : 'scale-100'
          }`}
        />
        <span className="text-[11px] font-semibold">{t.tabSaved}</span>
      </button>
    </nav>
  );
};
