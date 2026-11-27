import { useCallback, useEffect, useState } from 'react';
import { BottomTabBar, TabKey } from './components/BottomTabBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QRCodeModal } from './components/QRCodeModal';
import { getInitialLanguage, Language, saveLanguage, uiText } from './i18n/translations';
import { AboutMotupeScreen } from './screens/AboutMotupeScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { GalleryScreen } from './screens/GalleryScreen';
import { MapScreen } from './screens/MapScreen';
import { Photo360Screen } from './screens/Photo360Screen';
import { WelcomeScreen } from './screens/WelcomeScreen';

type AppRoute =
  | { screen: 'welcome' }
  | { screen: 'tabs'; tab: TabKey }
  | { screen: 'photo360'; placeId: string; returnTab: TabKey };

function parseHashRoute(): AppRoute {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('/place/')) {
    const placeId = decodeURIComponent(hash.slice('/place/'.length));
    if (placeId) {
      return { screen: 'photo360', placeId, returnTab: 'explore' };
    }
  }
  if (hash === '/map') {
    return { screen: 'tabs', tab: 'map' };
  }
  if (hash === '/about') {
    return { screen: 'tabs', tab: 'about' };
  }
  if (hash === '/gallery') {
    return { screen: 'tabs', tab: 'gallery' };
  }
  if (hash === '/explore') {
    return { screen: 'tabs', tab: 'explore' };
  }
  return { screen: 'welcome' };
}

export function App() {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());
  const [showAppQRModal, setShowAppQRModal] = useState(false);
  const [isTourActive, setIsTourActive] = useState(false);

  const t = uiText[lang];

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleChangeLang = useCallback((nextLang: Language) => {
    setLang(nextLang);
    saveLanguage(nextLang);
    document.documentElement.lang = nextLang;
  }, []);

  const navigateToTab = useCallback((tab: TabKey) => {
    setIsTourActive(false);
    window.location.hash = `/${tab}`;
    setRoute({ screen: 'tabs', tab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToPlace = useCallback((placeId: string, returnTab: TabKey) => {
    window.location.hash = `/place/${encodeURIComponent(placeId)}`;
    setRoute({ screen: 'photo360', placeId, returnTab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <>
      {route.screen === 'welcome' && (
        <WelcomeScreen
          onEnterGallery={() => navigateToTab('explore')}
          onOpenAbout={() => navigateToTab('about')}
          lang={lang}
          onChangeLang={handleChangeLang}
        />
      )}

      {route.screen === 'photo360' && (
        <Photo360Screen
          placeId={route.placeId}
          onBack={() => navigateToTab(route.returnTab)}
          onSelectPlace={(id) => navigateToPlace(id, route.returnTab)}
          lang={lang}
          onChangeLang={handleChangeLang}
          isTourActive={isTourActive}
          onSetTourActive={setIsTourActive}
        />
      )}

      {route.screen === 'tabs' && (
        <div className="min-h-screen bg-[#faf9f8]">
          <div className="sticky top-0 z-20 mx-auto flex max-w-2xl items-center justify-between bg-[#faf9f8]/95 px-4 pt-3 pb-2 backdrop-blur-xs">
            <div className="flex items-center gap-2">
              <img
                src="/assets/logo.png"
                alt="Motupe360"
                className="h-7 w-7 rounded-md object-contain"
              />
              <span className="text-base font-bold text-[#231a0f]">Motupe360</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-full border border-[#e5e5e5] bg-white p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => handleChangeLang('es')}
                  className={`rounded-full px-2 py-0.5 transition-colors cursor-pointer ${
                    lang === 'es' ? 'bg-[#ef8606] text-white' : 'text-[#666666]'
                  }`}
                >
                  ES
                </button>
                <button
                  type="button"
                  onClick={() => handleChangeLang('en')}
                  className={`rounded-full px-2 py-0.5 transition-colors cursor-pointer ${
                    lang === 'en' ? 'bg-[#ef8606] text-white' : 'text-[#666666]'
                  }`}
                >
                  EN
                </button>
              </div>

              <PWAInstallButton variant="compact" lang={lang} />
            </div>
          </div>

          {route.tab === 'explore' && (
            <ExploreScreen
              onSelectPlace={(place) => navigateToPlace(place.id, 'explore')}
              lang={lang}
            />
          )}
          {route.tab === 'map' && (
            <MapScreen
              onSelectPlace={(place) => navigateToPlace(place.id, 'map')}
              lang={lang}
            />
          )}
          {route.tab === 'about' && (
            <AboutMotupeScreen
              onExplore={() => navigateToTab('explore')}
              onOpenAppQR={() => setShowAppQRModal(true)}
              lang={lang}
            />
          )}
          {route.tab === 'gallery' && (
            <GalleryScreen
              onSelectPlaceId={(id) => navigateToPlace(id, 'gallery')}
              lang={lang}
            />
          )}
          <BottomTabBar
            activeTab={route.tab}
            onSelectTab={navigateToTab}
            lang={lang}
          />
        </div>
      )}

      <QRCodeModal
        isOpen={showAppQRModal}
        onClose={() => setShowAppQRModal(false)}
        url={`${window.location.origin}/`}
        label={t.qrAppLabel}
        lang={lang}
      />

      <OfflineIndicator lang={lang} />
    </>
  );
}

export default App;
