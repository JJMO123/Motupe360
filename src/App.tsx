import { Analytics } from '@vercel/analytics/react';
import { BarChart3, Bookmark, LogIn, LogOut, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AnalyticsModal } from './components/AnalyticsModal';
import { BottomTabBar, TabKey } from './components/BottomTabBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { QRCodeModal } from './components/QRCodeModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { getInitialLanguage, Language, saveLanguage, uiText } from './i18n/translations';
import { AboutMotupeScreen } from './screens/AboutMotupeScreen';
import { BusinessesScreen } from './screens/BusinessesScreen';
import { CommunityScreen } from './screens/CommunityScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { GalleryScreen } from './screens/GalleryScreen';
import { MapScreen } from './screens/MapScreen';
import { Photo360Screen } from './screens/Photo360Screen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { trackVisit, VisitScreen } from './utils/analytics';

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
  if (hash === '/community') {
    return { screen: 'tabs', tab: 'community' };
  }
  if (hash === '/businesses') {
    return { screen: 'tabs', tab: 'businesses' };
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

function AppContent({
  lang,
  onChangeLang,
}: {
  lang: Language;
  onChangeLang: (nextLang: Language) => void;
}) {
  const [route, setRoute] = useState<AppRoute>(() => parseHashRoute());
  const [showAppQRModal, setShowAppQRModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);
  const [isTourActive, setIsTourActive] = useState(false);

  const {
    user,
    authReady,
    isAdmin,
    isSigningIn,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();
  const t = uiText[lang];

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let screen: VisitScreen = 'welcome';
    let placeId = '';
    if (route.screen === 'photo360') {
      screen = 'place360';
      placeId = route.placeId;
    } else if (route.screen === 'tabs') {
      screen = route.tab;
    }
    void trackVisit({ screen, placeId, lang, user });
  }, [authReady, route, lang, user]);

  const navigateToTab = useCallback((tab: TabKey) => {
    setIsTourActive(false);
    setShowAccountMenu(false);
    window.location.hash = `/${tab}`;
    setRoute({ screen: 'tabs', tab });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToPlace = useCallback((placeId: string, returnTab: TabKey) => {
    setShowAccountMenu(false);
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
          onChangeLang={onChangeLang}
        />
      )}

      {route.screen === 'photo360' && (
        <Photo360Screen
          placeId={route.placeId}
          onBack={() => navigateToTab(route.returnTab)}
          onSelectPlace={(id) => navigateToPlace(id, route.returnTab)}
          lang={lang}
          onChangeLang={onChangeLang}
          isTourActive={isTourActive}
          onSetTourActive={setIsTourActive}
        />
      )}

      {route.screen === 'tabs' && (
        <div className="min-h-screen bg-[#faf9f8]">
          <div className="sticky top-0 z-20 mx-auto flex max-w-4xl items-center justify-between gap-2 border-b border-[#ece8e1]/80 bg-[#faf9f8]/95 px-4 py-2.5 backdrop-blur-md">
            <button
              type="button"
              onClick={() => navigateToTab('explore')}
              className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white p-0.5 shadow-[0_3px_10px_rgba(239,134,6,0.2)] ring-1 ring-[#ef8606]/30 sm:h-12 sm:w-12">
                <img
                  src="/assets/logo-icon.png"
                  alt="Motupe360"
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="truncate text-lg leading-none font-extrabold tracking-tight text-[#231a0f] sm:text-xl">
                  Motupe<span className="text-[#ef8606]">360°</span>
                </div>
                <div className="mt-0.5 truncate text-[10px] font-semibold tracking-wider text-[#8a7968] uppercase">
                  Lambayeque · Perú
                </div>
              </div>
            </button>

            <div className="relative flex shrink-0 items-center gap-1.5">
              <div className="flex items-center rounded-full border border-[#e5e5e5] bg-white p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => onChangeLang('es')}
                  className={`rounded-full px-2 py-0.5 transition-colors cursor-pointer ${
                    lang === 'es' ? 'bg-[#ef8606] text-white' : 'text-[#666666]'
                  }`}
                >
                  ES
                </button>
                <button
                  type="button"
                  onClick={() => onChangeLang('en')}
                  className={`rounded-full px-2 py-0.5 transition-colors cursor-pointer ${
                    lang === 'en' ? 'bg-[#ef8606] text-white' : 'text-[#666666]'
                  }`}
                >
                  EN
                </button>
              </div>

              <PWAInstallButton variant="compact" lang={lang} />

              <button
                type="button"
                onClick={() => navigateToTab('gallery')}
                aria-label={t.tabSaved}
                title={t.tabSaved}
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                  route.tab === 'gallery'
                    ? 'border-[#ef8606] bg-[#ef8606] text-white'
                    : 'border-[#e5e5e5] bg-white text-[#231a0f] hover:bg-neutral-50'
                }`}
              >
                <Bookmark size={14} />
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAnalyticsModal(true)}
                  className="flex items-center gap-1 rounded-full bg-[#231a0f] px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#3a2c1b] cursor-pointer"
                >
                  <BarChart3 size={13} className="text-[#ef8606]" />
                  <span>{t.analyticsButton}</span>
                </button>
              )}

              {!user ? (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void signInWithGoogle()}
                  className="flex items-center gap-1 rounded-full border border-[#e5e5e5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#231a0f] transition-colors hover:bg-neutral-50 cursor-pointer"
                >
                  <LogIn size={12} className="text-[#ef8606]" />
                  <span>{t.signInLabel}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAccountMenu((prev) => !prev)}
                  aria-label={user.displayName || 'Cuenta'}
                  className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full border border-[#ef8606] bg-white cursor-pointer"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Usuario'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-bold text-[#ef8606]">
                      {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                    </span>
                  )}
                </button>
              )}

              {showAccountMenu && user && (
                <div className="absolute top-9 right-0 z-30 w-56 rounded-xl border border-[#e6e2dc] bg-white p-3 shadow-lg">
                  <p className="truncate text-xs font-bold text-[#231a0f]">
                    {user.displayName || user.email}
                  </p>
                  <p className="truncate text-[11px] text-[#777777]">{user.email}</p>
                  <div className="mt-2.5 space-y-1 border-t border-[#f0ece6] pt-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAccountMenu(false);
                          setShowAnalyticsModal(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-[#231a0f] hover:bg-neutral-100 cursor-pointer"
                      >
                        <BarChart3 size={14} className="text-[#ef8606]" />
                        <span>{t.analyticsTitle}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccountMenu(false);
                        void signOutUser();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <LogOut size={14} />
                      <span>{t.signOut}</span>
                    </button>
                  </div>
                </div>
              )}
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
          {route.tab === 'community' && <CommunityScreen lang={lang} />}
          {route.tab === 'businesses' && <BusinessesScreen lang={lang} />}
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

      <AnalyticsModal
        isOpen={showAnalyticsModal}
        onClose={() => setShowAnalyticsModal(false)}
        lang={lang}
      />

      {authError && route.screen !== 'photo360' && (
        <div
          role="alert"
          className="fixed bottom-20 left-1/2 z-50 flex w-[92%] max-w-md -translate-x-1/2 items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 shadow-lg"
        >
          <span className="flex-1 leading-relaxed">{authError}</span>
          <button
            type="button"
            onClick={clearAuthError}
            aria-label={t.closeLabel}
            className="shrink-0 rounded-full p-0.5 text-red-500 hover:bg-red-100 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <OfflineIndicator lang={lang} />
      <Analytics />
    </>
  );
}

export function App() {
  const [lang, setLang] = useState<Language>(() => getInitialLanguage());

  const handleChangeLang = useCallback((nextLang: Language) => {
    setLang(nextLang);
    saveLanguage(nextLang);
    document.documentElement.lang = nextLang;
  }, []);

  return (
    <AuthProvider lang={lang}>
      <AppContent lang={lang} onChangeLang={handleChangeLang} />
    </AuthProvider>
  );
}

export default App;
