import { useCallback, useEffect, useState } from 'react';
import { BottomTabBar, TabKey } from './components/BottomTabBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ExploreScreen } from './screens/ExploreScreen';
import { GalleryScreen } from './screens/GalleryScreen';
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

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateToTab = useCallback((tab: TabKey) => {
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
        <WelcomeScreen onEnterGallery={() => navigateToTab('explore')} />
      )}

      {route.screen === 'photo360' && (
        <Photo360Screen
          placeId={route.placeId}
          onBack={() => navigateToTab(route.returnTab)}
        />
      )}

      {route.screen === 'tabs' && (
        <div className="min-h-screen bg-[#faf9f8]">
          <div className="sticky top-0 z-20 flex items-center justify-between bg-[#faf9f8]/95 px-4 pt-3 pb-2 backdrop-blur-xs mx-auto max-w-2xl">
            <div className="flex items-center gap-2">
              <img
                src="/assets/logo.png"
                alt="Motupe360"
                className="h-7 w-7 rounded-md object-contain"
              />
              <span className="text-base font-bold text-[#231a0f]">Motupe360</span>
            </div>
            <PWAInstallButton variant="compact" />
          </div>

          {route.tab === 'explore' ? (
            <ExploreScreen onSelectPlace={(place) => navigateToPlace(place.id, 'explore')} />
          ) : (
            <GalleryScreen onSelectPlaceId={(id) => navigateToPlace(id, 'gallery')} />
          )}
          <BottomTabBar activeTab={route.tab} onSelectTab={navigateToTab} />
        </div>
      )}

      <OfflineIndicator />
    </>
  );
}

export default App;
