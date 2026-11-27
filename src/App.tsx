import { useCallback, useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { BottomTabBar, TabKey } from './components/BottomTabBar';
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

  if (route.screen === 'welcome') {
    return (
      <>
        <WelcomeScreen onEnterGallery={() => navigateToTab('explore')} />
        <Analytics />
      </>
    );
  }

  if (route.screen === 'photo360') {
    return (
      <>
        <Photo360Screen
          placeId={route.placeId}
          onBack={() => navigateToTab(route.returnTab)}
        />
        <Analytics />
      </>
    );
  }

  return (
    <>
      <div className="min-h-screen bg-[#faf9f8]">
        {route.tab === 'explore' ? (
          <ExploreScreen onSelectPlace={(place) => navigateToPlace(place.id, 'explore')} />
        ) : (
          <GalleryScreen onSelectPlaceId={(id) => navigateToPlace(id, 'gallery')} />
        )}
        <BottomTabBar activeTab={route.tab} onSelectTab={navigateToTab} />
      </div>
      <Analytics />
    </>
  );
}

export default App;
